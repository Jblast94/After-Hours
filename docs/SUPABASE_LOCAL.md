# Connecting a Local Supabase Instance

PersonaLive RPG Studio includes a built-in optional **Supabase backend adapter** so you can store user accounts, custom/imported character cards, session transcripts, and AI journal recaps entirely on your own local server using PostgreSQL and Row Level Security (RLS).

---

## 1. Start Your Local Supabase Instance

### Option 1: Supabase CLI (Fastest for Local Server / Workstation)

Requires Docker and the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
# In your server workspace (or a dedicated supabase directory)
supabase init
supabase start
```

When startup finishes, run:

```bash
supabase status
```

Note two values from the output:
- **API URL** — typically `http://127.0.0.1:54321`
- **anon key** — a JWT string (`eyJ...`)
- **DB URL** — typically `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- **Studio URL** — `http://127.0.0.1:54323`
- **Inbucket (Local Email Tester)** — `http://127.0.0.1:54324`

### Option 2: Self-Hosted Supabase Docker Stack

If you already run the full self-hosted Supabase Docker Compose stack (`supabase/docker`), locate your Kong gateway URL (commonly `http://127.0.0.1:8000` or `https://supabase.local`) and your `ANON_KEY` from your Supabase `.env` file.

---

## 2. Apply the Database Schema (`supabase/schema.sql`)

Apply the provided SQL schema to create the `profiles`, `characters`, and `journal_entries` tables along with strict owner-scoped RLS policies:

### Using `psql`

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/schema.sql
```

### Using Supabase Studio

1. Open Supabase Studio at `http://127.0.0.1:54323`.
2. Go to **SQL Editor** -> **New query**.
3. Paste the contents of `supabase/schema.sql` and click **Run**.

### What the Schema Creates

| Table | Purpose | Security |
| --- | --- | --- |
| `public.profiles` | Display name & preferred Gemini voice | RLS: `auth.uid() = id` |
| `public.characters` | Story Architect & imported PNG V2/JSON character cards | RLS: `auth.uid() = owner_id` |
| `public.journal_entries` | AI-synthesized recaps and full dialogue transcripts (`jsonb`) | RLS: `auth.uid() = owner_id` |

Every API call in `/api/storage/characters` and `/api/storage/journal` verifies the user's Supabase JWT on the server (`supabase.auth.getUser(token)`) and executes parameterized queries under that user's JWT so PostgreSQL RLS always enforces ownership.

---

## 3. Configure PersonaLive Environment Variables

Edit `.env` (or `.env.local` for `npm run dev`):

### Bare-Metal Server (App and Supabase on the Same Host)

```dotenv
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"

BACKEND_PROVIDER="supabase"
NEXT_PUBLIC_BACKEND_PROVIDER="supabase"

SUPABASE_URL="http://127.0.0.1:54321"
SUPABASE_ANON_KEY="YOUR_LOCAL_SUPABASE_ANON_KEY"
NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321"
NEXT_PUBLIC_SUPABASE_ANON_KEY="YOUR_LOCAL_SUPABASE_ANON_KEY"
```

### Docker Compose (App in Docker, Supabase on Host Machine)

Because `localhost` inside a Docker container points to the container itself, point the **server** variable to `host.docker.internal` while keeping the **browser** variable pointed at the host/proxy URL reachable from your browser:

```dotenv
BACKEND_PROVIDER="supabase"
NEXT_PUBLIC_BACKEND_PROVIDER="supabase"

# Server-side container -> host Supabase
SUPABASE_URL="http://host.docker.internal:54321"
SUPABASE_ANON_KEY="YOUR_LOCAL_SUPABASE_ANON_KEY"

# Browser -> host Supabase (or your HTTPS reverse proxy URL on LAN)
NEXT_PUBLIC_SUPABASE_URL="http://localhost:54321"
NEXT_PUBLIC_SUPABASE_ANON_KEY="YOUR_LOCAL_SUPABASE_ANON_KEY"
```

> **Rebuild required:** Because `NEXT_PUBLIC_*` variables are baked into the client bundle at build time, run `npm run build` (or `docker compose up -d --build`) after switching `NEXT_PUBLIC_BACKEND_PROVIDER` to `supabase`.

---

## 4. Creating Your First Local Account

1. Open PersonaLive at `http://localhost:3000` (or your HTTPS URL).
2. In the top-right header, click **Sign in (Local Supabase)**.
3. Switch to **Sign up**, enter any email (e.g., `player@localhost.local`) and a password (6+ characters), and click **Create Account**.
4. **Email confirmation on local Supabase**:
   - By default, `supabase start` captures confirmation emails in **Inbucket** at `http://127.0.0.1:54324`. Open the confirmation link there, then sign in.
   - To skip email confirmation on a private local server, set `enable_confirmations = false` under `[auth.email]` in `supabase/config.toml` and restart with `supabase stop && supabase start`.

---

## 5. Verifying the Connection

Check the read-only backend status endpoint:

```bash
curl http://localhost:3000/api/backend/status
```

Expected response when properly configured:

```json
{
  "provider": "supabase",
  "supabaseConfigured": true
}
```

Then sign in, import a character card in the **Character Vault**, refresh the page, and reopen the Vault—your imported character is loaded straight from your local PostgreSQL database.

---

## 6. Backing Up & Restoring Local Supabase Data

Create a timestamped SQL backup of your local PostgreSQL database:

```bash
pg_dump "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  --schema=public \
  --file="personalive_backup_$(date +%Y%m%d).sql"
```

Restore from backup:

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  -f personalive_backup_YYYYMMDD.sql
```

---

## 7. Switching Back to Firebase

Set both provider variables back to `firebase` in `.env` and rebuild:

```dotenv
BACKEND_PROVIDER="firebase"
NEXT_PUBLIC_BACKEND_PROVIDER="firebase"
```
