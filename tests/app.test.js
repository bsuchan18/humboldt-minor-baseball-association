'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../js/site-config.js');
const {
  findDivision,
  safeHttps,
  safeWidget,
  safeAssetPath,
  currentFieldStatus
} = require('../js/app.js');

test('findDivision maps HMBA divisions (Rally Cap, 11U, 13U) accurately', () => {
  const rally = findDivision(config, 2020);
  assert.equal(rally.id, 'rally');
  assert.equal(rally.operator, 'HMBA');

  const u11 = findDivision(config, 2016);
  assert.equal(u11.id, '11u');
  assert.equal(u11.operator, 'HMBA');

  const u13 = findDivision(config, 2014);
  assert.equal(u13.id, '13u');
  assert.equal(u13.operator, 'HMBA');
});

test('findDivision maps 15U and 18U to East Central Baseball Association (ECBA)', () => {
  const u15 = findDivision(config, 2012);
  assert.equal(u15.id, '15u');
  assert.equal(u15.operator, 'ECBA');

  const u18 = findDivision(config, 2009);
  assert.equal(u18.id, '18u');
  assert.equal(u18.operator, 'ECBA');
});

test('findDivision returns null for out-of-range or invalid birth years', () => {
  assert.equal(findDivision(config, 2005), null);
  assert.equal(findDivision(config, 2030), null);
  assert.equal(findDivision(config, 1899), null);
  assert.equal(findDivision(config, 2014.5), null);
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
