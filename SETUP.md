# HMBA Clubhouse launch checklist

## Try it today

Run `node scripts/volunteer.mjs` after installing dependencies, then open Clubhouse-Volunteer.html in a browser. No accounts are required. Use example content. The offline demo resets on refresh. Choose Coach, submit a notice, switch to Editor and publish it. Grounds can post a field report immediately.

For the local site with saved changes, run Start-Clubhouse.ps1 from the clubhouse folder in PowerShell. Visit http://127.0.0.1:8787/admin/ and open the public site in another tab. Refresh the public tab to see approved notices on the Noticeboard and spotlights in Baseball Cards. The local database is shared across sessions on this computer. Demo roles represent groups, not individual accounts. Do not expose this server or submit personal information.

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
