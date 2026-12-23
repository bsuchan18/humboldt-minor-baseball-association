# HMBA Clubhouse

See [SETUP.md](SETUP.md) for the volunteer walkthrough and launch checklist. Build the standalone demo with node scripts/volunteer.mjs.

## Branch and deployment

Keep main on GitHub Pages until the hosting migration is approved. Its old workflow uploads the whole repository. Do not restore that workflow on develop or publish the Worker source as static files.

Start each feature from an up-to-date develop branch. Use a short-lived feature branch, open a pull request with **develop** selected as the base, and review the Clubhouse check before merging. The default GitHub base is still main. Pull requests targeting main or develop run checks only. A push to develop deploys the latest passing tip to the [private development site](https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev/) without seeding the database. No production deployment is configured here.

### GitHub Actions setup

In repository Settings > Environments, create development and allow only the develop branch to deploy. Add CLOUDFLARE_API_TOKEN as an environment secret using an HMBA-only Cloudflare API token with Workers Scripts Edit. Keep the token out of source control and chat. The Worker already has a D1 binding. The workflow needs no DNS or registration access. If the first push ran before setup, re-run the failed deployment job for the current tip after saving the secret.

The local npm run deploy:dev command also seeds missing season data. Use it only when initializing the development environment or for a manual deployment from a tested develop checkout.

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
- src/worker.ts serves public season data, local R2 or hosted static photos and the volunteer dashboard. The old registration APIs are disabled.
- src/schema.ts defines the Drizzle schema. Generate SQL with npx drizzle-kit generate and apply locally with npm run migrate. The .wrangler directory contains local state. Deleting it loses changes.
- Run npm run check and npm test. Tests use Node's runner and isolated Miniflare D1 and R2 resources. Rebuild after UI edits.
- The hosted site requires Cloudflare Access and a matching D1 volunteer role. Keep LOCAL_ADMIN limited to loopback development.

## Next milestones

1. Confirm the 2027 division guide before publication.
2. Test additional volunteer roles and plan backups and audit logging.
3. Add volunteer publishing workflows for notices, stories and diamond status.
