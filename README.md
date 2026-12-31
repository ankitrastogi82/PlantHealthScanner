# Plant Health Scanner

Take a photo of a plant and get a health report: how it is doing, what looks wrong
and what to do about it. Past scans stay on the home screen, and a report can be
shared on WhatsApp, as a picture or as a text file.

- `frontend/`: the Android app (Expo SDK 58, React Native)
- `backend/`: the server (FastAPI, MongoDB, OpenRouter)

The app talks only to your server. The server talks to OpenRouter and to the database, so
your keys never reach the phone.

## Keys and settings

| Name | Where to set it | Needed? | What it is |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Render, on the service's Environment page | Yes | Secret key from [OpenRouter](https://openrouter.ai/settings/keys). Without it, every photo gets a sample report. |
| `MONGO_URL` | Render, on the service's Environment page | Yes | MongoDB Atlas connection string, with the password filled in. Without it, scans are lost on every restart. |
| `EXPO_PUBLIC_BACKEND_URL` | GitHub, under Settings > Secrets and variables > Actions > **Variables** | Yes | Your server's `https://` address, with no `/api` at the end. Not a secret. |
| `OPENAI_MODEL` | Render | No | Any [OpenRouter model](https://openrouter.ai/models) that accepts images. Defaults to `openai/gpt-5.2`. |
| `OPENAI_BASE_URL` | Render | No | Defaults to OpenRouter. To use an OpenAI key instead, set `https://api.openai.com/v1` here and `gpt-5.2` as the model. |
| `DB_NAME` | Render | No | Defaults to `plant_health`. |
| `DAILY_SCANS_PER_DEVICE` | Render | No | Defaults to 20. |
| `DAILY_SCANS_TOTAL` | Render | No | Defaults to 200. |

Never put the first two in the code, in `env.example`, in GitHub variables or in the app.
On your own computer they go in `backend/.env`, which Git ignores.

## Put it online

1. **Database.** Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
   Add a database user, and under Network Access allow `0.0.0.0/0`, because the server's
   address can change. Copy the connection string and replace the password placeholder in it.
2. **Server.** On [Render](https://dashboard.render.com/blueprints), create a new Blueprint
   from this repository. It reads `render.yaml` and asks for `OPENAI_API_KEY` and `MONGO_URL`.
   When it is live, open its address with `/api/` added. It should say `"sample_mode":false`.
3. **App.** In this repository on GitHub, add the `EXPO_PUBLIC_BACKEND_URL` variable with
   your Render address. Then open Actions > Android app > Run workflow.
4. **Phone.** When the run finishes, open
   [the download link](https://github.com/ankitrastogi82/PlantHealthScanner/releases/latest/download/plant-health-scanner.apk)
   on an Android phone and allow installing from the browser.

After that, every change to the app on `main` builds a new version at the same link.
If the server's address changes, update the variable and run the workflow again.

A free Render server sleeps after 15 minutes without use, so the next scan can take
about a minute longer.

## Run it on your own computer

You need [Node.js](https://nodejs.org) 22.13 or newer (an even-numbered release),
[Python](https://www.python.org) 3.11 or newer, and the **Expo Go** app on your phone.
The phone and the computer must be on the same Wi-Fi. These commands are for
Windows PowerShell.

Start the server. If Windows asks, allow Python on private networks.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy env.example .env
.venv\Scripts\python -m uvicorn server:app --host 0.0.0.0 --port 8000
```

Start the app in a second window, then scan the QR code with Expo Go. The app finds the
server on your computer by itself.

```powershell
cd frontend
npx yarn@1.22.22 install
npx yarn@1.22.22 start
```

`npx expo start` does not work on Windows here, because of how this version of Yarn
writes its shortcuts.

Put your keys in `backend/.env` for real analysis and saved scans.

## How scans stay private

The first time it opens, each app gets a random token from the server and keeps it in
the phone's encrypted storage. The server stores only a hash of it and returns a scan
only to the app that made it. Location and camera details are removed from photos.
There is no login yet, so scans do not move to a new phone and are lost if the app is
uninstalled.

## Names and IP addresses

The app asks for a name the first time it opens and remembers it on that device. It asks
again only after "Delete all my scans", or when the app's or browser's data is cleared.
Deleting single scans does not count.

The server saves the name and the IP address it was sent from in the `devices` collection,
as `name` and `client_ip`. In Atlas, open Browse Collections, then `plant_health` and
`devices`. "Delete all my scans" removes both. The `device_id` on each scan matches the
`id` of its device.

The server reads the IP address from the connection, because an app or web page cannot
see its own public address. On your own computer it is a local address such as
`127.0.0.1` or `192.168.1.5`. On Render it comes from the headers that Render's proxy
sets. Behind any other proxy you would save the proxy's address instead, so check
`client_ip` in `backend/server.py` if you change hosting.

## Before a Play Store release

The downloadable app is signed with the shared test key that Expo provides. That is fine
for trying it out, but the Play Store needs your own signing key.

## Checks

```powershell
cd backend
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest tests

cd ..\frontend
npx yarn@1.22.22 typecheck
npx yarn@1.22.22 lint
```
