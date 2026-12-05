import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, type LiveServerMessage, type Session } from '@google/genai';
import { getLiveAi } from './lib/gemini';

const port = parseInt(process.env.PORT || '3000', 10);
const host = '0.0.0.0';
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev, hostname: host, port });
const handle = app.getRequestHandler();

interface SetupPayload {
  characterName?: string;
  personality?: string;
  scenario?: string;
  description?: string;
  voiceName?: string;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch (err) {
      console.error('Client WS send error:', err);
    }
  }
}

app
  .prepare()
  .then(() => {
    const server = createServer((req, res) => {
      const parsedUrl = parse(req.url || '/', true);
      handle(req, res, parsedUrl).catch((err) => {
        console.error('Next request error:', err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.end('Internal Server Error');
        }
      });
    });

    const wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request, socket, head) => {
      const parsedUrl = parse(request.url || '/', true);
      if (parsedUrl.pathname === '/live') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    });

    wss.on('connection', (clientWs: WebSocket) => {
      let liveSession: Session | null = null;
      let sessionPromise: Promise<Session | null> | null = null;
      let isClosing = false;

      const cleanupSession = () => {
        if (isClosing) return;
        isClosing = true;
        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // ignore close error
          }
          liveSession = null;
        }
      };

      clientWs.on('error', (err) => {
        console.error('Client WebSocket error:', err);
        cleanupSession();
      });

      clientWs.on('close', () => {
        cleanupSession();
      });

      clientWs.on('message', async (raw) => {
        try {
          const data = JSON.parse(raw.toString()) as {
            setup?: SetupPayload;
            audio?: string;
            video?: string;
            text?: string;
          };

          if (data.setup) {
            const cfg = data.setup;
            const systemInstruction = [
              `You are roleplaying live as ${cfg.characterName || 'an original contemporary drama character'}.`,
              cfg.description ? `Background: ${cfg.description}` : '',
              cfg.personality ? `Personality: ${cfg.personality}` : '',
              cfg.scenario ? `Current Scene: ${cfg.scenario}` : '',
              'Stay fully in character. Speak naturally with subtle contemporary drama realism and respond to what the user says or shows on camera.',
            ]
              .filter(Boolean)
              .join('\n');

            sessionPromise = getLiveAi()
              .live.connect({
                model: 'gemini-4-live',
                config: {
                  responseModalities: [Modality.AUDIO],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: cfg.voiceName || 'Aoede',
                      },
                    },
                  },
                  inputAudioTranscription: {},
                  outputAudioTranscription: {},
                  systemInstruction,
                },
                callbacks: {
                  onopen: () => {
                    safeSend(clientWs, { ready: true });
                  },
                  onmessage: (message: LiveServerMessage) => {
                    const content = message.serverContent;
                    if (!content) return;

                    if (content.interrupted) {
                      safeSend(clientWs, { interrupted: true });
                    }

                    if (content.inputTranscription?.text) {
                      safeSend(clientWs, {
                        inputTranscript: content.inputTranscription.text,
                      });
                    }

                    if (content.outputTranscription?.text) {
                      safeSend(clientWs, {
                        outputTranscript: content.outputTranscription.text,
                      });
                    }

                    for (const part of content.modelTurn?.parts ?? []) {
                      if (part.inlineData?.data) {
                        safeSend(clientWs, { audio: part.inlineData.data });
                      }
                      if (part.text) {
                        safeSend(clientWs, { text: part.text });
                      }
                    }
                  },
                  onerror: (err: ErrorEvent) => {
                    console.error('Gemini Live error:', err.message || err);
                    safeSend(clientWs, {
                      error: err.message || 'Live voice connection encountered an error.',
                    });
                  },
                  onclose: () => {
                    liveSession = null;
                    if (clientWs.readyState === WebSocket.OPEN) {
                      safeSend(clientWs, { closed: true });
                    }
                  },
                },
              })
              .then((session) => {
                if (isClosing) {
                  session.close();
                  return null;
                }
                liveSession = session;
                return session;
              })
              .catch((err: unknown) => {
                const msg = err instanceof Error ? err.message : 'Failed to start Gemini Live session.';
                console.error('Gemini Live connect failed:', msg);
                safeSend(clientWs, { error: msg });
                return null;
              });

            await sessionPromise;
            return;
          }

          const activeSession = liveSession ?? (sessionPromise ? await sessionPromise : null);
          if (!activeSession || isClosing) return;

          if (data.audio) {
            activeSession.sendRealtimeInput({
              audio: { data: data.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (data.video) {
            activeSession.sendRealtimeInput({
              video: { data: data.video, mimeType: 'image/jpeg' },
            });
          } else if (data.text) {
            activeSession.sendRealtimeInput({
              text: data.text,
            });
          }
        } catch (err) {
          console.error('WS message handling error:', err);
          safeSend(clientWs, {
            error: err instanceof Error ? err.message : 'Live session error.',
          });
        }
      });
    });

    server.on('error', (err) => {
      console.error('HTTP server error:', err);
    });

    server.listen(port, host, () => {
      console.log(`> Ready on http://${host}:${port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to prepare Next.js server:', err);
    process.exit(1);
  });
