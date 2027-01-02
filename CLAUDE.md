# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Plant Health Scanner is an Android app (`frontend/`, Expo and React Native) that sends a plant photo to a server (`backend/`, FastAPI and MongoDB), which asks an AI model through OpenRouter for a health report. README.md has the full list of settings, the deployment steps and the privacy notes.

## Commands

Backend, from `backend/` (on Windows use `.venv\Scripts\python` in place of `.venv/bin/python`):

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn server:app --host 0.0.0.0 --port 8000
.venv/bin/python -m pytest tests
.venv/bin/python -m pytest tests/test_api.py::test_history_and_delete   # one test
```

Frontend, from `frontend/` (Node 22.13 or newer, Yarn 1 only):

```bash
npx yarn@1.22.22 install
npx yarn@1.22.22 start
npx yarn@1.22.22 typecheck
npx yarn@1.22.22 lint
```

- The owner develops on Windows, where `npx expo ...` fails with Yarn 1. Use the `yarn` scripts.
- There are no frontend tests, and no CI job runs the backend tests, so run pytest yourself.
- Neither part needs keys to run. Without `OPENAI_API_KEY` the server returns one fixed sample report (`is_sample: true`), and without `MONGO_URL` it uses an in-memory database. The tests force both, unless `TEST_MONGO_URL` is set.

## Architecture

**Identity.** There is no login. `lib/api.ts` registers the device on its first request (`POST /api/devices`) and keeps the returned token in secure storage (`localStorage` on web). The server stores only the token's hash. Every scan query must filter by the `device_id` from `current_device`, because nothing else separates one person's scans from another's. On a 401 the app clears its token, registers again and retries once.

**A scan, end to end.** `lib/photo.ts` holds the chosen photo in a module variable, not a route parameter, because file paths can contain `%` signs that routing changes. `app/scan.tsx` shrinks it and posts base64 to `/api/analyze-plant`. `server.py` re-encodes it, which also removes location data, counts it against the daily limits, calls `analysis.analyze`, and stores the report with the photo and a thumbnail as data URIs. The app then opens `app/result/[id].tsx`, which fetches the scan again by id. The list endpoint leaves out the full photo.

**AI replies.** `analysis.py` holds the prompt and the `Report` model that validates the reply. `amazon_url` is a search link computed by the server, because the model cannot look up real products. Keep it out of the prompt.

**Adding a report field** touches all of these: the prompt, `Report` and `SAMPLE_REPORT` in `analysis.py`; `Scan` and its construction in `server.py`, with a default so that older stored scans still load; the `Scan` type in `lib/api.ts`; `app/result/[id].tsx`; and `reportText` in `lib/share.ts`. The `health_status` values must also match the colours in `lib/theme.ts`.

**Name.** The home screen shows `NameForm` until a name is saved on the device. `DELETE /api/scans` also clears the name and IP address on the server, and the app then forgets its copy. Deleting a single scan does not.

**Errors.** The `detail` text of an `HTTPException` is shown to the user as is, so write it for them and log technical details instead.

## Constraints

- The app is Android only. The web version is handy for development, but picture and text file sharing are hidden there.
- Avoid new Python packages with compiled files. Windows blocks some of them on the owner's computer, which is why `analysis.py` calls the API with `httpx` and not the `openai` package.
- `OPENAI_*` settings are for OpenRouter by default, so model names there look like `openai/gpt-5.2`.
- `EXPO_PUBLIC_*` values are built into the app and are public. Secrets belong only in `backend/.env` or on Render.
- `client_ip` trusts proxy headers only when `RENDER` is set. Revisit it if hosting changes.

## Deployment

Render runs the server from `render.yaml`. `.github/workflows/android.yml` builds the APK. On `main` it also publishes it to the `android-latest` release, using the `EXPO_PUBLIC_BACKEND_URL` Actions variable. A pull request build without that variable only proves that the app compiles.
