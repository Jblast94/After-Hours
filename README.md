# PersonaLive RPG Studio

PersonaLive RPG Studio is a contemporary-drama role-play application featuring real-time voice and webcam interaction, an AI Story Architect for building custom personas and scenes, TavernAI PNG V2/V3 and JSON character card imports, session journal recaps, and flexible persistence (Firebase/Firestore or a self-hosted local Supabase instance, plus optional Google Drive backups).

## Documentation

- **[User Guide](docs/USER_GUIDE.md)** — How to play, build characters with the Story Architect, import V2 PNG/JSON cards, use live voice & webcam sessions, and back up sessions.
- **[Self-Hosting & Deployment Guide](docs/DEPLOYMENT.md)** — Bare-metal Node.js, Docker / Docker Compose, HTTPS + WebSocket reverse proxy (Caddy & Nginx), systemd/PM2, and GitHub push steps.
- **[Local Supabase Backend Guide](docs/SUPABASE_LOCAL.md)** — How to connect your own local Supabase instance (`supabase start` or self-hosted Supabase Docker stack) with PostgreSQL Row Level Security.

## Key Features

- **Live Voice & Video Stage**: Real-time bidirectional audio (16 kHz mic input / 24 kHz voice playback) and 1 FPS webcam vision bridged over `/live` WebSocket to `gemini-4-live`, with automatic interruption handling and seamless text dialogue fallback (`gemini-4-hydrogen`).
- **AI Story Architect**: Guided creative onboarding assistant that helps shape contemporary drama personas, flaws, opening hooks, and voices, then launches them straight onto the stage.
- **Character Vault & Card Import**: Preconfigured cast (Elena Vance, Marcus Chen, Nadia Okafor) plus drag-and-drop import for TavernAI PNG V2/V3 (`tEXt` `chara`/`ccv3` chunks) and JSON character cards.
- **Transcript & AI Journal Recaps**: Live session transcripts paired with on-demand narrative recaps (`gemini-3.1-flash-lite`).
- **Pluggable Backend Persistence**:
  - **Firebase / Firestore (default)**: Google Sign-In + owner-scoped Firestore collections + optional Google Drive (`drive.file`) backup.
  - **Local Supabase (optional for self-hosting)**: Email/password Supabase Auth + owner-scoped PostgreSQL tables (`supabase/schema.sql`) enforced by Row Level Security.

## Architecture Overview

```text
Browser (React 19 / Next.js 15)
 ├── HTTP /api/chat       ──▶ Gemini API (gemini-4-hydrogen)
 ├── HTTP /api/assistant  ──▶ Gemini API (gemini-4-hydrogen)
 ├── HTTP /api/recap      ──▶ Gemini API (gemini-3.1-flash-lite)
 ├── HTTP /api/drive      ──▶ Google Drive v3 multipart upload (Bearer OAuth token)
 ├── HTTP /api/storage/*  ──▶ Local Supabase PostgreSQL + RLS (when BACKEND_PROVIDER=supabase)
 ├── WS   /live           ──▶ server.ts ──▶ Gemini Live API (gemini-4-live, v1beta)
 └── Firebase SDK         ──▶ Firebase Auth + Firestore (when BACKEND_PROVIDER=firebase)
```

## Quick Start (Local Development)

1. **Install dependencies** (Node.js 20+):
   ```bash
   npm install
   ```
2. **Create your environment file**:
   ```bash
   cp .env.example .env.local
   ```
   Set `GEMINI_API_KEY` in `.env.local`. To use a local Supabase backend instead of Firebase, also follow [docs/SUPABASE_LOCAL.md](docs/SUPABASE_LOCAL.md).
3. **Run the custom Next.js + WebSocket server**:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the development Next.js + `/live` WebSocket server on port `3000` |
| `npm run build` | Builds the optimized production Next.js bundle and checks TypeScript types |
| `npm run start` | Runs `server.ts` in production mode (`NODE_ENV=production`) |
| `npm run lint` | Runs ESLint across the codebase |

## Repository Structure

```text
app/
  api/
    assistant/        Story Architect chat endpoint
    backend/status/   Read-only active backend provider status
    chat/             In-character text dialogue endpoint
    drive/            Google Drive backup proxy
    recap/            AI journal summary endpoint
    storage/          Authenticated Supabase persistence routes (characters, journal)
  page.tsx            Main client shell and modal orchestration
components/           Title screen, Live Stage, Story Architect, Vault, Journal, Auth, Backup
docs/                 User guide, deployment guide, and local Supabase setup guide
hooks/                WebSocket + Web Audio + webcam live session hook
lib/                  Firebase, Supabase, unified storage adapter, card codec, Gemini helpers
src/assets/images/    Bundled character portraits and scene photography
supabase/schema.sql   PostgreSQL tables, triggers, indexes, and RLS policies for Supabase
server.ts             Custom HTTP + WebSocket (/live) server
Dockerfile            Multi-stage container image for self-hosting
docker-compose.yml    Single-command local server deployment
```

## Security Notes

- `GEMINI_API_KEY` is read exclusively on the server and never sent to the browser.
- Google Drive OAuth access tokens remain strictly in memory and are never saved to `localStorage` or `sessionStorage`.
- Both `firestore.rules` (Firebase) and `supabase/schema.sql` (Supabase RLS) enforce owner-scoped access. Review `security_spec.md` and `firestore.rules` before exposing a self-hosted server beyond your local network.
