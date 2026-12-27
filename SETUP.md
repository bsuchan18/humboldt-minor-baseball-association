# HMBA Clubhouse launch checklist

## Try it today

Run `node scripts/volunteer.mjs` after installing dependencies, then open Clubhouse-Volunteer.html in a browser. No accounts are required. Use example content. The offline demo resets on refresh. Choose Coach, submit a notice, switch to Editor and publish it. Grounds can post a field report immediately.

For the local site with saved changes, run Start-Clubhouse.ps1 from the clubhouse folder in PowerShell. Visit http://127.0.0.1:8787/admin/ and open the public site in another tab. Refresh the public tab to see approved notices on the Noticeboard and spotlights in Baseball Cards. The local database is shared across sessions on this computer. Demo roles represent groups, not individual accounts. Do not expose this server or submit personal information.

## Private development volunteer roles

Use a distinct, approved email for each individual. Do not share logins, hand off one-time codes, or commit volunteer email addresses to the repository. Cloudflare Access must permit that exact email on the **HMBA development application**, and the `hmba-dev` D1 `volunteer_accounts` directory must contain an active account. These are independent checks; adding someone to Access alone does not grant a dashboard role. Do not add volunteers as Cloudflare account administrators or use a broad email-domain rule.

| Role | Allowed actions |
| --- | --- |
| Administrator | All Editor actions plus manage CMS accounts, assign roles, deactivate/reactivate access and review account-change history. Does not grant GitHub or Cloudflare account privileges. |
| Coach | Submit announcements and player spotlights for review; view own submissions and revise returned posts. Cannot publish or update field conditions, website content or photos. |
| Editor | Review, return, publish, edit and archive posts; create live content; update field conditions; manage and publish website content and photos. |
| Grounds | Post or clear all or selected diamond conditions immediately. Cannot create or publish posts. |

For a real multi-account acceptance test, sign in with your own email in separate browser profiles (or separate devices) using Cloudflare's email PIN. In the [development dashboard](https://hmba-clubhouse-dev.humboldt-minor-baseball.workers.dev/admin/), verify the assigned role in the header. With fictional content only: have the Coach submit a notice; confirm it is absent from the homepage until the Editor approves it; return it for changes; have the Coach correct and resubmit it; have the Editor publish, verify it on the development homepage, then archive it. Have the Grounds volunteer post a clearly labeled sample field report, verify it on the development homepage, and clear it. Confirm that each role cannot perform actions outside its permissions. When removing a test volunteer, deactivate their CMS account and remove their Access authorization without changing other approved accounts.

## Volunteer administration (Phase 4)

The additive `0004_volunteer_administration.sql` migration imports existing accounts without changing their roles. It creates a managed directory and private access-change history. The old active-only `volunteers` table is a compatibility mirror, not the source for new account changes. Deactivation also removes the legacy grant so a Worker rollback does not accidentally re-enable it.

**One-time setup:** after the migration has run in the intended environment, a trusted HMBA Cloudflare database administrator selects an existing approved Editor as the initial Administrator. In that environment's D1 console, first verify the account (replace the placeholder with its exact approved sign-in email):

```sql
SELECT email, role, active FROM volunteer_accounts
WHERE email = lower(trim('approved-admin-email@example.com'));
```

If the result is the intended active Editor and the association has authorized the promotion, run:

```sql
UPDATE volunteer_accounts
SET role = 'Administrator', revision = revision + 1,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now'),
    updated_by = 'Authorized initial setup'
WHERE email = lower(trim('approved-admin-email@example.com'))
  AND active = 1 AND role = 'Editor'
  AND NOT EXISTS (SELECT 1 FROM volunteer_accounts
                  WHERE role = 'Administrator' AND active = 1);
```

