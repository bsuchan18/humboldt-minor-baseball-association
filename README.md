# HMBA Clubhouse

See [SETUP.md](SETUP.md) for the volunteer walkthrough and launch checklist. Build the standalone publishing demo with node scripts/volunteer.mjs.

## Branch and deployment

Keep main on GitHub Pages until the hosting migration is approved. Its old workflow uploads the whole repository. Do not restore that workflow on develop or publish the Worker source as static files.

Start each feature from an up-to-date develop branch. Use a short-lived feature branch, open a pull request with **develop** selected as the base, and review the Clubhouse check before merging. The default GitHub base is still main. Pull requests targeting main or develop run checks only. A push to develop deploys the latest passing tip to the [private development site](https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev/) without reseeding the database. No production deployment is configured here.

### GitHub Actions setup

In repository Settings > Environments, create development and allow only the develop branch to deploy. Add CLOUDFLARE_API_TOKEN as an environment secret using an HMBA-only Cloudflare API token with Workers Scripts Edit and D1 Edit. Keep the token out of source control and chat. The additive website content migration runs before deploying the Worker; it does not replace existing content or volunteer accounts. The workflow needs no DNS or registration access. If the D1 migration fails with a permissions error, update the token permission or replace the environment secret with a newly scoped token, then re-run the failed deployment job for the current tip.

The local npm run deploy:dev command also seeds missing season data. Use it only when initializing the development environment or for a manual deployment from a tested develop checkout.

## Start locally on Windows

Use Node 24 and PowerShell. From this directory run:

```powershell
.\Start-Clubhouse.ps1
```

Open [the public site](http://127.0.0.1:8787/) and [the volunteer dashboard](http://127.0.0.1:8787/admin/). Keep the terminal open. Ctrl+C stops the server. The launcher installs packages on a fresh checkout, initializes missing storage, rebuilds the UI and starts Wrangler. For manual setup use npm ci, npm run setup, then npm run dev. Running setup again reapplies pending migrations and reseeds the two pictures. Existing season rows are preserved.

## Registration and website administration

Rally Cap, 11U and 13U share one [TeamLinkt registration directory](https://app.teamlinkt.com/register/find/humboldtbaseball). ECBA handles 15U and 18U. Editors can change the registration link and other website content from Website content without committing files. All registration, participant reporting and payments stay on TeamLinkt. No imports, division-specific overrides or checkout widgets are active. The old standalone registrar demo and parser remain for reference only. Do not distribute the old demo to volunteers.

## Architecture and limits

- React, TypeScript and Vite power the volunteer dashboard. The public HTML, CSS and JS retain the existing design; the Worker supplies content, rewritten page copy and published photos.
- Website content has a saved draft, published version and one restorable previous version. Editors manage routine site content and photos. Administrators manage CMS accounts and roles in Volunteers, with an access-change history; Cloudflare sign-in approval is separate. The design, navigation structure, deployment and creation of new season database partitions remain technical administration. See [the one-time Administrator setup](SETUP.md#volunteer-administration-phase-4).
- The photo library stores up to 500 resized WebP images (300,000 bytes each, roughly 150 MB total payload) in the existing D1 database. No new R2 service or payment setup is needed for this library. Monitor actual D1 usage, including database overhead, earlier data and request limits. Bundled starter assets are read-only.
- src/schema.ts defines the Drizzle schema. Generate SQL with npx drizzle-kit generate and apply locally with npm run migrate. The .wrangler directory contains local state. Deleting it loses changes.
- Run npm run check and npm test. Tests use Node's runner and isolated Miniflare D1 and R2 resources. Rebuild after UI edits.
- The hosted site requires Cloudflare Access and a matching D1 volunteer role. Active volunteers can update only their own display name via My profile, and searchable help is role-specific. The free Cloudflare login branding is configured separately in the dedicated HMBA account (see SETUP.md). Keep LOCAL_ADMIN limited to loopback development.

## Next milestones

1. Review and confirm the 2027 division guide before publishing.
2. Test website editing and uploads in private development, including mobile, rollback and consent removal.
3. Plan backups and complete launch-day access and public-domain readiness checks.
