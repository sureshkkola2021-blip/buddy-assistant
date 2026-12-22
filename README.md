# Buddy — Full-Stack AI Study & English Tutor (Android Tablet App)

A complete **React + Vite PWA frontend** powered by a **Python FastAPI + SQLite backend** designed for a **12-year-old** on an **Android tablet**.

### Why This Full-Stack Version Is Awesome
- **API key stays safely on the server** (`backend/.env` or cloud env vars) — never exposed inside the tablet browser!
- **Real SQLite database** (`backend/buddy.db`) — saves chat history, streaks, XP, badges, saved Word Bank, and Parent Study Report persistently.
- **Installs like a real Android tablet app** — full-screen icon via Chrome PWA install prompt with mic & camera support for textbook photos!
- **Built-in Demo Mode** — works right away even before adding an API key.

---

## Run Locally on Your PC
Just double-click **`start.bat`**!  
It starts the FastAPI backend (which also serves the built React app) and opens `http://localhost:8000`.

### First-Time AI Setup (Parent Lock)
1. Get a free Gemini API key at [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Tap the **🔒 lock icon** in the top bar (default PIN: **`1234`**).
3. Go to **AI Setup**, paste your key, click **Test & Verify Connection**, then **Save Settings**.

---

## Install on Your Son's Android Tablet (Recommended Free Cloud Hosting)
Android tablets require an **`https://`** link for **App Install**, **Microphone**, and **Camera** permissions.

1. Push this `buddy-assistant` folder to a private GitHub repository.
2. Go to [https://render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service**) → pick your repo.
   - Render automatically detects the included `Dockerfile` & `render.yaml`!
3. Add your `GEMINI_API_KEY` environment variable in Render's dashboard.
4. Once live, open the `https://...onrender.com` URL in **Chrome on your son's Android tablet**.
5. Tap the **📲 Install** button in the header (or **⋮ menu → Install app**).
6. **Buddy** is now installed on his home screen—full-screen, safe, and ready for daily English speaking & study!

*(Note: On Render's free tier, the SQLite file resets on redeploy/spin-down; for permanent cloud storage across redeploys, you can attach a persistent disk or switch to a hosted Postgres DB later.)*

---

## Developer Commands
```powershell
# Backend dev server
cd backend
.\.venv\Scripts\uvicorn.exe main:app --reload --port 8000

# Frontend dev server (separate terminal)
cd frontend
npm run dev

# Rebuild production frontend served by FastAPI
cd frontend
npm run build
```