Verify the result with the SELECT above, reload the dashboard, and use **Volunteers**. This one-time operation is deliberately not automatic: existing Editors are not silently elevated. Record the authorized initial setup in the board's records; the in-dashboard audit covers subsequent CMS account changes. Never commit real addresses to SQL files or seed data. Establish a second, board-approved Administrator with a separate login for continuity. Local preview can select Administrator in the role menu without changing any remote data.

- Add the person's exact approved email, optional display name and role. The email is normalized and duplicate addresses are rejected. There is no automatic invitation or Cloudflare policy update; the Cloudflare account owner must authorize the same address on the appropriate Access application. An account here alone cannot sign in.
- Use Edit to change someone's role or display name. Email changes require a new account and deactivation of the old account. Role changes take effect on the next authenticated request. A changed publishing role can affect access to private drafts tied to the old role; complete or hand off existing work first. Administrators use Editor permissions for publishing and therefore retain their existing editor drafts.
- Deactivate to remove CMS access even for a previously issued Access token. Reactivate restores the selected CMS role. Account records and content remain; do not delete history. Remove a departing person's separate Cloudflare Access authorization as well.
- An Administrator cannot change their own role or deactivate their own account; a different active Administrator is required. Any active volunteer may edit only their own display name in **My profile**. The server revalidates permissions, rejects stale edits and logs successful account changes atomically. Access history displays the latest 50 recorded actions, not a full website-content audit. Existing imported accounts do not have invented history.
- Test with approved separate accounts: create a fictional account in local preview; search/filter, change role, deactivate and reactivate it; refresh and inspect history. On development, verify the actual new role after sign-in and confirm a deactivated test account receives a denial even with an existing session, then restore only the intended permissions. Check that Editor, Coach and Grounds cannot access the directory, including by requesting `/api/volunteers` directly.

## Volunteer experience

- The header shows the authenticated volunteer's display name (or their sign-in email if no name has been entered) and assigned role. Open the account menu to access **My profile**, **Volunteer help**, the website and **Sign out**. On mobile the help and website links are inside that menu.
- **My profile** updates the logged-in volunteer's display name only. Email, role and account status are read-only. Names remain in the private CMS and are not published. The update is recorded in the access history. The local role selector uses fictional profiles and temporary display-name changes; this is not a login method.
- **Volunteer help** contains searchable, role-appropriate instructions for publishing, review, website/photos, diamond reporting, volunteer management and sign-in. It uses no external service or paid plan. Contact an HMBA administrator for access or unresolved issues; never share a sign-in PIN.
- Acceptance test: sign in under each approved role in separate sessions, verify the displayed identity, edit the display name, reload, and confirm it persisted. Confirm email and role cannot be changed in the profile; verify a stale edit is rejected, the account history records profile updates, and the help topics match the signed-in role. Check the menu on a phone and sign out from a test session.

### Cloudflare Access login branding (Zero Trust Free)

The actual sign-in screen is owned by Cloudflare Access, not the Worker. In the dedicated **Humboldt Minor Baseball** account, open **Zero Trust > Reusable components > Custom pages > Access login page > Manage**. Keep the existing policies, email PIN identity provider, team domain, issuer and audience unchanged. The basic free branding settings saved for development are:

- Organization: Humboldt Minor Baseball
- Logo URL: `https://raw.githubusercontent.com/bsuchan18/humboldt-minor-baseball-association/main/assets/HMBA_Logo_white.png`
- Header: Welcome to the Dodgers Clubhouse
- Message: Volunteer sign-in only. Enter your approved email address to receive a one-time PIN. Need help? Contact an HMBA administrator.
- Background: `#20366D` (HMBA navy)

The existing crest is already in the public GitHub repository and is accessible before authentication. Do not expose private development assets or relax Access to display a logo. If moving the logo later, use a stable, publicly accessible HTTPS image URL. These preferences apply to all Access applications in the dedicated HMBA account, not just development; preview before saving. Cloudflare's fully custom HTML templates require a paid plan and are out of scope. See [Access login page settings](https://developers.cloudflare.com/cloudflare-one/reusable-components/custom-pages/access-login-page/).

