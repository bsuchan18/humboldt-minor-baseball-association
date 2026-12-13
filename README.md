# Humboldt Minor Baseball Association — Website & Admin Portal

Official **Dodger Nation** static website and GitHub-backed Admin Portal for the Humboldt Minor Baseball Association (HMBA) in Humboldt, Saskatchewan.

## Division Coverage

- **Operated by HMBA**: Rally Cap, 11U Dodgers, and 13U Dodgers
- **Operated by East Central Baseball Association (ECBA)**: 15U and 18U regional teams

## File Structure

- `index.html` — Public website reading `content/site-data.json` (with `js/site-config.js` fallback for local `file://` preview)
- `admin/` — GitHub-backed Clubhouse Admin (`admin/index.html`, `admin/admin.css`, `admin/admin.js`)
- `content/site-data.json` — Editable site content, section visibility toggles, diamond status, Facebook photo stories, divisions, ballparks, and links
- `css/styles.css` & `css/brand.css` — Deep Navy (`#20366D`), Dodger Red (`#E82036`), Prairie Sky (`#C6D9EE`), and Warm Cream (`#F6F3EB`) design system
- `js/app.js` — Interactive UI rendering, season rollover helpers, and validation utilities
- `assets/` — Official HMBA crest (`HMBA_Logo_white.png`), Dodger Nation bumper (`dodger_nation_bumper.png`), and `assets/photos/` for Facebook community photos
- `tests/app.test.js` — Node.js unit tests (`node --test`)
- `.github/workflows/pages.yml` — Static deployment workflow for GitHub Pages

## Using the Admin Portal (`/admin`)

1. Open `/admin/` on the live site (or locally over HTTP).
2. Create a **Fine-Grained Personal Access Token** in GitHub (`Settings → Developer settings → Fine-grained tokens`) scoped **only** to `humboldt-minor-baseball-association` with **Contents: Read and write**.
3. Paste the token in Step 1 of `/admin/` and click **Connect & Load Live Data**.
4. From `/admin/`, you can:
   - **Flip Diamond Status** (`OPEN`, `CAUTION`, `CLOSED`, `UNPOSTED`) with automatic Saskatchewan timestamps (expires after 24 hours).
   - **Show/Hide Sections** via visibility toggles (Registration CTA, Diamond Report, Noticeboard, Photo Stories, Divisions, Operations Desk, Ballparks, Team Cap Card, Sponsors).
   - **Roll Over to the 2027 Division Guide** in one click (*Season & Divisions → Advance to 2027 Guide*) and test any birth year before publishing.
   - **Upload Facebook Photos** directly from your phone or laptop (automatically resized & compressed in your browser before committing to `assets/photos/`).
   - **Update Bulletins, Sponsors, Ballparks, TeamLinkt Widgets & Richardson PTS20 Cap Info**.
5. Click **Publish to Live Site ↑** — changes commit directly to `main` and redeploy via GitHub Pages in ~45 seconds.

## Team Headwear Standard

Team hats typically use the **Richardson PTS20 Pulse R-Flex** (`https://richardsonsports.com/product/pts20-pulse-r-flex-hat`), editable in `/admin/` under **Links, TeamLinkt & Cap**.

## Verification

Run the test suite with Node.js:

```bash
node --test tests/app.test.js
```
