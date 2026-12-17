# Hostinger Production Deployment Guide (Rejoy Solar Power)

## 1. Hostinger hPanel Configuration

Configure the Node.js Web App in **Hostinger hPanel → Websites → Manage → Node.js** with these exact settings:

- **Runtime:** `Node.js 22`
- **Framework / Application type:** `Express`
- **Application root (working directory):** Repository root (the folder containing `package.json`, `server.cjs`, `vite.config.ts`, and `scripts/build-server.mjs`)
- **Entry file:** `server.cjs`
- **Build command:** `npm run build`
- **Start command:** `npm start` *(runs `node server.cjs`)*

> **Why `dist/` must be built before startup:** `dist/` is intentionally excluded from Git (`.gitignore`). Hostinger's `Express` preset often defaults `Build command` to `none`. To guarantee production artifacts are generated even when Hostinger runs only `npm install` / `npm ci`, `package.json` also defines `"postinstall": "npm run build"`.

## 2. Required Environment Variables in Hostinger

Configure these in Hostinger's Node.js environment variables panel (never commit secrets to Git):

- `NODE_ENV=production`
- `APP_NAME="Rejoy ERP"`
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (and `DB_SSL` if required by your MySQL host)
- `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=rejoysolarpower@gmail.com`, `SMTP_PASS` (Gmail App Password generated for `rejoysolarpower@gmail.com`), `MAIL_FROM_NAME="Rejoy ERP"`, `MAIL_FROM=rejoysolarpower@gmail.com`
- `SMTP_ENCRYPTION_KEY` *(required if storing/editing Gmail App Password in Admin Dashboard → Email Configuration; generate 64-char hex via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)*
- `ADMIN_SETUP_TOKEN` (only needed until first Super Admin is initialized)
- Optional: `APP_URL=https://rejoysolarpower.com`, `GEMINI_API_KEY`

> Never drop, truncate, or recreate the MySQL database on deployment. Existing CMS tables, admin users, leads, and uploaded files are preserved automatically.

## 3. Manual Build Before Restarting (If Deploying via Hostinger File Manager / SSH / Terminal)

From the application root directory:

```bash
npm ci
npm run build
```

Confirm both production build outputs exist and are non-empty before restarting the Node.js app:

- `dist/index.html`
- `dist/server.cjs`

Then click **Restart** on the Node.js application in Hostinger hPanel. Do **not** run `vite` or `esbuild` inside `server.cjs`; startup executes `node server.cjs` only.

## 4. Post-Deployment Verification

After restarting the Hostinger Node.js app, verify live endpoints:

1. `GET https://rejoysolarpower.com/api/health` → HTTP `200` `application/json`, header `X-Rejoy-Server: express`, `"server": "express"`, `"runtime": "dist/server.cjs"`, `"database": "connected"`
2. `GET https://rejoysolarpower.com/` → HTTP `200` `text/html`
3. `GET https://rejoysolarpower.com/api/cms/bootstrap` → HTTP `200` `application/json` (live CMS data, no `"fallback": true`)
4. `GET https://rejoysolarpower.com/api/nonexistent-check` → HTTP `404` `application/json` (never HTML)