## Publishing workflow (Phase 2)

### Individual diamond availability

- In **Update diamonds**, select a status and choose **Apply to all** to prepare a common update. Override any individual diamond, or keep the others unchanged. Add an optional public note and publish the selected fields together. A field marked **Not posted** tells families to check with their coach; it is not a confirmation that a field is open.
- Each status expires 24 hours after that individual field is updated. Changing one diamond does not extend the other fields. The homepage Diamond Report and Game day panel show each field and its update time. Mixed/unknown conditions never imply that every field is open.
- Editors and Administrators maintain the list in **Website content → Ballparks → Diamond Report fields**. Start with Centennial Park Diamond 5, Bill Brecht North and South, and HCI Rally Cap fields. Add other City-listed diamonds after confirming their names; save and publish the roster. Correct a name by editing the existing record; for an entirely different field, remove the old record and add a new one. Newly added fields are unposted until updated. Directions remain in the separate Ballparks list.
- Test in development with explicitly fictional updates: set all listed diamonds open, change one closed and another caution, check the homepage and Game day panel, clear all, and confirm Coach access is read-only. No new database migration is required; existing association-wide reports remain valid until expiration and are converted to individual entries on the first scoped update.

- **Save draft** allows an incomplete new announcement or spotlight to be resumed from Drafts. Only its author can see or discard it. A saved revision of a returned post stays in Needs edits, with the previous review feedback available, until the author explicitly submits it again. Editing a live or scheduled post is an editorial action; the existing public version stays unchanged until the editor confirms the update from the preview.
- **Return for edits** requires reviewer feedback, visible to the author and editors in the dashboard only. The public noticeboard and cards never receive drafts or comments. Spotlight permission must still be explicitly confirmed before submission/publishing.
- **Schedule publication** is available to editors on new posts, approved submissions and posts that are still scheduled. Enter a Saskatchewan local date and time or leave it blank to publish now. An approved scheduled item becomes visible on homepage requests at/after that time; the last day to display ends at midnight SK time. No separate cron worker runs; visitors with a page already open may need to refresh. A live item cannot be postponed by editing its publication date.
- **Notifications** appear in the dashboard when the editor has review requests or a contributor has returned posts. The dashboard checks for changes approximately once a minute while visible, or when refreshed; polling pauses during editing. No email or SMS delivery service is configured.
- **Website preview** shows the noticeboard layout and both sides of a baseball card. **Publishing history** records new saves, submissions, review decisions, scheduling, edits and archiving with role and time. Existing older posts have no historical events prior to this feature; history starts with the next change. This is a per-post history, not yet a complete administrative audit log or backup system.
- Use the role menu in the header to sign out of Cloudflare Access. Use separate browser sessions when testing multiple accounts; never share PINs.

Acceptance checklist (development only): save a partly written draft, reload and reopen it as the author, confirm another account cannot see it, finish and submit; return it with an actionable comment, save a revision, resubmit and approve it for a future time. Confirm it is hidden until that time and visible after a homepage refresh, then archive it. Try a spotlight without publication permission, and test that history and feedback are absent from the homepage. Verify the editor review notification, author feedback notification, mobile previews, and sign-out.


## Website content and photo administration (Phase 3)

Sign in as Editor, then choose **Website content** or **Photo library** in the workspace navigation. Coach and Grounds accounts continue to see only their existing publishing desk tools. The offline standalone demo remains a publishing-desk demonstration; use the local Worker or private development site for website editing.

