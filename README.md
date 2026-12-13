# Humboldt Minor Baseball Association — Website

Official **Dodger Nation** static website for the Humboldt Minor Baseball Association (HMBA) in Humboldt, Saskatchewan.

## Division Coverage

- **Operated by HMBA**: Rally Cap, 11U Dodgers, and 13U Dodgers
- **Operated by East Central Baseball Association (ECBA)**: 15U and 18U regional teams

## File Structure

- `index.html` — Main responsive website (Hero, Live Diamond Report, Facebook Photo Stories, Birth-Year Division Finder & Ledger, TeamLinkt Operations Desk, Ballparks Directory, Parent FAQ & Richardson PTS20 Headwear Standard)
- `css/styles.css` & `css/brand.css` — Deep Navy (`#20366D`), Dodger Red (`#E82036`), Prairie Sky (`#C6D9EE`), and Warm Cream (`#F6F3EB`) design system
- `js/site-config.js` — Central public config for season year, diamond status, bulletins, divisions, Facebook photo stories, Richardson PTS20 headwear specs, ballparks, and TeamLinkt widget URLs
- `js/app.js` — Interactive UI rendering & pure validation helpers
- `assets/` — Official HMBA crest (`HMBA_Logo_white.png`), Dodger Nation bumper (`dodger_nation_bumper.png`), and `assets/photos/` for Facebook community photos
- `tests/app.test.js` — Node.js unit tests (`node --test`)
- `.github/workflows/pages.yml` — Static deployment workflow for GitHub Pages

## Adding More Photos From Facebook

1. Save the approved image inside `assets/photos/` (for example, `assets/photos/opening-day.jpg`).
2. Open `js/site-config.js` and add a new entry inside the `stories` array with `eyebrow`, `title`, `summary`, `image`, `alt`, `creditLabel`, and `creditUrl` (pointing to the Facebook post).

## Team Headwear Standard

Team hats typically use the **Richardson PTS20 Pulse R-Flex** (`https://richardsonsports.com/product/pts20-pulse-r-flex-hat`), configured under `headwear` in `js/site-config.js`.

## Connecting Live TeamLinkt Widgets

1. Log into your **TeamLinkt** dashboard → **Website > Builder > Widgets**.
2. Copy the `src` HTTPS URL from the iFrame embed code for **Schedule**, **Standings**, and **Registration**.
3. Paste those URLs into `teamlinktWidgets` in `js/site-config.js`.

## Verification

Run the test suite with Node.js:

```bash
node --test tests/app.test.js
```
