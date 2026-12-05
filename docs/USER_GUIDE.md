# PersonaLive RPG Studio — User Guide

Welcome to **PersonaLive RPG Studio**, an interactive contemporary-drama role-play experience combining real-time voice and webcam conversation, guided character creation, and TavernAI character card support.

---

## 1. Title Screen & Starting an Encounter

When you open the app, you land on the **Title Screen**:

- **Featured Contemporary Cast**: Three ready-to-play characters paired with atmospheric scenes:
  - **Elena Vance** (*The Velvet Note Lounge*, Midnight) — Investigative journalist & ex-fiancée.
  - **Marcus Chen** (*SoHo Architecture Studio*, Evening) — Architectural rival turned late-night loft partner.
  - **Nadia Okafor** (*Skyline Terrace Conservatory*, Evening) — Botanist and rooftop conservatory curator.
  - Click any character card to enter the **Live Drama Stage** immediately.
- **Story Architect Onboarding**: Opens an interactive AI co-writer to design a brand-new persona and scene from scratch.
- **Character Vault & Card Import**: Browse your full roster and import custom PNG V2/V3 or JSON character cards.
- **Account & Cloud Sync** (top right):
  - In **Firebase mode** (default), click **Sign in for Cloud Sync** to sign in with Google and sync custom characters to Firestore and enable Google Drive backups.
  - In **Local Supabase mode** (self-hosted), click **Sign in (Local Supabase)** to sign in or create an account on your local server.

---

## 2. Creating Characters with the Story Architect

1. Click **Story Architect Onboarding** from the Title Screen.
2. Describe the character, relationship dynamic, emotional tension, or setting you want (e.g., *"A burnt-out ER resident who bumps into their estranged sibling at a 24-hour laundromat"*).
3. Iterate naturally with the Story Architect until you are happy with the persona.
4. Ask the Architect to finalize the card (it outputs structured `Name:`, `Tagline:`, `Description:`, `Personality:`, `Scenario:`, `First Message:`, and `Voice Name:` fields).
5. A green **Character Ready** banner appears above the input bar. Click **Launch Live Stage** to save the character (when signed in) and begin your live encounter.

---

## 3. Importing Character Cards (PNG V2/V3 & JSON)

1. Click **Character Vault & Card Import** on the Title Screen.
2. Click or drop a `.png` or `.json` file into the upload zone:
   - **PNG V2 / V3 Cards**: Standard TavernAI / SillyTavern PNG cards containing base64-encoded or JSON `chara` / `ccv3` `tEXt` metadata chunks. The PNG artwork itself is preserved as the character's portrait.
   - **JSON Cards**: Supports both V2 wrapped (`{ "data": { "name": ..., "first_mes": ... } }`) and flat JSON schemas (`name`, `description`, `personality`, `first_mes` / `firstMessage`, `scenario`, `tagline`, `voiceName`, `tags`).
3. Imported cards appear immediately at the top of the **Available Roster**. If you are signed in to Firebase or your Local Supabase backend, they are automatically saved to your account.
4. Click any card to launch it onto the Live Stage, or click the trash icon on custom/imported cards to remove them.

---

## 4. Playing on the Live Drama Stage

Once a scene starts, the stage connects automatically to the `/live` WebSocket endpoint for real-time voice and webcam interaction.

### Voice & Webcam Controls
- **Allow Permissions**: On first launch, your browser prompts for **Microphone** and **Camera** access.
  - Microphone audio is downsampled to 16 kHz PCM and streamed continuously while unmuted.
  - Camera preview appears in the lower-right picture-in-picture window and streams 1 JPEG frame per second so the character can react to visual cues, props, or expressions.
  - If you decline camera access, the stage automatically falls back to audio-only. If both mic and camera are unavailable, **Text Dialogue** remains fully usable.
- **Bottom Controls**:
  - **Mic button**: Mute or unmute live microphone streaming at any time.
  - **Camera button**: Turn webcam streaming on or off.
- **Natural Interruption**: Speaking while the character is talking automatically interrupts their playback so conversations flow naturally.
- **Natural Voice Commands**: Speak directives in context during a scene (for example, *"Pause a moment—let's step outside onto the balcony"* or *"Lower your voice, someone is listening"*) and the character adapts immediately.

### Text Dialogue & Affinity
- Use the right-hand panel to read the **Live Transcript** or type replies directly in the input bar (`Enter` or Send button).
- Each text exchange updates the **Affinity** gauge in the top header and appends to the session transcript.

### Pause Menu & Ending a Scene
- Click **Pause** (top right) to pause and jump to the Journal or return to the Title Screen.
- Click **End Stage** (top left) to cleanly disconnect the live audio/video session and return to the Title Screen.

---

## 5. Session Journal & AI Recaps

1. Click **Journal** in the stage header (or from the Pause menu).
2. Review the full **Live Transcript Log** recorded during the current session.
3. Click **Generate Journal Recap** to synthesize a dramatic title and two-paragraph narrative summary of relationship developments.
4. When connected to a Local Supabase backend and signed in, recaps and their transcripts are saved automatically and reloaded next time you open the journal for that character.

---

## 6. Google Drive Backup (Firebase Mode)

1. Sign in with Google on the Title Screen.
2. Click **Drive Backup** in the header.
3. Click **Start Cloud Backup** and confirm the prompt.
4. The app uploads a dated JSON snapshot (`PersonaLive_Backup_YYYY-MM-DD.json`) of your active character, scene, and transcript to your Google Drive using the minimal `drive.file` scope.

---

## 7. Troubleshooting

| Symptom | Cause & Fix |
| --- | --- |
| Status stays on **Text Fallback Mode** | Check that `GEMINI_API_KEY` is configured on the server and that your reverse proxy forwards WebSocket upgrade headers for `/live`. |
| Browser does not prompt for Microphone / Camera | Browsers block `getUserMedia` on insecure HTTP origins other than `localhost` / `127.0.0.1`. When accessing a self-hosted server over LAN or a domain, serve it over HTTPS (see `docs/DEPLOYMENT.md`). |
| Imported PNG fails with *"Could not find a valid TavernAI V2/V3 'chara' metadata chunk"* | Some image hosts strip PNG `tEXt` metadata chunks when re-encoding images. Export the original V2 PNG or JSON file directly from your character editor. |
| Drive backup returns an expired token message | Click **Yes, Back Up** again to refresh the in-memory Google OAuth token. |