- Use Website content to update homepage copy, visibility, photo stories/baseball cards, trophy room, season guide and divisions, TeamLinkt links, ballparks, family guide, sponsor logos and contact information. Photo stories can be featured in the hero or interactive cards. Existing coach spotlight submissions continue through the usual approval workflow with their crest design.
- Save a draft, open **Preview saved draft**, review the full site in a separate tab and confirm publication when ready. Changes are private until published. Unsaved edits are not in the preview. A previous published version is retained for recovery; restoring it changes the public site immediately. Editors sharing the same draft should coordinate: a stale save is rejected rather than silently overwriting someone else's changes.
- Upload a JPG, PNG or WebP in Photo library. The browser makes a smaller WebP (at most 1600 pixels on either side and 300 KB), removes original image metadata and keeps the source file on your device. Enter a descriptive name, accessible alt text and confirm HMBA's permission to publish, particularly for youth. Reuse a photo in multiple website stories or sponsor entries. Editing library metadata does not silently alter a published story's custom alt text; edit that story to change its displayed description.
- Store no private registration information, personal documents or images without publication permission. Uploaded photos stay editor-only until referenced by published site content. Bundled starter images can be selected but cannot be deleted here.
- In Photo stories or Sponsors & contact, open an entry and choose/change its photo. The visual picker displays 12 results at a time; search by name, description or tags and filter by category, division, season or photo source. Select a thumbnail and choose **Use photo**, then save the website draft as usual. Cancel closes the picker without applying the selection. The Upload photo tab stores an approved image in the private library immediately; it does not attach it to the draft or publish it until you confirm the selection and complete the existing publishing workflow.
- Category, division and season tags are optional. Choose **Edit details & tags** in Photo library to organize existing uploads; use the Untagged filter to find photos that have no tags yet. Built-in assets have predefined tags. The additive `0003_media_tags.sql` migration preserves all existing uploads, and tags never appear automatically in public content.
- To delete an uploaded photo, remove all its references, save and publish the replacement, discard a draft if needed, then clear the previous version if it references the photo. Delete the photo from the library. Clearing the previous version removes that rollback option, so use it deliberately, especially for withdrawn consent. Copies visitors already downloaded cannot be recalled.
- The library caps uploads at 500 images and 300 KB per image (about 150 MB total photo payload) within the existing D1 database. Monitor total database usage and back up content before launch. No new paid storage service is required for this implementation.
- Annual guide changes update the displayed guide year and division information, not the board's season partition, registration records or payment system. Verify official Baseball Sask age guidance and links; registration and payment remain TeamLinkt responsibilities.

- Rally Cap is listed as Junior Rally Cap and Senior Rally Cap. Content saved with the earlier single Rally Cap entry is split automatically and keeps its birth years for both groups. While both have the same range, the division finder answers "Junior or Senior Rally Cap" and sends the family to HMBA. Set separate ranges in **Season & divisions** once HMBA confirms the split.
- **Alumni** lists former HMBA players who went on to college baseball, Team Sask or national championships. The section starts empty and off. Editors and Administrators can save names while they are being confirmed: entries are left out of the public site data until **Homepage → Show on website → Alumni** is on, and that needs a recorded agreement for every player listed.

Development acceptance checklist: upload one approved sample photo, add a photo story, edit a heading and link; save and refresh; confirm the public homepage is unchanged; preview the saved draft; publish and verify both the photo and text on desktop and mobile. Restore the previous version; verify the public content changes; check that referenced photos cannot be deleted, then remove references and delete the sample. Test Coach/Grounds permissions and two editors saving stale revisions. Finally remove all fictional content. Confirm the migration ran without reseeding existing volunteer accounts or notices.

Photo picker acceptance: with at least 13 synthetic local images, check pagination, search by name/description/tag, combined filters and Clear filters. Verify selecting a different photo copies its alt text, while cancelling the picker leaves an unsaved story unchanged. Upload with tags from inside the picker; confirm the new image is selected and the rest of the draft is preserved. Edit tags in the library, refresh and verify persistence. On a phone-size viewport (including 390 px), check two-column thumbnails, scrolling inside the dialog, visible selection actions, keyboard Escape/close, and no horizontal overflow. Use only fictional or approved test images.

