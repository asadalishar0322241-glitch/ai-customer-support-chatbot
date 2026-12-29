# AI Customer Support Chatbot

A support chatbot that answers from your own business information, with a dashboard to manage it
and a chat widget you can add to any website.

## Features

- Chat widget in one plain JavaScript file (`/widget.js`), with a demo page at `/demo`
- Answers come only from your settings, knowledge base and FAQs
- Replies in English, Urdu or Roman Urdu (with a Groq API key)
- Backup replies from saved FAQs when the AI is unavailable
- Hand-over to human support, with staff replies in the same chat
- Dashboard: conversations, knowledge base (text, PDF, TXT), FAQs, settings, analytics

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** FastAPI, SQLAlchemy, SQLite
- **AI:** Groq API

## Run locally

You need Python 3.11+ and Node.js 22+. Commands are for Windows PowerShell.

Backend (first terminal):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000
```

On first start it creates the database and fills it with a made-up demo shop.
To get AI replies, put a free key from <https://console.groq.com/keys> in `backend/.env` as
`GROQ_API_KEY`.

Dashboard (second terminal):

```powershell
cd frontend
npm install
Copy-Item .env.example .env.development.local
npm run dev
```

Open <http://localhost:5173> for the dashboard and <http://localhost:8000/demo> for the widget.

Tests: `.\.venv\Scripts\python.exe -m pytest` in `backend`, `npm run build` in `frontend`.

## Deploy

**Vercel (used for the live demo, no card needed)**, as two projects:

- `backend`: set `DATABASE_URL=sqlite:////tmp/support.db`, `ADMIN_API_KEY` (a long random value)
  and `CORS_ORIGINS` (the dashboard address), then run `npx vercel --prod`.
- `frontend`: set `VITE_API_URL` to the backend address, then run `npx vercel --prod`.

The dashboard asks for the admin key when you open it. For a public demo with made-up data only,
`OPEN_ADMIN=true` on the backend removes the login: anyone can then read and change everything.

**Alternatives:** [render.yaml](render.yaml) is a Render Blueprint for the backend (Render may ask
for a card). For your own server see [DEPLOYMENT.md](DEPLOYMENT.md).

On Vercel and on Render's free plan the SQLite database is temporary: conversations and edits are
lost, and the demo data comes back. Use a hosted database for real customers.
