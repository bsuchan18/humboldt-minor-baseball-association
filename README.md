# HMBA Clubhouse · Phase 1

The public site and volunteer dashboard run locally on one Cloudflare Worker. No accounts, billing, external writes or production credentials are required. The original website and earlier demos remain separate.

See [SETUP.md](SETUP.md) for the volunteer walkthrough and launch checklist. Build the standalone demo with node scripts/volunteer.mjs.

## Branch and deployment

This branch replaces the static website with a Cloudflare Worker. Keep main on GitHub Pages while testing. The previous Pages workflow uploaded the entire repository and is intentionally absent here. Do not merge until the hosting migration is ready.

## Start locally on Windows

Use Node 24 and PowerShell. From this directory run:

```powershell
.\Start-Clubhouse.ps1
```

Open [the public site](http://127.0.0.1:8787/) and [the volunteer dashboard](http://127.0.0.1:8787/admin/). Keep the terminal open. Ctrl+C stops the server. The launcher installs packages on a fresh checkout, initializes missing storage, rebuilds the UI and starts Wrangler. For manual setup use npm ci, npm run setup, then npm run dev. Running setup again reapplies pending migrations and reseeds the two pictures. Existing season rows are preserved.

## Registration

Rally Cap, 11U and 13U share one [TeamLinkt registration directory](https://app.teamlinkt.com/register/find/humboldtbaseball). The public site and local admin read links.registration from the published D1 season. The JavaScript-free fallback is in public/index.html. Keep it aligned if the directory changes. ECBA handles 15U and 18U.

All registration, participant reporting and payments stay on TeamLinkt. No imports, division-specific overrides or checkout widgets are active. The previous standalone registrar demo and parser remain for reference only. Existing database tables are preserved and unused. Do not distribute the old demo to volunteers.

## Architecture and limits

- Vite, React, TypeScript and Tailwind power the registrar. The public HTML, CSS and JS in public/ retain the existing design. Astro was unavailable offline. The public app requires the Worker.
- src/worker.ts serves public season data, R2 photos and a local-only dashboard. The old registration APIs are disabled.
- src/schema.ts defines the Drizzle schema. Generate SQL with npx drizzle-kit generate and apply locally with npm run migrate. The .wrangler directory contains local state. Deleting it loses changes.
- Run npm run check and npm test. Tests use Node's runner and isolated Miniflare D1 and R2 resources. Rebuild after UI edits.
- No TeamLinkt API, synchronization, account provisioning, Git remote or live deployment is configured.

## Next milestones

1. Confirm the 2027 division guide before publication.
2. Set up association accounts, Access authentication, permissions, backups and audit logging.
3. Add volunteer publishing workflows for notices, stories and diamond status.
