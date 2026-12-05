'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { CharacterCard } from '@/lib/types';
import { sfx } from '@/lib/sfx';

export function useLiveSession(character: CharacterCard | null) {
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState<{ sender: string; text: string }[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nextAudioTimeRef = useRef<number>(0);

  const connect = useCallback(async (videoElement?: HTMLVideoElement | null) => {
    if (!character) return;
    try {
      videoRef.current = videoElement || null;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/live`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx({ sampleRate: 24000 });
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }

      ws.onopen = async () => {
        setIsConnected(true);
        sfx.playChime();
        // Send initial setup config
        ws.send(JSON.stringify({
          setup: {
            characterName: character.name,
            personality: character.personality,
            scenario: character.scenario,
            voiceName: character.voiceName || 'Aoede'
          }
        }));

        // Start mic stream (16kHz PCM)
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: 16000, channelCount: 1 }, video: true });
          mediaStreamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }

          const source = audioCtx.createMediaStreamSource(stream);
          const processor = audioCtx.createScriptProcessor(4096, 1, 1);
          
          processor.onaudioprocess = (e) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const inputData = e.inputBuffer.getChannelData(0);
            // Convert Float32 to Int16 PCM
            const pcm16 = new Int16Array(inputData.length);
            for (let i = 0; i < inputData.length; i++) {
              let s = Math.max(-1, Math.min(1, inputData[i]));
              pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
            }
            // Send binary or base64
            const base64 = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)));
            ws.send(JSON.stringify({ realinput: { mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: base64 }] } }));
          };

          source.connect(processor);
          processor.connect(audioCtx.destination);

          // Capture video frames at 1 fps
          canvasRef.current = document.createElement('canvas');
          const canvas = canvasRef.current;
          canvas.width = 320;
          canvas.height = 240;
          const ctx = canvas.getContext('2d');

          const interval = setInterval(() => {
            if (ws.readyState !== WebSocket.OPEN || !videoRef.current || !ctx) return;
            ctx.drawImage(videoRef.current, 0, 0, 320, 240);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
            const base64Image = dataUrl.split(',')[1];
            ws.send(JSON.stringify({ realinput: { mediaChunks: [{ mimeType: 'image/jpeg', data: base64Image }] } }));
          }, 1000);

          (ws as unknown as Record<string, unknown>).videoInterval = interval;
        } catch (micErr) {
          console.warn('Microphone/Webcam access failed, running audio-only or text fallback:', micErr);
        }
      };

      ws.onmessage = async (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.audio) {
            setIsSpeaking(true);
            const binaryString = atob(data.audio);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            const pcm16 = new Int16Array(bytes.buffer);
            const float32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) {
              float32[i] = pcm16[i] / (pcm16[i] < 0 ? 0x8000 : 0x7FFF);
            }

            const buffer = audioCtx.createBuffer(1, float32.length, 24000);
            buffer.copyToChannel(float32, 0);

            const source = audioCtx.createBufferSource();
            source.buffer = buffer;
            source.connect(audioCtx.destination);

            const now = audioCtx.currentTime;
            const startTime = Math.max(now, nextAudioTimeRef.current);
            source.start(startTime);
            nextAudioTimeRef.current = startTime + buffer.duration;

            source.onended = () => {
              if (audioCtx.currentTime >= nextAudioTimeRef.current - 0.05) {
                setIsSpeaking(false);
              }
            };
          }

          if (data.text) {
            setTranscript(prev => [...prev, { sender: character.name, text: data.text }]);
          }
        } catch (err) {
          console.error('Error parsing live WS message:', err);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        setIsSpeaking(false);
      };
    } catch (err) {
      console.error('Failed to connect live session:', err);
      setIsConnected(false);
    }
  }, [character]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      const interval = (wsRef.current as unknown as { videoInterval?: NodeJS.Timeout }).videoInterval;
      if (interval) clearInterval(interval);
      wsRef.current.close();
      wsRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setIsConnected(false);
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return { isConnected, isSpeaking, transcript, connect, disconnect };
}
