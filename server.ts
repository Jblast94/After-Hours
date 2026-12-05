import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { WebSocketServer, WebSocket } from 'ws';

const port = parseInt(process.env.PORT || '3000', 10);
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url || '', true);
    handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const parsedUrl = parse(request.url || '', true);
    if (parsedUrl.pathname === '/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (clientWs) => {
    let geminiWs: WebSocket | null = null;
    let characterConfig: { characterName: string; personality: string; scenario: string; voiceName: string } | null = null;

    clientWs.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());

        if (data.setup) {
          characterConfig = data.setup;
          const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
          const host = 'generativelanguage.googleapis.com';
          const path = `/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent?key=${apiKey}`;
          
          geminiWs = new WebSocket(`wss://${host}${path}`, {
            headers: {
              'Content-Type': 'application/json'
            }
          });

          geminiWs.on('open', () => {
            // Send initial setup to Gemini Live API
            const initialSetup = {
              setup: {
                model: 'models/gemini-2.0-flash-exp',
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: {
                        voiceName: characterConfig?.voiceName || 'Aoede'
                      }
                    }
                  }
                },
                systemInstruction: {
                  parts: [{
                    text: `You are roleplaying as ${characterConfig?.characterName}. Personality: ${characterConfig?.personality}. Scenario: ${characterConfig?.scenario}. Respond in character with rich dialogue and emotion.`
                  }]
                }
              }
            };
            geminiWs?.send(JSON.stringify(initialSetup));
          });

          geminiWs.on('message', (geminiMsg) => {
            try {
              const parsed = JSON.parse(geminiMsg.toString());
              // Extract audio and text from model turn
              const parts = parsed.serverContent?.modelTurn?.parts;
              if (parts) {
                for (const part of parts) {
                  if (part.inlineData && part.inlineData.mimeType?.startsWith('audio/')) {
                    clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                  }
                  if (part.text) {
                    clientWs.send(JSON.stringify({ text: part.text }));
                  }
                }
              }
            } catch (err) {
              console.error('Error parsing Gemini message:', err);
            }
          });

          geminiWs.on('close', () => {
            clientWs.close();
          });

          geminiWs.on('error', (err) => {
            console.error('Gemini WS Error:', err);
          });
          return;
        }

        if (data.realinput && geminiWs && geminiWs.readyState === WebSocket.OPEN) {
          // Forward realinput (audio / video chunks) to Gemini
          geminiWs.send(JSON.stringify({
            realtimeInput: {
              mediaChunks: data.realinput.mediaChunks
            }
          }));
        }
      } catch (err) {
        console.error('WS message handling error:', err);
      }
    });

    clientWs.on('close', () => {
      if (geminiWs) {
        geminiWs.close();
      }
    });
  });

  server.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