## Contact form

Every "contact" link on the website opens the form at the bottom of the homepage. Messages are saved in the private `contact_messages` table and appear under **Messages** in the dashboard for Administrators only. Whoever answers a message chooses **Mark as done**, and deletes messages that are no longer needed because they hold personal contact details.

Email alerts are optional and use [Resend](https://resend.com). Without a verified domain, Resend delivers only to the address that owns the Resend account, so that address must match `CONTACT_TO`.

1. Create a free Resend account with the address that should receive the messages, then create an API key with sending access.
2. In Cloudflare, open **Workers & Pages > hmba-clubhouse-dev > Settings > Variables and Secrets**. Add two secrets, then deploy: `RESEND_API_KEY` (the key) and `CONTACT_TO` (the receiving address).
3. Send a test message. **Messages** shows where alerts go and marks any alert that did not go out.

To change the recipient, repeat these steps with the new address and replace both secrets. After verifying an HMBA domain in Resend, set `CONTACT_FROM` (for example `HMBA website <contact@example.org>`) and `CONTACT_TO` can be any address. Never commit these values: this repository is public.

The form accepts five messages a minute from one address and 100 a day in total, and ignores bots that fill in a hidden field.

## HMBA decisions and accounts

- [ ] Identify the person responsible for domain renewal and the person with access to DNS. Record where email and the current TeamLinkt website are hosted. Leave the existing DNS records in place.
- [ ] Confirm a long-term HMBA contact address. Designate two individuals with separate administrator logins and MFA. Keep recovery details under board control.
- [ ] Use an association-owned [Cloudflare account](https://dash.cloudflare.com/) and preferably a [GitHub organization](https://github.com/organizations/new) with a private repository. Check for existing accounts first. Keep credentials and recovery codes out of chat and source control.
- [ ] Choose an editor, a backup editor, a coach and a grounds lead for testing. Confirm the complete City diamond list and who receives field availability emails. Decide who confirms and records permission for youth spotlights.
- [ ] Ask TeamLinkt for direct addresses for schedules, scores and locations that remain valid if the main domain moves. Retain the existing registration directory. No registration API or payment setup is needed.

## Technical setup before inviting volunteers

- [ ] Choose a staging hostname on an active Cloudflare zone. If HMBA DNS is elsewhere, plan and verify a complete DNS migration separately. Preserve email, existing TeamLinkt service and DNSSEC arrangements. Start with local testing until this is resolved.
- [ ] Keep the existing private development D1 database separate from production. Create a production D1 database before launch, use separate environment bindings, apply migrations, load reviewed content and photos and test a backup restore. R2 is not required for the Phase 3 photo library.
- [ ] Replace preview roles with verified Cloudflare Access identities. Protect both /admin and /api and their descendants. Require approved email addresses and verify issuer, audience, signature and expiry in the Worker. Map each approved identity to permissions on the server. Reject missing, revoked or unassigned identities. Remove the local role selector and test with separate accounts. Never enable LOCAL_ADMIN in staging or production.
- [ ] Add per-user audit history, ownership checks and account removal. Test permissions, rejection, expiry, consent withdrawal and rollback before launch. Review website content for the new season. The local seed is still the 2026 guide.
- [ ] When the public site opens, keep `/api/contact` reachable without sign-in and `/api/messages` limited to Administrators. Give production its own `CONTACT_LIMIT`, `RESEND_API_KEY` and `CONTACT_TO`, and switch `CONTACT_TO` from the test address to the association's address.
- [ ] Stage a complete registration handoff, verify old URLs and email, obtain board sign-off and retain a rollback plan before making changes to the public domain.

## References

[Cloudflare Access application setup](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Email PINs](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) · [Token validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) · [D1](https://developers.cloudflare.com/d1/get-started/) · [R2](https://developers.cloudflare.com/r2/get-started/)
