'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { CharacterCard } from '@/lib/types';
import { sfx } from '@/lib/sfx';

interface LiveTranscriptEvent {
  sender: string;
  text: string;
}

interface UseLiveSessionOptions {
  onTranscript?: (entry: LiveTranscriptEvent) => void;
}

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;

  while (offsetResult < out.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }

  return out;
}

function int16ToBase64(pcm16: Int16Array): string {
  const bytes = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function useLiveSession(
  character: CharacterCard | null,
  options?: UseLiveSessionOptions
) {
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [micEnabled, setMicEnabledState] = useState(true);
  const [videoEnabled, setVideoEnabledState] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nextAudioTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const micEnabledRef = useRef(true);
  const videoEnabledRef = useRef(true);
  const onTranscriptRef = useRef(options?.onTranscript);

  useEffect(() => {
    onTranscriptRef.current = options?.onTranscript;
  }, [options?.onTranscript]);

  const stopQueuedAudio = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    nextAudioTimeRef.current = 0;
    setIsSpeaking(false);
  }, []);

  const setMicEnabled = useCallback((enabled: boolean) => {
    micEnabledRef.current = enabled;
    setMicEnabledState(enabled);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }, []);

  const setVideoEnabled = useCallback((enabled: boolean) => {
    videoEnabledRef.current = enabled;
    setVideoEnabledState(enabled);
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }, []);

  const disconnect = useCallback(() => {
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }

    stopQueuedAudio();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current && outputAudioCtxRef.current.state !== 'closed') {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    setIsConnected(false);
    setIsSpeaking(false);
  }, [stopQueuedAudio]);

  const connect = useCallback(
    async (videoElement?: HTMLVideoElement | null) => {
      if (!character) return;
      disconnect();
      setLiveError(null);

      try {
        videoRef.current = videoElement || null;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/live`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        const outputAudioCtx = new AudioCtx({ sampleRate: 24000 });
        outputAudioCtxRef.current = outputAudioCtx;
        if (outputAudioCtx.state === 'suspended') {
          await outputAudioCtx.resume().catch(() => {});
        }

        ws.onopen = async () => {
          ws.send(
            JSON.stringify({
              setup: {
                characterName: character.name,
                description: character.description,
                personality: character.personality,
                scenario: character.scenario,
                voiceName: character.voiceName || 'Aoede',
              },
            })
          );

          try {
            let stream: MediaStream;
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
                video: { width: 320, height: 240 },
              });
            } catch {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
              });
            }

            if (wsRef.current !== ws) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }

            mediaStreamRef.current = stream;
            stream.getAudioTracks().forEach((t) => {
              t.enabled = micEnabledRef.current;
            });
            stream.getVideoTracks().forEach((t) => {
              t.enabled = videoEnabledRef.current;
            });

            if (videoRef.current && stream.getVideoTracks().length > 0) {
              videoRef.current.srcObject = stream;
              videoRef.current.play().catch(() => {});
            }

            const inputAudioCtx = new AudioCtx({ sampleRate: 16000 });
            inputAudioCtxRef.current = inputAudioCtx;
            if (inputAudioCtx.state === 'suspended') {
              await inputAudioCtx.resume().catch(() => {});
            }

            const source = inputAudioCtx.createMediaStreamSource(stream);
            const processor = inputAudioCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (!micEnabledRef.current || ws.readyState !== WebSocket.OPEN) return;
              const inputData = e.inputBuffer.getChannelData(0);
              const pcm16 = downsampleTo16k(inputData, inputAudioCtx.sampleRate);
              const base64 = int16ToBase64(pcm16);
              ws.send(JSON.stringify({ audio: base64 }));
            };

            source.connect(processor);
            processor.connect(inputAudioCtx.destination);

            if (stream.getVideoTracks().length > 0) {
              canvasRef.current = document.createElement('canvas');
              const canvas = canvasRef.current;
              canvas.width = 320;
              canvas.height = 240;
              const ctx = canvas.getContext('2d');

              videoIntervalRef.current = setInterval(() => {
                if (
                  !videoEnabledRef.current ||
                  ws.readyState !== WebSocket.OPEN ||
                  !videoRef.current ||
                  videoRef.current.readyState < 2 ||
                  !ctx
                ) {
                  return;
                }
                ctx.drawImage(videoRef.current, 0, 0, 320, 240);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
                const base64Image = dataUrl.split(',')[1];
                if (base64Image) {
                  ws.send(JSON.stringify({ video: base64Image }));
                }
              }, 1000);
            }
          } catch (micErr) {
            console.warn('Microphone/Webcam access unavailable, using text fallback:', micErr);
          }
        };

        ws.onmessage = async (event) => {
          try {
            const data = JSON.parse(event.data as string) as {
              ready?: boolean;
              audio?: string;
              text?: string;
              inputTranscript?: string;
              outputTranscript?: string;
              interrupted?: boolean;
              error?: string;
              closed?: boolean;
            };

            if (data.ready) {
              setIsConnected(true);
              setLiveError(null);
              sfx.playChime();
            }

            if (data.error) {
              setLiveError(data.error);
              setIsConnected(false);
            }

            if (data.closed) {
              setIsConnected(false);
            }

            if (data.interrupted) {
              stopQueuedAudio();
            }

            if (data.audio && outputAudioCtxRef.current) {
              const ctx = outputAudioCtxRef.current;
              if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
              }
              setIsSpeaking(true);

              const binaryString = atob(data.audio);
              const bytes = new Uint8Array(binaryString.length);
              for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              const pcm16 = new Int16Array(bytes.buffer);
              const float32 = new Float32Array(new ArrayBuffer(pcm16.length * 4));
              for (let i = 0; i < pcm16.length; i++) {
                float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7fff);
              }

              const buffer = ctx.createBuffer(1, float32.length, 24000);
              buffer.copyToChannel(float32, 0);

              const src = ctx.createBufferSource();
              src.buffer = buffer;
              src.connect(ctx.destination);
              activeSourcesRef.current.add(src);

              const now = ctx.currentTime;
              const startTime = Math.max(now, nextAudioTimeRef.current);
              src.start(startTime);
              nextAudioTimeRef.current = startTime + buffer.duration;

              src.onended = () => {
                activeSourcesRef.current.delete(src);
                if (activeSourcesRef.current.size === 0) {
                  setIsSpeaking(false);
                }
              };
            }

            if (data.inputTranscript && data.inputTranscript.trim()) {
              onTranscriptRef.current?.({
                sender: 'You',
                text: data.inputTranscript.trim(),
              });
            }

            const modelText = data.outputTranscript || data.text;
            if (modelText && modelText.trim()) {
              onTranscriptRef.current?.({
                sender: character.name,
                text: modelText.trim(),
              });
            }
          } catch (err) {
            console.error('Error parsing live WS message:', err);
          }
        };

        ws.onerror = () => {
          setLiveError('Live WebSocket connection failed. You can continue via Text Dialogue.');
          setIsConnected(false);
        };

        ws.onclose = () => {
          setIsConnected(false);
          setIsSpeaking(false);
        };
      } catch (err) {
        console.error('Failed to connect live session:', err);
        setLiveError('Unable to initialize live audio session.');
        setIsConnected(false);
      }
    },
    [character, disconnect, stopQueuedAudio]
  );

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    isSpeaking,
    liveError,
    micEnabled,
    videoEnabled,
    setMicEnabled,
    setVideoEnabled,
    connect,
    disconnect,
  };
}
