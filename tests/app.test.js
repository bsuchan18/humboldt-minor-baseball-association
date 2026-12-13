'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const fallbackConfig = require('../js/site-config.js');
const {
  findDivision,
  safeHttps,
  safeWidget,
  safeAssetPath,
  currentFieldStatus,
  rolloverSeason,
  slugifyFilename,
  validateSiteData
} = require('../js/app.js');

const siteData = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'content', 'site-data.json'), 'utf8')
);

test('content/site-data.json passes validateSiteData and matches fallback schema', () => {
  const res = validateSiteData(siteData);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.equal(siteData.season, fallbackConfig.season);
  assert.equal(siteData.divisions.length, 5);
});

test('findDivision maps 2026 HMBA and ECBA divisions accurately', () => {
  assert.equal(findDivision(siteData, 2020).id, 'rally');
  assert.equal(findDivision(siteData, 2020).operator, 'HMBA');
  assert.equal(findDivision(siteData, 2016).id, '11u');
  assert.equal(findDivision(siteData, 2016).operator, 'HMBA');
  assert.equal(findDivision(siteData, 2014).id, '13u');
  assert.equal(findDivision(siteData, 2014).operator, 'HMBA');
  assert.equal(findDivision(siteData, 2012).id, '15u');
  assert.equal(findDivision(siteData, 2012).operator, 'ECBA');
  assert.equal(findDivision(siteData, 2009).id, '18u');
  assert.equal(findDivision(siteData, 2009).operator, 'ECBA');
});

test('rolloverSeason advances siteData cleanly to the 2027 Division Guide', () => {
  const guide2027 = rolloverSeason(siteData, 2027);
  assert.equal(guide2027.season, 2027);
  assert.equal(guide2027.divisionalChartLabel, 'Baseball Sask 2027 divisional chart');
  assert.equal(guide2027.divisionalChartUrl, 'https://www.baseballsask.ca/assets/2027-divisional-chart.pdf');

  // Verify original 2026 data was not mutated
  assert.equal(siteData.season, 2026);

  // Check 2027 birth-year bounds & HMBA/ECBA operators
  assert.equal(findDivision(guide2027, 2019).id, 'rally');
  assert.equal(findDivision(guide2027, 2019).operator, 'HMBA');
  assert.equal(findDivision(guide2027, 2016).id, '11u');
  assert.equal(findDivision(guide2027, 2016).years, '2016–2018');
  assert.equal(findDivision(guide2027, 2014).id, '13u');
  assert.equal(findDivision(guide2027, 2014).years, '2014–2015');
  assert.equal(findDivision(guide2027, 2013).id, '15u');
  assert.equal(findDivision(guide2027, 2013).operator, 'ECBA');
  assert.equal(findDivision(guide2027, 2010).id, '18u');
  assert.equal(findDivision(guide2027, 2010).operator, 'ECBA');
});

test('findDivision returns null for out-of-range or invalid birth years', () => {
  assert.equal(findDivision(siteData, 2005), null);
  assert.equal(findDivision(siteData, 2030), null);
  assert.equal(findDivision(siteData, 1899), null);
  assert.equal(findDivision(siteData, 2014.5), null);
});

test('slugifyFilename sanitizes messy phone camera filenames safely', () => {
  assert.equal(slugifyFilename('IMG 2027 (Final)!!.JPG'), 'img-2027-final.jpg');
  assert.equal(slugifyFilename('../weird/path.png', 'png'), 'path.png');
});

test('safeHttps allows clean HTTPS URLs and blocks unsafe schemes or credentials', () => {
  assert.equal(
    safeHttps('https://richardsonsports.com/product/pts20-pulse-r-flex-hat'),
    'https://richardsonsports.com/product/pts20-pulse-r-flex-hat'
  );
  assert.equal(safeHttps('http://example.com'), '');
  assert.equal(safeHttps('javascript:alert(1)'), '');
  assert.equal(safeHttps('https://user:pass@example.com'), '');
  assert.equal(safeHttps('not a url'), '');
});

test('safeWidget permits only teamlinkt.com HTTPS embed URLs', () => {
  assert.equal(safeWidget('https://app.teamlinkt.com/widgets/123'), 'https://app.teamlinkt.com/widgets/123');
  assert.equal(safeWidget('https://teamlinkt.com/widgets/123'), 'https://teamlinkt.com/widgets/123');
  assert.equal(safeWidget('https://evil-teamlinkt.com/widgets/123'), '');
  assert.equal(safeWidget('http://app.teamlinkt.com/widgets/123'), '');
});

test('safeAssetPath permits relative assets/ image paths and blocks traversal', () => {
  assert.equal(safeAssetPath('assets/photos/dodgers-huddle.jpg'), 'assets/photos/dodgers-huddle.jpg');
  assert.equal(safeAssetPath('assets/../secret.png'), '');
  assert.equal(safeAssetPath('https://example.com/photo.jpg'), '');
  assert.equal(safeAssetPath('assets/script.js'), '');
});

test('currentFieldStatus expires stale timestamps (>24h) and keeps fresh status', () => {
  const now = new Date('2026-05-15T18:00:00Z');
  const fresh = currentFieldStatus({
    state: 'OPEN',
    message: 'Diamonds are playable.',
    updatedAt: '2026-05-15T15:00:00Z'
  }, now);
  assert.equal(fresh.state, 'OPEN');

  const stale = currentFieldStatus({
    state: 'OPEN',
    message: 'Old status.',
    updatedAt: '2026-05-14T10:00:00Z'
  }, now);
  assert.equal(stale.state, 'UNPOSTED');

  const missingTz = currentFieldStatus({
    state: 'OPEN',
    message: 'No timezone.',
    updatedAt: '2026-05-15T15:00:00'
  }, now);
  assert.equal(missingTz.state, 'UNPOSTED');
});
