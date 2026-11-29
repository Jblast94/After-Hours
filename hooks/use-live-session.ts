'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Campaign, CharacterCard, VoiceName } from '@/lib/types';

export interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LiveSessionOptions {
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onToolCall?: (calls: LiveToolCall[]) => Promise<Array<{ id: string; name: string; response: Record<string, unknown> }>>;
  onError?: (message: string) => void;
}

export interface StartLiveParams {
  mode: 'architect' | 'roleplay';
  voiceName: VoiceName;
  campaign: Campaign;
  character?: CharacterCard;
  roster: CharacterCard[];
  recentTranscript?: string;
}

function floatTo16BitPcmBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodePcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function useLiveSession(options: LiveSessionOptions) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const micMutedRef = useRef<boolean>(false);
  const statusRef = useRef<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const optionsRef = useRef<LiveSessionOptions>(options);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsSpeaking(false);
  }, []);

  const stopCamera = useCallback(() => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const disconnect = useCallback(() => {
    stopCamera();
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      const socket = wsRef.current;
      wsRef.current = null;
      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ type: 'close' }));
        } catch {
          // ignore
        }
      }
      socket.close();
    }

    statusRef.current = 'idle';
    setStatus('idle');
    setMicLevel(0);
    setIsSpeaking(false);
  }, [stopCamera, stopPlaybackQueue]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const playPcmChunk = useCallback((base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const pcm = decodePcm24kToFloat32(base64Audio);
    if (pcm.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, pcm.length, 24000);
    audioBuffer.copyToChannel(pcm, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.01, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSpeaking(false);
      }
    };
  }, []);

  const connect = useCallback(
    async (params: StartLiveParams) => {
      disconnect();
      setErrorMessage(null);
      statusRef.current = 'connecting';
      setStatus('connecting');

      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = micStream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const inputCtx = new AudioCtx({ sampleRate: 16000 });
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'init',
              mode: params.mode,
              voiceName: params.voiceName,
              campaign: params.campaign,
              character: params.character,
              roster: params.roster,
              recentTranscript: params.recentTranscript,
            })
          );
        };

        ws.onmessage = async (event) => {
          let data: Record<string, unknown>;
          try {
            data = JSON.parse(String(event.data)) as Record<string, unknown>;
          } catch {
            return;
          }

          if (data.type === 'ready') {
            statusRef.current = 'live';
            setStatus('live');

            // Begin streaming 16kHz PCM microphone input
            const source = inputCtx.createMediaStreamSource(micStream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            let lastLevelUpdate = 0;
            processor.onaudioprocess = (audioEvent) => {
              if (micMutedRef.current || statusRef.current !== 'live') {
                if (performance.now() - lastLevelUpdate > 120) {
                  lastLevelUpdate = performance.now();
                  setMicLevel(0);
                }
                return;
              }
              const channelData = audioEvent.inputBuffer.getChannelData(0);
              const now = performance.now();
              if (now - lastLevelUpdate > 90) {
                let sum = 0;
                for (let i = 0; i < channelData.length; i += 8) {
                  sum += Math.abs(channelData[i]);
                }
                const avg = sum / (channelData.length / 8);
                setMicLevel(Math.min(1, avg * 6.5));
                lastLevelUpdate = now;
              }

              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                const base64 = floatTo16BitPcmBase64(channelData);
                wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64 }));
              }
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);
          } else if (data.type === 'audio' && typeof data.audio === 'string') {
            playPcmChunk(data.audio);
          } else if (data.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (data.type === 'input_transcript' && typeof data.text === 'string') {
            optionsRef.current.onInputTranscript?.(data.text);
          } else if (data.type === 'output_transcript' && typeof data.text === 'string') {
            optionsRef.current.onOutputTranscript?.(data.text);
          } else if (data.type === 'turn_complete') {
            optionsRef.current.onTurnComplete?.();
          } else if (data.type === 'tool_call' && Array.isArray(data.functionCalls)) {
            const calls = data.functionCalls as LiveToolCall[];
            if (optionsRef.current.onToolCall) {
              const responses = await optionsRef.current.onToolCall(calls);
              if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                wsRef.current.send(
                  JSON.stringify({
                    type: 'tool_response',
                    functionResponses: responses,
                  })
                );
              }
            }
          } else if (data.type === 'error' && typeof data.message === 'string') {
            setErrorMessage(data.message);
            statusRef.current = 'error';
            setStatus('error');
            optionsRef.current.onError?.(data.message);
          } else if (data.type === 'closed') {
            if (statusRef.current === 'live') {
              statusRef.current = 'idle';
              setStatus('idle');
            }
          }
        };

        ws.onerror = () => {
          const msg = 'Live voice connection encountered a network interruption.';
          setErrorMessage(msg);
          statusRef.current = 'error';
          setStatus('error');
          optionsRef.current.onError?.(msg);
        };

        ws.onclose = () => {
          if (statusRef.current === 'live' || statusRef.current === 'connecting') {
            statusRef.current = 'idle';
            setStatus('idle');
          }
        };
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Microphone access was denied or unavailable.';
        setErrorMessage(msg);
        statusRef.current = 'error';
        setStatus('error');
        optionsRef.current.onError?.(msg);
      }
    },
    [disconnect, playPcmChunk, stopPlaybackQueue]
  );

  const toggleMicMute = useCallback(() => {
    micMutedRef.current = !micMutedRef.current;
    setMicMuted(micMutedRef.current);
  }, []);

  const attachVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    if (el && camStreamRef.current) {
      el.srcObject = camStreamRef.current;
      void el.play().catch(() => {});
    }
  }, []);

  const toggleCamera = useCallback(async () => {
    if (camStreamRef.current) {
      stopCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 360, facingMode: 'user' },
      });
      camStreamRef.current = stream;
      setCameraActive(true);

      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        void videoElRef.current.play().catch(() => {});
      }

      if (!captureCanvasRef.current) {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 270;
        captureCanvasRef.current = canvas;
      }

      // Stream JPEG frames at strictly 1 FPS per Gemini Live API guidelines
      videoIntervalRef.current = window.setInterval(() => {
        if (
          statusRef.current !== 'live' ||
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN ||
          !videoElRef.current ||
          !captureCanvasRef.current
        ) {
          return;
        }
        const video = videoElRef.current;
        if (video.readyState < 2) return;
        const canvas = captureCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          wsRef.current.send(JSON.stringify({ type: 'video', video: base64 }));
        }
      }, 1000);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Camera permission was denied or unavailable.';
      setErrorMessage(msg);
      optionsRef.current.onError?.(msg);
    }
  }, [stopCamera]);

  const sendLiveText = useCallback((text: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && text.trim()) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }, []);

  return {
    status,
    micMuted,
    cameraActive,
    isSpeaking,
    micLevel,
    errorMessage,
    connect,
    disconnect,
    toggleMicMute,
    toggleCamera,
    attachVideoElement,
    sendLiveText,
    clearError: () => setErrorMessage(null),
  };
}
