# Family Tree Tracker

Persistent family tree admin app with:
- `Express` backend
- `Postgres` database
- Browser UI for root setup, add/edit/delete people, partners, and descendants
- Profile images per person (URL or uploaded image stored in DB as data URL)

## Local run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env` (or set env vars in your shell):
   ```bash
   DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DBNAME
   FRONTEND_ORIGIN=http://localhost:3000
   ```
3. Start server:
   ```bash
   npm start
   ```
4. Open:
   `http://localhost:3000`

## Deploy: Render (API + DB) + Vercel (Frontend)

### 1) Deploy backend on Render

1. Push this repo to GitHub.
2. In Render, create a **Blueprint** from this repo.
3. Render will use `render.yaml` to provision:
   - `family-tree-db` (Postgres)
   - `family-tree-api` (Node web service)
4. After deploy, copy your API URL:
   - Example: `https://family-tree-api.onrender.com`

### 2) Configure frontend API URL

1. In [`public/config.js`](/c:/Users/Hp/Desktop/Family tree tracker/public/config.js), set:
   ```js
   window.APP_CONFIG.API_BASE_URL = "https://family-tree-api.onrender.com";
   ```
2. Commit and push that change.

### 3) Deploy frontend on Vercel

1. Import this GitHub repo in Vercel.
2. Vercel uses `vercel.json` and serves static files from `public/`.
3. Deploy.
4. Copy your Vercel URL:
   - Example: `https://family-tree-tracker.vercel.app`

### 4) Allow Vercel origin in Render CORS

1. In Render service `family-tree-api`, set env var:
   - `FRONTEND_ORIGIN=https://family-tree-tracker.vercel.app`
2. Redeploy Render service.

## API health check

- `GET /api/health` returns `{ "ok": true }`

## Notes

- Use "Reset Tree From New Root" in the UI to wipe and start a new lineage.
- Profile image uploads are limited to 6MB in the browser UI.
