import { createServer } from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocketServer, type WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  ARCHITECT_TOOLS,
  ROLEPLAY_TOOLS,
  buildArchitectSystemInstruction,
  buildRoleplaySystemInstruction,
  getGeminiClient,
} from './lib/gemini';
import { VALID_VOICES, type Campaign, type CharacterCard, type VoiceName } from './lib/types';

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = Number(process.env.PORT) || 3000;

interface LiveInitPayload {
  type: 'init';
  mode: 'architect' | 'roleplay';
  voiceName?: VoiceName;
  campaign: Campaign;
  character?: CharacterCard;
  roster?: CharacterCard[];
  recentTranscript?: string;
}

interface LiveClientPayload {
  type: 'init' | 'audio' | 'video' | 'text' | 'tool_response' | 'close';
  audio?: string;
  video?: string;
  text?: string;
  mode?: 'architect' | 'roleplay';
  voiceName?: VoiceName;
  campaign?: Campaign;
  character?: CharacterCard;
  roster?: CharacterCard[];
  recentTranscript?: string;
  functionResponses?: Array<{
    id: string;
    name: string;
    response: Record<string, unknown>;
  }>;
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function startServer() {
  await app.prepare();

  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url || '/', true);
    void handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const { pathname } = parse(request.url || '/', true);
    if (pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      // Let non-/live upgrades fail cleanly (HMR is disabled in AI Studio)
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<ReturnType<typeof getGeminiClient>['live']['connect']>> | null =
      null;
    let sessionReadyPromise: Promise<void> | null = null;
    let isClosing = false;

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const closeSession = () => {
      if (isClosing) return;
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore already closed session
        }
        liveSession = null;
      }
    };

    clientWs.on('message', async (rawData) => {
      let msg: LiveClientPayload;
      try {
        msg = JSON.parse(rawData.toString()) as LiveClientPayload;
      } catch {
        sendToClient({ type: 'error', message: 'Invalid JSON payload sent to live bridge.' });
        return;
      }

      if (msg.type === 'init') {
        const initMsg = msg as unknown as LiveInitPayload;
        closeSession();
        isClosing = false;

        sessionReadyPromise = (async () => {
          try {
            const ai = getGeminiClient();
            const isArchitect = initMsg.mode === 'architect';
            const requestedVoice = initMsg.voiceName ?? initMsg.character?.voiceName ?? 'Kore';
            const voiceName: VoiceName = VALID_VOICES.includes(requestedVoice)
              ? requestedVoice
              : 'Kore';

            const roster = initMsg.roster ?? [];
            const systemInstruction = isArchitect
              ? buildArchitectSystemInstruction(initMsg.campaign, roster)
              : buildRoleplaySystemInstruction(
                  initMsg.character!,
                  initMsg.campaign,
                  roster.map((c) => c.name),
                  initMsg.recentTranscript
                );

            liveSession = await ai.live.connect({
              model: 'gemini-3.8-live',
              config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
                inputAudioTranscription: {},
                outputAudioTranscription: {},
                tools: [
                  {
                    functionDeclarations: isArchitect ? ARCHITECT_TOOLS : ROLEPLAY_TOOLS,
                  },
                ],
                systemInstruction,
              },
              callbacks: {
                onopen: () => {
                  sendToClient({ type: 'ready', mode: initMsg.mode, voiceName });
                },
                onmessage: (message: LiveServerMessage) => {
                  const content = message.serverContent;

                  if (content?.inputTranscription?.text) {
                    sendToClient({
                      type: 'input_transcript',
                      text: content.inputTranscription.text,
                    });
                  }

                  if (content?.outputTranscription?.text) {
                    sendToClient({
                      type: 'output_transcript',
                      text: content.outputTranscription.text,
                    });
                  }

                  for (const part of content?.modelTurn?.parts ?? []) {
                    if (part.inlineData?.data) {
                      sendToClient({
                        type: 'audio',
                        audio: part.inlineData.data,
                      });
                    }
                  }

                  if (content?.interrupted) {
                    sendToClient({ type: 'interrupted' });
                  }

                  if (content?.turnComplete) {
                    sendToClient({ type: 'turn_complete' });
                  }

                  if (message.toolCall?.functionCalls?.length) {
                    sendToClient({
                      type: 'tool_call',
                      functionCalls: message.toolCall.functionCalls.map((fc) => ({
                        id: fc.id ?? `call_${Date.now()}`,
                        name: fc.name ?? '',
                        args: fc.args ?? {},
                      })),
                    });
                  }
                },
                onerror: (err: unknown) => {
                  const errMsg =
                    err instanceof Error
                      ? err.message
                      : typeof err === 'object' && err !== null && 'message' in err
                        ? String((err as { message: unknown }).message)
                        : 'Live audio session encountered an upstream error.';
                  sendToClient({ type: 'error', message: errMsg });
                },
                onclose: () => {
                  sendToClient({ type: 'closed' });
                },
              },
            });
          } catch (err) {
            const errMsg =
              err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.';
            sendToClient({ type: 'error', message: errMsg });
          }
        })();

        await sessionReadyPromise;
        return;
      }

      if (msg.type === 'close') {
        closeSession();
        return;
      }

      if (sessionReadyPromise) {
        await sessionReadyPromise;
      }

      if (!liveSession) return;

      try {
        if (msg.type === 'audio' && msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && msg.video) {
          liveSession.sendRealtimeInput({
            video: { data: msg.video, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && msg.text) {
          liveSession.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'tool_response' && msg.functionResponses?.length) {
          liveSession.sendToolResponse({
            functionResponses: msg.functionResponses.map((fr) => ({
              id: fr.id,
              name: fr.name,
              response: fr.response,
            })),
          });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Failed sending input to Live API.';
        sendToClient({ type: 'error', message: errMsg });
      }
    });

    clientWs.on('close', () => {
      closeSession();
    });

    clientWs.on('error', () => {
      closeSession();
    });
  });

  server.listen(port, hostname, () => {
    console.log(`> After Hours ready on http://${hostname}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
