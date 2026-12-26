import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import siteData from '../seed/site-data.json' with {type:'json'}
import helpers from '../public/js/app.js'
const {
  findDivision,
  safeHttps,
  safeWidget,
  safeAssetPath,
  currentFieldStatus,
  rolloverSeason,
  slugifyFilename,
  validateSiteData
 } = helpers
test('homepage section labels and quick links omit decorative ordering numbers', () => {
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/class="section-no"/);
  const quickLinks=html.match(/<div class="quick-links">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(quickLinks);
  assert.doesNotMatch(quickLinks,/<span>0[1-3]<\/span>/);
  for(const anchor of ['divisions','teamlinkt','resources'])assert.ok(quickLinks.includes(`href="#${anchor}"`));
  assert.ok(html.includes('id="season-label"')); // Keep useful season information.
});

test('public season seed is valid', () => {
  const res = validateSiteData(siteData);
  assert.equal(res.ok, true, res.errors.join('; '));
  assert.equal(siteData.season, 2026);
  assert.equal(siteData.divisions.length, 6);
});

test('findDivision maps 2026 HMBA and ECBA divisions accurately', () => {
  assert.equal(findDivision(siteData, 2020).id, 'rally-junior');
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

test('finder knows when Junior and Senior Rally Cap still share a birth-year range', () => {
  const [junior, senior, elevenU] = siteData.divisions;
  assert.deepEqual([junior.name, senior.name], ['Junior Rally Cap', 'Senior Rally Cap']);
  assert.equal(helpers.sharedRallyCap(siteData, junior), true);
  assert.equal(helpers.sharedRallyCap(siteData, elevenU), false);
  const split = structuredClone(siteData);
  split.divisions[0].minYear = 2020;
  split.divisions[1].maxYear = 2019;
  assert.equal(findDivision(split, 2021).id, 'rally-junior');
  assert.equal(findDivision(split, 2018).id, 'rally-senior');
  assert.equal(helpers.sharedRallyCap(split, split.divisions[0]), false);
});

test('rolloverSeason advances siteData cleanly to the 2027 Division Guide', () => {
  const guide2027 = rolloverSeason(siteData, 2027);
  assert.equal(guide2027.season, 2027);
  assert.equal(guide2027.divisionalChartLabel, 'Baseball Sask 2027 divisional chart');
  assert.equal(guide2027.divisionalChartUrl, 'https://www.baseballsask.ca/assets/2027-divisional-chart.pdf');

  // Verify original 2026 data was not mutated
  assert.equal(siteData.season, 2026);

  // Check 2027 birth-year bounds & HMBA/ECBA operators
  assert.equal(findDivision(guide2027, 2019).id, 'rally-junior');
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

test('individual status display expires independently and never describes mixed availability as all open',()=>{
  const now=new Date('2026-05-15T18:00:00Z');
  const rows=helpers.currentDiamondStatuses([
    {name:'Sample A',park:'Park',state:'OPEN',message:'Dry',updatedAt:'2026-05-15T17:00:00Z'},
    {name:'Sample B',park:'Park',state:'CLOSED',message:'Rain',updatedAt:'2026-05-15T15:00:00Z'},
    {name:'Sample C',park:'Park',state:'OPEN',message:'Old report',updatedAt:'2026-05-14T18:00:00Z'},
  ],now);
  assert.deepEqual(rows.map(r=>r.state),['OPEN','CLOSED','UNPOSTED']);
  assert.equal(helpers.diamondOverview(rows).label,'Mixed conditions');
  assert.equal(helpers.diamondOverview(rows).message,'1 open · 1 closed · 1 not posted');
  assert.equal(helpers.diamondOverview([rows[0]]).label,'All listed diamonds open');
});
