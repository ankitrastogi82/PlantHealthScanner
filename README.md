# Plant Health Scanner

Take a photo of a plant and get a health report: how it is doing, what looks wrong
and what to do about it. Past scans stay on the home screen, and a report can be
shared on WhatsApp, as a picture or as a text file.

- `frontend/`: the phone app (Expo SDK 58, React Native)
- `backend/`: the server (FastAPI, MongoDB, OpenAI)

## Try it on your phone

You need [Node.js](https://nodejs.org) 22.13 or newer (an even-numbered release),
[Python](https://www.python.org) 3.11 or newer, and the **Expo Go** app on your phone.
The phone and the computer must be on the same Wi-Fi. These commands are for
Windows PowerShell.

**1. Start the server**

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy env.example .env
.venv\Scripts\python -m uvicorn server:app --host 0.0.0.0 --port 8000
```

If Windows asks, allow Python on private networks. Without that, the phone can't
reach the server.

**2. Start the app** in a second window

```powershell
cd frontend
npx yarn@1.22.22 install
npx expo start
```

Scan the QR code with Expo Go on Android, or with the Camera app on iPhone.
The app finds the server on your computer by itself.

## Turn on real analysis

Without an AI key, every photo gets the same report, marked as a sample. For real
analysis, put your key in `backend/.env` as `OPENAI_API_KEY=...` and restart the server.
Each scan is then a paid OpenAI request.

If your key comes from Emergent, set `EMERGENT_LLM_KEY` instead and install
`requirements-emergent.txt`.

## Keep scans after a restart

Scans are kept in memory by default. To save them, set `MONGO_URL` in `backend/.env`
to a MongoDB address, for example a free MongoDB Atlas cluster.

## How scans stay private

The first time it opens, each app gets a random token from the server and keeps it in
the phone's encrypted storage. The server stores only a hash of it and returns a scan
only to the app that made it. Location and camera details are removed from photos.
There is no login yet, so scans do not move to a new phone.

## Before a public launch

- Host the server behind HTTPS and set `EXPO_PUBLIC_BACKEND_URL` (see `frontend/env.example`).
- Add sign-in if people should keep their scans across phones.
- Build an installable Android app with `npx eas-cli build -p android --profile preview`.

## Checks

```powershell
cd backend
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest tests

cd ..\frontend
npx yarn@1.22.22 typecheck
npx yarn@1.22.22 lint
```
