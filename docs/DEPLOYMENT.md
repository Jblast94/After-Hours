# Self-Hosting & Deployment Guide

This guide covers deploying **PersonaLive RPG Studio** on your own local server (Linux, macOS, or Windows/WSL2), running it with Docker, configuring HTTPS + WebSockets for LAN microphone/camera access, and pushing your workspace to GitHub.

---

## 1. Prerequisites

- **Node.js 20+** (LTS recommended) and **npm** (or **Bun**)
- **Google Gemini API Key** (`GEMINI_API_KEY`) — required server-side for live voice/video (`gemini-4-live`), dialogue/Story Architect (`gemini-4-hydrogen`), and recaps (`gemini-3.1-flash-lite`)
- **Backend choice** (pick one):
  - **Local Supabase** (recommended for fully local self-hosting) — see [docs/SUPABASE_LOCAL.md](SUPABASE_LOCAL.md)
  - **Firebase / Firestore** (default cloud backend) — uses `firebase-applet-config.json` or `NEXT_PUBLIC_FIREBASE_*` env vars

---

## 2. Environment Variables Reference

Copy `.env.example` to `.env` (production/Docker) or `.env.local` (development):

```bash
cp .env.example .env
```

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server only | Yes | Google Gemini API key. Never prefix with `NEXT_PUBLIC_`. |
| `APP_URL` | Server | Recommended | Public URL of your server (e.g., `https://rpg.home.arpa` or `http://localhost:3000`). |
| `PORT` | Server | No | Listening port (defaults to `3000`). |
| `BACKEND_PROVIDER` | Server | No | `firebase` (default) or `supabase`. |
| `NEXT_PUBLIC_BACKEND_PROVIDER` | Client + Build | No | Must match `BACKEND_PROVIDER` (`firebase` or `supabase`). |
| `SUPABASE_URL` | Server | If `supabase` | Server-to-Supabase URL (e.g., `http://127.0.0.1:54321` bare-metal, or `http://host.docker.internal:54321` in Docker). |
| `SUPABASE_ANON_KEY` | Server | If `supabase` | Supabase `anon` key from `supabase status`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Build | If `supabase` | Browser-reachable Supabase URL (e.g., `http://localhost:54321` or your HTTPS reverse-proxy URL). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Build | If `supabase` | Browser-side Supabase `anon` key (protected by PostgreSQL RLS). |
| `NEXT_PUBLIC_FIREBASE_*` | Client + Build | Optional | Overrides `firebase-applet-config.json` if hosting with your own Firebase project. |

> **Important for Next.js builds:** Variables starting with `NEXT_PUBLIC_` are embedded at `npm run build` time. If you change any `NEXT_PUBLIC_*` variable (such as switching `NEXT_PUBLIC_BACKEND_PROVIDER` to `supabase`), re-run `npm run build` (or `docker compose build`).

---

## 3. Option A: Bare-Metal Local Server Deployment

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
nano .env   # Set GEMINI_API_KEY and backend settings

# 3. Build production bundle
npm run build

# 4. Start the production Next.js + WebSocket server
npm run start
```

The custom server (`server.ts`) binds to `0.0.0.0:3000` and serves both the Next.js app and the `/live` WebSocket bridge.

### Running as a `systemd` Service (Linux)

Create `/etc/systemd/system/personalive.service`:

```ini
[Unit]
Description=PersonaLive RPG Studio
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/opt/personalive-rpg-studio
EnvironmentFile=/opt/personalive-rpg-studio/.env
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now personalive
sudo journalctl -u personalive -f
```

### Running with PM2 (Alternative Process Manager)

```bash
npm install -g pm2
pm2 start npm --name personalive -- run start
pm2 save
pm2 startup
```

---

## 4. Option B: Docker & Docker Compose Self-Hosting

The repository includes a multi-stage `Dockerfile` and `docker-compose.yml` preconfigured with `host.docker.internal` so the container can reach a local Supabase instance running on your host machine.

```bash
# 1. Prepare your .env file
cp .env.example .env
# Edit .env with GEMINI_API_KEY and optional Supabase settings

# 2. Build and start in detached mode
docker compose up -d --build

# 3. View logs
docker compose logs -f personalive
```

To stop and update later:

```bash
docker compose down
git pull
docker compose up -d --build
```

---

## 5. HTTPS & WebSocket Reverse Proxy (Required for LAN Mic & Camera)

Modern browsers allow microphone and webcam access (`navigator.mediaDevices.getUserMedia`) **only** on `http://localhost` or **HTTPS** origins. If you access your self-hosted server from another device on your LAN (e.g. `https://rpg.local` or a custom domain), place a reverse proxy in front of port `3000` with WebSocket upgrade support for `/live`.

### Caddy (Recommended — Automatic Local or Public TLS)

```caddyfile
rpg.yourdomain.com {
    reverse_proxy 127.0.0.1:3000
}
```

For a private LAN hostname using Caddy's local CA:

```caddyfile
rpg.local {
    tls internal
    reverse_proxy 127.0.0.1:3000
}
```

Caddy automatically proxies WebSocket upgrades (`wss://.../live`) with zero extra directives.

### Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name rpg.yourdomain.com;

    ssl_certificate     /etc/letsencrypt/live/rpg.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/rpg.yourdomain.com/privkey.pem;

    location /live {
        proxy_pass http://127.0.0.1:3000/live;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 6. Pushing to GitHub

If you exported or downloaded this project from AI Studio (or want to push from your local machine):

```bash
# 1. Initialize git if not already initialized
git init
git branch -M main

# 2. Verify no secrets (.env / .env.local) are staged
git status

# 3. Stage and commit
git add .
git commit -m "Add PersonaLive RPG Studio with self-hosting docs and local Supabase backend"

# 4. Connect your GitHub repository and push
git remote add origin https://github.com/<YOUR_USERNAME>/<YOUR_REPO>.git
git push -u origin main
```

> **Note:** `.gitignore` already excludes `.env*` (while keeping `.env.example`), `node_modules/`, and `.next/`. Double-check `git status` before pushing so private keys are never committed.

---

## 7. Production Security Checklist

- Keep `GEMINI_API_KEY` exclusively in `.env` on the server (never commit it or expose it to client code).
- If exposing your server outside your LAN, terminate TLS with a valid certificate and restrict access to Supabase Studio (port `54323`) and Postgres (port `54322`) to `localhost` or a VPN (e.g., Tailscale / WireGuard).
- Never use `SUPABASE_SERVICE_ROLE_KEY` in client code—this app uses per-request authenticated user JWTs with PostgreSQL Row Level Security (`supabase/schema.sql`).
- Review `firestore.rules` (if using Firebase) or `supabase/schema.sql` (if using Supabase) before onboarding other users.
