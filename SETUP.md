# HMBA Clubhouse launch checklist

## Try it today

Run `node scripts/volunteer.mjs` after installing dependencies, then open Clubhouse-Volunteer.html in a browser. No accounts are required. Use example content. The offline demo resets on refresh. Choose Coach, submit a notice, switch to Editor and publish it. Grounds can post a field report immediately.

For the local site with saved changes, run Start-Clubhouse.ps1 from the clubhouse folder in PowerShell. Visit http://127.0.0.1:8787/admin/ and open the public site in another tab. Refresh the public tab to see approved notices on the Noticeboard and spotlights in Baseball Cards. The local database is shared across sessions on this computer. Demo roles represent groups, not individual accounts. Do not expose this server or submit personal information.

## Private development volunteer roles

Use a distinct, approved email for each individual. Do not share logins, hand off one-time codes, or commit volunteer email addresses to the repository. Cloudflare Access must permit that exact email on the **HMBA development application**, and the `hmba-dev` D1 `volunteers` table must assign the corresponding role. These are independent checks; adding someone to Access alone does not grant a dashboard role. Do not add volunteers as Cloudflare account administrators or use a broad email-domain rule.

| Role | Allowed actions |
| --- | --- |
| Coach | Submit announcements and player spotlights for review; view own submissions and revise returned posts. Cannot publish or update field conditions. |
| Editor | Review, return, publish, edit and archive posts; create live content; update field conditions. |
| Grounds | Post or clear the diamond report immediately. Cannot create or publish posts. |

For a real multi-account acceptance test, sign in with your own email in separate browser profiles (or separate devices) using Cloudflare's email PIN. In the [development dashboard](https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev/admin/), verify the assigned role in the header. With fictional content only: have the Coach submit a notice; confirm it is absent from the homepage until the Editor approves it; return it for changes; have the Coach correct and resubmit it; have the Editor publish, verify it on the development homepage, then archive it. Have the Grounds volunteer post a clearly labeled sample field report, verify it on the development homepage, and clear it. Confirm that each role cannot perform actions outside its permissions. When removing a test volunteer, remove both their D1 role and their Access authorization without changing other approved accounts.

## Publishing workflow (Phase 2)

- **Save draft** allows an incomplete new announcement or spotlight to be resumed from Drafts. Only its author can see or discard it. A saved revision of a returned post stays in Needs edits, with the previous review feedback available, until the author explicitly submits it again. Editing a live or scheduled post is an editorial action; the existing public version stays unchanged until the editor confirms the update from the preview.
- **Return for edits** requires reviewer feedback, visible to the author and editors in the dashboard only. The public noticeboard and cards never receive drafts or comments. Spotlight permission must still be explicitly confirmed before submission/publishing.
- **Schedule publication** is available to editors on new posts, approved submissions and posts that are still scheduled. Enter a Saskatchewan local date and time or leave it blank to publish now. An approved scheduled item becomes visible on homepage requests at/after that time; the last day to display ends at midnight SK time. No separate cron worker runs; visitors with a page already open may need to refresh. A live item cannot be postponed by editing its publication date.
- **Notifications** appear in the dashboard when the editor has review requests or a contributor has returned posts. The dashboard checks for changes approximately once a minute while visible, or when refreshed; polling pauses during editing. No email or SMS delivery service is configured.
- **Website preview** shows the noticeboard layout and both sides of a baseball card. **Publishing history** records new saves, submissions, review decisions, scheduling, edits and archiving with role and time. Existing older posts have no historical events prior to this feature; history starts with the next change. This is a per-post history, not yet a complete administrative audit log or backup system.
- Use the role menu in the header to sign out of Cloudflare Access. Use separate browser sessions when testing multiple accounts; never share PINs.

Acceptance checklist (development only): save a partly written draft, reload and reopen it as the author, confirm another account cannot see it, finish and submit; return it with an actionable comment, save a revision, resubmit and approve it for a future time. Confirm it is hidden until that time and visible after a homepage refresh, then archive it. Try a spotlight without publication permission, and test that history and feedback are absent from the homepage. Verify the editor review notification, author feedback notification, mobile previews, and sign-out.

## HMBA decisions and accounts

- [ ] Identify the person responsible for domain renewal and the person with access to DNS. Record where email and the current TeamLinkt website are hosted. Leave the existing DNS records in place.
- [ ] Confirm a long-term HMBA contact address. Designate two individuals with separate administrator logins and MFA. Keep recovery details under board control.
- [ ] Use an association-owned [Cloudflare account](https://dash.cloudflare.com/) and preferably a [GitHub organization](https://github.com/organizations/new) with a private repository. Check for existing accounts first. Keep credentials and recovery codes out of chat and source control.
- [ ] Choose an editor, a backup editor, a coach and a grounds lead for testing. Agree on whether a single report covering all diamonds is sufficient. Decide who confirms and records permission for youth spotlights.
- [ ] Ask TeamLinkt for direct addresses for schedules, scores, locations and contact that remain valid if the main domain moves. Retain the existing registration directory. No registration API or payment setup is needed.

## Technical setup before inviting volunteers

- [ ] Choose a staging hostname on an active Cloudflare zone. If HMBA DNS is elsewhere, plan and verify a complete DNS migration separately. Preserve email, existing TeamLinkt service and DNSSEC arrangements. Start with local testing until this is resolved.
- [ ] Create separate staging and production D1 databases and private R2 buckets. Review R2 checkout and usage billing before enabling it. Use separate environment bindings. The current configuration only contains local placeholders. Apply migrations, load reviewed content and photos and test a backup restore.
- [ ] Replace preview roles with verified Cloudflare Access identities. Protect both /admin and /api and their descendants. Require approved email addresses and verify issuer, audience, signature and expiry in the Worker. Map each approved identity to permissions on the server. Reject missing, revoked or unassigned identities. Remove the local role selector and test with separate accounts. Never enable LOCAL_ADMIN in staging or production.
- [ ] Add per-user audit history, ownership checks and account removal. Test permissions, rejection, expiry, consent withdrawal and rollback before launch. Review website content for the new season. The local seed is still the 2026 guide.
- [ ] Stage a complete registration handoff, verify old URLs and email, obtain board sign-off and retain a rollback plan before making changes to the public domain.

## References

[Cloudflare Access application setup](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Email PINs](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) · [Token validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) · [D1](https://developers.cloudflare.com/d1/get-started/) · [R2](https://developers.cloudflare.com/r2/get-started/)
