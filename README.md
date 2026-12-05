# After Hours

After Hours is a realistic contemporary-drama role-play game for live voice and webcam video interaction. It combines an AI Story Architect, customizable or imported characters, real-time Gemini Live audio/video sessions, and persistent campaign state.

> The repository is private and has no published license. It is also set up as a Google AI Studio applet, so some deployment and environment details depend on AI Studio.

## Features

- **Live role-play sessions** — Converse with AI characters using microphone audio, text, or natural voice commands.
- **Webcam-enabled scenes** — Stream camera frames to the Gemini Live session for contextual interaction.
- **AI Story Architect** — Design scenes, protagonists, characters, and narrative direction through a dedicated live mode.
- **Character cards** — Use preconfigured characters or import PNG V2/JSON character cards.
- **Campaign management** — Track active and archived campaigns, scenes, relationship gauges, and journal entries.
- **Live voice output** — Select from supported Gemini voices.
- **Cloud persistence** — Store profiles, characters, campaigns, and dialogue in Firebase/Firestore.
- **Real-time bridge** — Relay audio, video, text, transcriptions, and tool calls over WebSocket.

## Technology

- Next.js 15
- React 19
- TypeScript
- Bun
- Tailwind CSS
- Google Gemini and Gemini Live API
- Firebase / Firestore
- WebSockets (`ws`)
- ESLint

## Repository layout

```text
app/                    Next.js routes and application pages
components/             Reusable React UI components
hooks/                  React hooks
lib/                    Shared types, Firebase, and Gemini helpers
src/                    Additional source modules
server.ts               Custom Next.js and WebSocket server
firebase-blueprint.json Firestore entity and collection definitions
firestore.rules         Firestore authorization rules
metadata.json           AI Studio applet metadata and permissions
.env.example            Example environment configuration
```

## Prerequisites

- Node.js 20 or newer
- Bun
- A Google Gemini API key
- A Firebase project for persistent data
- Microphone and camera access for live role-play features

## Setup

1. Clone the repository:

   ```bash
git clone https://github.com/Jblast94/After-Hours.git
cd After-Hours
   ```

2. Install dependencies:

   ```bash
bun install
   ```

3. Create a local environment file:

   ```bash
cp .env.example .env
   ```

4. Configure the required values:

   ```dotenv
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
   ```

   `GEMINI_API_KEY` is required for server-side Gemini requests. `APP_URL` is used for public URLs and callbacks.

5. Configure Firebase in the project using the Firebase settings and blueprint included in the repository. Deploy or verify `firestore.rules` before storing user data.

## Running locally

Start the custom development server:

```bash
bun run dev
```

The application listens on `0.0.0.0:3000` by default. Open [http://localhost:3000](http://localhost:3000).

WebSocket live sessions are served from:

```text
ws://localhost:3000/live
```

Use HTTPS or localhost for browser microphone and camera permissions.

## Available scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Start the Next.js and WebSocket development server |
| `bun run build` | Create a production Next.js build |
| `bun run start` | Start the custom server in production mode |
| `bun run lint` | Run ESLint |
| `bun run clean` | Remove the Next.js build directory |

## Production

Build and start the application:

```bash
bun run build
bun run start
```

Set at least `GEMINI_API_KEY` and `APP_URL` in the hosting environment. If deployed outside AI Studio, additionally provide and configure the Firebase environment or application settings expected by the source code.

## Data model

The Firestore blueprint defines these owner-scoped collections:

- `users/{userId}` — Profile and voice preferences
- `users/{userId}/characters/{characterId}` — Custom, preconfigured, or imported character cards
- `users/{userId}/campaigns/{campaignId}` — Campaign state, current scene, relationship gauges, and journal
- `.../campaigns/{campaignId}/messages/{messageId}` — Ordered dialogue turns

Firestore rules should remain owner-scoped. Access to campaign content, characters, profiles, and messages should only be granted to the authenticated owner.

## Browser permissions

After Hours requests:

- **Microphone** — Voice input and live transcriptions
- **Camera** — Video context for live role-play sessions

## Security

Review `security_spec.md` and `firestore.rules` before production use. Keep API keys on the server and never expose privileged credentials in browser code or source-control files.

## Contributing

1. Create a feature branch.
2. Make focused changes.
3. Run `bun run lint` and `bun run build`.
4. Open a pull request.

## License

No license has been specified for this repository.
