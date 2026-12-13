'use strict';

(function () {
  const H = window.HMBA_HELPERS;
  const STORAGE_KEY = 'hmba_admin_github_v1';
  const DATA_PATH = 'content/site-data.json';

  const VISIBILITY_LABELS = [
    ['diamondReport', 'Diamond Report Bar', 'Live OPEN / CAUTION / CLOSED field status strip'],
    ['registrationCta', 'Registration Buttons', 'Header & hero TeamLinkt registration links'],
    ['noticeboard', 'The Noticeboard', 'Off-the-field bulletin cards beside the welcome intro'],
    ['stories', 'Facebook Photo Stories', 'Meet Dodger Nation photo feature cards'],
    ['divisions', 'Find Your Division', 'Birth-year finder & HMBA / ECBA division ledger'],
    ['operationsDesk', 'The Operations Desk', 'TeamLinkt Schedule, Standings, Registration & App tabs'],
    ['ballparks', 'Our Home Turf', 'Centennial, Bill Brecht & HCI ballpark cards'],
    ['headwearCard', 'Team Cap Standard Card', 'Richardson PTS20 Pulse R-Flex info card'],
    ['sponsors', 'Community Support & Sponsors', 'Sponsor call-to-action & local partner logos']
  ];

  let state = JSON.parse(JSON.stringify(window.HMBA_CONFIG));
  let activeTab = 'diamond';
  let fileSha = '';
  let connectedUser = '';
  let dirty = false;
  // Staged uploads keyed by target repo path: { path, base64, previewUrl, byteSize }
  const stagedFiles = new Map();

  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function showAlert(msg, kind = 'ok', html = false) {
    const box = $('alert-box');
    box.className = `toast ${kind}`;
    if (html) box.innerHTML = msg;
    else box.textContent = msg;
    box.hidden = false;
  }

  function clearAlert() {
    $('alert-box').hidden = true;
  }

  function markDirty(flag = true) {
    dirty = flag;
    const stagedCount = stagedFiles.size;
    const parts = [];
    if (dirty) parts.push('Unsaved changes');
    else parts.push(connectedUser ? `Synced as @${connectedUser}` : 'Local draft loaded');
    if (stagedCount) parts.push(`${stagedCount} staged image${stagedCount > 1 ? 's' : ''}`);
    $('dirty-indicator').textContent = parts.join(' · ');
  }

  function getRegTimestampIso() {
    // Saskatchewan stays on CST (-06:00) year-round.
    const now = new Date();
    const sk = new Date(now.getTime() - 6 * 60 * 60 * 1000);
    return sk.toISOString().slice(0, 19) + '-06:00';
  }

  function loadSavedConnection() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.owner) $('gh-owner').value = saved.owner;
      if (saved.repo) $('gh-repo').value = saved.repo;
      if (saved.branch) $('gh-branch').value = saved.branch;
      if (saved.token) $('gh-token').value = saved.token;
    } catch {
      // Ignore storage errors
    }
  }

  function saveConnection() {
    if (!$('remember-token').checked) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        owner: $('gh-owner').value.trim(),
        repo: $('gh-repo').value.trim(),
        branch: $('gh-branch').value.trim(),
        token: $('gh-token').value.trim()
      }));
    } catch {
      // Ignore storage errors
    }
  }

  function ghParams() {
    return {
      owner: $('gh-owner').value.trim(),
      repo: $('gh-repo').value.trim(),
      branch: $('gh-branch').value.trim() || 'main',
      token: $('gh-token').value.trim()
    };
  }

  async function ghRequest(path, options = {}) {
    const { token } = ghParams();
    const res = await fetch(`https://api.github.com${path}`, {
      ...options,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.body ? { 'Content-Type': 'application/json' } : {})
      }
    });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) {
      const msg = (json && json.message) ? json.message : `GitHub HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json;
  }

  function decodeBase64Utf8(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeBase64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function connectAndLoad() {
    clearAlert();
    const { owner, repo, branch, token } = ghParams();
    if (!owner || !repo || !token) {
      showAlert('Enter GitHub Owner, Repository, and your Fine-Grained Token first.', 'err');
      return;
    }
    const badge = $('conn-badge');
    badge.className = 'status-pill warn';
    badge.textContent = 'Connecting...';
    try {
      const user = await ghRequest('/user');
      connectedUser = user.login;
      const content = await ghRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${DATA_PATH}?ref=${encodeURIComponent(branch)}`);
      fileSha = content.sha;
      const parsed = JSON.parse(decodeBase64Utf8(content.content));
      state = normalizeState(parsed);
      stagedFiles.clear();
      saveConnection();
      badge.className = 'status-pill ok';
      badge.textContent = `Connected as @${connectedUser}`;
      markDirty(false);
      renderActiveTab();
      showAlert(`Loaded live ${DATA_PATH} from ${owner}/${repo} (${branch}).`, 'ok');
    } catch (err) {
      connectedUser = '';
      badge.className = 'status-pill err';
      badge.textContent = 'Connection failed';
      showAlert(`Could not connect: ${err.message}`, 'err');
    }
  }

  async function loadLocalDraft() {
    clearAlert();
    try {
      const res = await fetch('../content/site-data.json', { cache: 'no-store' });
      if (res.ok) state = normalizeState(await res.json());
      else state = normalizeState(window.HMBA_CONFIG);
    } catch {
      state = normalizeState(window.HMBA_CONFIG);
    }
    stagedFiles.clear();
    markDirty(false);
    renderActiveTab();
    showAlert('Loaded local site-data.json draft. Connect a GitHub token to publish directly, or use Download JSON Backup.', 'ok');
  }

  function normalizeState(raw) {
    const base = JSON.parse(JSON.stringify(window.HMBA_CONFIG));
    return {
      ...base,
      ...raw,
      visibility: { ...base.visibility, ...(raw.visibility || {}) },
      links: { ...base.links, ...(raw.links || {}) },
      teamlinktWidgets: { ...base.teamlinktWidgets, ...(raw.teamlinktWidgets || {}) },
      fieldStatus: { ...base.fieldStatus, ...(raw.fieldStatus || {}) },
      headwear: { ...base.headwear, ...(raw.headwear || {}) },
      divisions: Array.isArray(raw.divisions) ? raw.divisions : base.divisions,
      stories: Array.isArray(raw.stories) ? raw.stories : base.stories,
      bulletins: Array.isArray(raw.bulletins) ? raw.bulletins : base.bulletins,
      parks: Array.isArray(raw.parks) ? raw.parks : base.parks,
      sponsors: Array.isArray(raw.sponsors) ? raw.sponsors : base.sponsors,
      tonightGames: Array.isArray(raw.tonightGames) ? raw.tonightGames : []
    };
  }

  function compressImageFile(file, maxWidth = 1600, mime = 'image/jpeg', quality = 0.84) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL(mime, quality);
          const base64 = dataUrl.split(',')[1];
          const byteSize = Math.round(base64.length * 0.75);
          resolve({ base64, width: w, height: h, previewUrl: dataUrl, byteSize });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function putRepoFile(repoPath, base64Content, message) {
    const { owner, repo, branch } = ghParams();
    let existingSha = null;
    try {
      const info = await ghRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${repoPath}?ref=${encodeURIComponent(branch)}`);
      existingSha = info.sha;
    } catch {
      existingSha = null;
    }
    const payload = {
      message,
      content: base64Content,
      branch,
      ...(existingSha ? { sha: existingSha } : {})
    };
    return ghRequest(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${repoPath}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async function publishAll() {
    clearAlert();
    const { owner, repo, branch, token } = ghParams();
    if (!token) {
      showAlert('Connect a Fine-Grained GitHub Token first to publish, or click Download JSON Backup.', 'err');
      return;
    }
    const check = H.validateSiteData(state);
    if (!check.ok) {
      showAlert(`Fix validation errors before publishing: ${check.errors.join(' ')}`, 'err');
      return;
    }
    const btn = $('btn-publish');
    btn.disabled = true;
    btn.textContent = 'Publishing...';
    const commitMsg = $('commit-msg').value.trim() || 'Admin: update HMBA site content';
    try {
      for (const [repoPath, item] of stagedFiles.entries()) {
        await putRepoFile(repoPath, item.base64, `Admin: upload ${repoPath}`);
      }
      const pretty = JSON.stringify(state, null, 2) + '\n';
      const result = await putRepoFile(DATA_PATH, encodeBase64Utf8(pretty), commitMsg);
      fileSha = result.content.sha;
      stagedFiles.clear();
      markDirty(false);
      const commitUrl = result.commit && result.commit.html_url ? result.commit.html_url : `https://github.com/${owner}/${repo}/commits/${branch}`;
      const actionsUrl = `https://github.com/${owner}/${repo}/actions`;
      showAlert(
        `Published to <strong>${esc(owner)}/${esc(repo)} (${esc(branch)})</strong>! <a href="${esc(commitUrl)}" target="_blank" rel="noopener noreferrer">View commit ↗</a> · <a href="${esc(actionsUrl)}" target="_blank" rel="noopener noreferrer">Watch GitHub Pages deploy (~45s) ↗</a>`,
        'ok',
        true
      );
    } catch (err) {
      showAlert(`Publish failed: ${err.message}`, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Publish to Live Site ↑';
    }
  }

  function downloadJsonBackup() {
    const blob = new Blob([JSON.stringify(state, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hmba-site-data-${state.season}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function renderDiamondTab(panel) {
    const fs = state.fieldStatus || {};
    const states = [
      ['OPEN', 'All diamonds playable'],
      ['CAUTION', 'Check diamond notes'],
      ['CLOSED', 'Rainout / fields closed'],
      ['UNPOSTED', 'Default / ask coach']
    ];
    panel.innerHTML = `
      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">DIAMOND REPORT</p>
          <h3>ONE-TAP FIELD STATUS</h3>
        </div>
        <button type="button" class="btn-mini" id="btn-stamp-now">Stamp Current SK Time</button>
      </div>
      <div class="diamond-buttons">
        ${states.map(([st, hint]) => `
          <button type="button" class="diamond-btn ${fs.state === st ? 'active' : ''}" data-state="${st}">
            ${st}<small>${hint}</small>
          </button>
        `).join('')}
      </div>
      <div class="two-col" style="margin-bottom:26px">
        <div class="field-group">
          <label for="fs-message">Status Note Shown to Families</label>
          <input id="fs-message" type="text" value="${esc(fs.message)}">
        </div>
        <div class="field-group">
          <label for="fs-updated">Timestamp (ISO with -06:00 · auto-expires in 24h)</label>
          <input id="fs-updated" type="text" value="${esc(fs.updatedAt)}" placeholder="2026-05-14T16:30:00-06:00">
        </div>
      </div>

      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">FEATURE TOGGLES</p>
          <h3>CONTROL WHAT IS AVAILABLE ON THE SITE</h3>
        </div>
      </div>
      <p class="admin-sub">Turn sections off during the off-season or turn them back on ahead of spring registration.</p>
      <div class="toggle-grid">
        ${VISIBILITY_LABELS.map(([key, title, desc]) => `
          <label class="toggle-item">
            <div><strong>${esc(title)}</strong><span>${esc(desc)}</span></div>
            <input type="checkbox" data-vis="${key}" ${state.visibility[key] !== false ? 'checked' : ''}>
          </label>
        `).join('')}
      </div>
    `;

    panel.querySelectorAll('.diamond-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.fieldStatus.state = btn.dataset.state;
        state.fieldStatus.updatedAt = btn.dataset.state === 'UNPOSTED' ? '' : getRegTimestampIso();
        if (btn.dataset.state === 'OPEN' && state.fieldStatus.message === 'Check with your coach before heading out.') {
          state.fieldStatus.message = 'Centennial Park and Bill Brecht diamonds are open.';
        }
        if (btn.dataset.state === 'CLOSED') {
          state.fieldStatus.message = 'Diamonds are closed today due to field conditions.';
        }
        $('commit-msg').value = `Admin: set diamond status to ${btn.dataset.state}`;
        markDirty(true);
        renderDiamondTab(panel);
      });
    });

    $('btn-stamp-now').addEventListener('click', () => {
      state.fieldStatus.updatedAt = getRegTimestampIso();
      markDirty(true);
      renderDiamondTab(panel);
    });
    $('fs-message').addEventListener('input', e => {
      state.fieldStatus.message = e.target.value;
      markDirty(true);
    });
    $('fs-updated').addEventListener('input', e => {
      state.fieldStatus.updatedAt = e.target.value.trim();
      markDirty(true);
    });
    panel.querySelectorAll('[data-vis]').forEach(cb => {
      cb.addEventListener('change', e => {
        state.visibility[e.target.dataset.vis] = e.target.checked;
        markDirty(true);
      });
    });
  }

  function renderDivisionsTab(panel) {
    const nextYr = Number(state.season) + 1;
    panel.innerHTML = `
      <div class="season-banner">
        <div>
          <h3>SEASON ${esc(state.season)} &amp; DIVISION GUIDE</h3>
          <p>HMBA operates Rally Cap, 11U &amp; 13U. East Central Baseball Association (ECBA) operates 15U &amp; 18U. Roll every birth-year band forward cleanly when launching the ${nextYr} guide.</p>
        </div>
        <button type="button" id="btn-rollover" class="button red">Advance to ${nextYr} Guide (+1 Year) ↗</button>
      </div>

      <div class="three-col" style="margin-bottom:20px">
        <div class="field-group">
          <label for="season-yr">Active Season Year</label>
          <input id="season-yr" type="number" min="2020" max="2099" value="${esc(state.season)}">
        </div>
        <div class="field-group">
          <label for="chart-label">Baseball Sask Chart Label</label>
          <input id="chart-label" type="text" value="${esc(state.divisionalChartLabel)}">
        </div>
        <div class="field-group">
          <label for="chart-url">Baseball Sask Chart PDF URL</label>
          <input id="chart-url" type="url" value="${esc(state.divisionalChartUrl)}">
        </div>
      </div>

      <div class="tester-box">
        <div class="field-group" style="margin:0">
          <label for="test-birth-year">Test Birth-Year Finder</label>
          <input id="test-birth-year" type="number" placeholder="e.g. 2015">
        </div>
        <div id="tester-out" class="tester-out">Type a birth year to preview which division &amp; association families will see.</div>
      </div>

      <div class="admin-card-head">
        <h3>DIVISIONS (${state.divisions.length})</h3>
        <button type="button" id="btn-add-div" class="btn-mini">+ Add Division</button>
      </div>
      <div id="div-list">
        ${state.divisions.map((d, idx) => `
          <div class="item-card" data-div-idx="${idx}">
            <div class="item-card-head">
              <strong>${esc(d.name)} · ${esc(d.years)} (${esc(d.operator)})</strong>
              <div class="item-actions">
                <button type="button" class="btn-mini" data-div-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
                <button type="button" class="btn-mini" data-div-move="${idx}:1" ${idx === state.divisions.length - 1 ? 'disabled' : ''}>↓</button>
                <button type="button" class="btn-mini danger" data-div-del="${idx}">Remove</button>
              </div>
            </div>
            <div class="three-col" style="margin-bottom:12px">
              <div class="field-group">
                <label>Division Name</label>
                <input type="text" data-div-f="name" value="${esc(d.name)}">
              </div>
              <div class="field-group">
                <label>Run By (Operator)</label>
                <select data-div-f="operator">
                  <option value="HMBA" ${d.operator === 'HMBA' ? 'selected' : ''}>HMBA (Humboldt Minor Baseball)</option>
                  <option value="ECBA" ${d.operator === 'ECBA' ? 'selected' : ''}>ECBA (East Central Baseball)</option>
                </select>
              </div>
              <div class="field-group">
                <label>Display Years Label</label>
                <input type="text" data-div-f="years" value="${esc(d.years)}">
              </div>
            </div>
            <div class="three-col" style="margin-bottom:12px">
              <div class="field-group">
                <label>Min Birth Year</label>
                <input type="number" data-div-f="minYear" value="${esc(d.minYear)}">
              </div>
              <div class="field-group">
                <label>Max Birth Year (blank = no upper limit)</label>
                <input type="number" data-div-f="maxYear" value="${d.maxYear === null ? '' : esc(d.maxYear)}">
              </div>
              <div class="field-group">
                <label>Short Focus Tagline</label>
                <input type="text" data-div-f="focus" value="${esc(d.focus)}">
              </div>
            </div>
            <div class="field-group">
              <label>Division Description</label>
              <textarea data-div-f="description">${esc(d.description)}</textarea>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    $('btn-rollover').addEventListener('click', () => {
      const target = Number(state.season) + 1;
      state = H.rolloverSeason(state, target);
      $('commit-msg').value = `Admin: roll over division guide to ${target}`;
      markDirty(true);
      renderDivisionsTab(panel);
      showAlert(`Shifted season to ${target} and updated all ${state.divisions.length} division birth-year bands. Verify against the Baseball Sask ${target} chart before publishing.`, 'ok');
    });

    $('season-yr').addEventListener('change', e => {
      state.season = Number(e.target.value) || state.season;
      markDirty(true);
      renderDivisionsTab(panel);
    });
    $('chart-label').addEventListener('input', e => { state.divisionalChartLabel = e.target.value; markDirty(true); });
    $('chart-url').addEventListener('input', e => { state.divisionalChartUrl = e.target.value.trim(); markDirty(true); });

    $('test-birth-year').addEventListener('input', e => {
      const y = Number(e.target.value);
      const out = $('tester-out');
      if (!Number.isInteger(y) || y < 1990) {
        out.textContent = 'Enter a 4-digit birth year.';
        return;
      }
      const match = H.findDivision(state, y);
      if (!match) out.textContent = `No division matched for ${y} in ${state.season}.`;
      else out.innerHTML = `<strong>${esc(match.name)}</strong> (${esc(match.years)}) · Run by <strong>${esc(match.operator === 'ECBA' ? 'East Central Baseball Association' : 'HMBA')}</strong>`;
    });

    $('btn-add-div').addEventListener('click', () => {
      state.divisions.push({
        id: `div-${Date.now()}`,
        name: 'New Division',
        minYear: Number(state.season) - 10,
        maxYear: Number(state.season) - 9,
        years: `${Number(state.season) - 10}–${Number(state.season) - 9}`,
        operator: 'HMBA',
        operatorLabel: 'Humboldt Minor Baseball',
        focus: 'Develop fundamentals.',
        description: ''
      });
      markDirty(true);
      renderDivisionsTab(panel);
    });

    panel.querySelectorAll('[data-div-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [i, dir] = btn.dataset.divMove.split(':').map(Number);
        const j = i + dir;
        if (j < 0 || j >= state.divisions.length) return;
        [state.divisions[i], state.divisions[j]] = [state.divisions[j], state.divisions[i]];
        markDirty(true);
        renderDivisionsTab(panel);
      });
    });

    panel.querySelectorAll('[data-div-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.divisions.splice(Number(btn.dataset.divDel), 1);
        markDirty(true);
        renderDivisionsTab(panel);
      });
    });

    panel.querySelectorAll('[data-div-idx]').forEach(card => {
      const idx = Number(card.dataset.divIdx);
      card.querySelectorAll('[data-div-f]').forEach(inp => {
        inp.addEventListener('input', () => {
          const f = inp.dataset.divF;
          const d = state.divisions[idx];
          if (f === 'minYear') d.minYear = Number(inp.value);
          else if (f === 'maxYear') d.maxYear = inp.value.trim() === '' ? null : Number(inp.value);
          else if (f === 'operator') {
            d.operator = inp.value;
            d.operatorLabel = inp.value === 'ECBA' ? 'East Central Baseball Association' : 'Humboldt Minor Baseball';
          } else d[f] = inp.value;
          markDirty(true);
        });
      });
    });
  }

  function renderStoriesTab(panel) {
    panel.innerHTML = `
      <div class="upload-zone">
        <div>
          <p class="eyebrow" style="margin-bottom:4px">UPLOAD FROM COMPUTER OR PHONE</p>
          <strong style="font:800 26px/1 var(--display);color:var(--navy)">ADD A FACEBOOK PHOTO STORY</strong>
          <p>Photos are automatically resized &amp; compressed in your browser before uploading to <code>assets/photos/</code>.</p>
        </div>
        <label class="button red small" style="cursor:pointer">
          Choose Photo File ↑
          <input type="file" id="story-upload" accept="image/*" hidden>
        </label>
      </div>

      <div class="admin-card-head">
        <h3>COMMUNITY STORIES (${state.stories.length})</h3>
        <button type="button" id="btn-add-story" class="btn-mini">+ Add Blank Story</button>
      </div>

      <div>
        ${state.stories.map((s, idx) => {
          const staged = stagedFiles.get(s.image);
          const thumbSrc = staged ? staged.previewUrl : (s.image ? `../${s.image}` : '');
          return `
            <div class="item-card" data-story-idx="${idx}">
              <div class="item-card-head">
                <strong>#${idx + 1} · ${esc(s.title || 'Untitled Story')}</strong>
                <div class="item-actions">
                  <button type="button" class="btn-mini" data-st-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="btn-mini" data-st-move="${idx}:1" ${idx === state.stories.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="btn-mini danger" data-st-del="${idx}">Remove</button>
                </div>
              </div>
              <div class="story-preview-row">
                <div>
                  ${thumbSrc ? `<img class="story-thumb" src="${esc(thumbSrc)}" alt="">` : '<div class="story-thumb"></div>'}
                  <p style="font:500 10px/1.5 var(--mono);color:var(--muted);margin:6px 0 0">${esc(s.image || 'No image path')}${staged ? ` (staged · ${Math.round(staged.byteSize / 1024)} KB)` : ''}</p>
                </div>
                <div>
                  <div class="two-col" style="margin-bottom:10px">
                    <div class="field-group">
                      <label>Eyebrow Label</label>
                      <input type="text" data-st-f="eyebrow" value="${esc(s.eyebrow)}">
                    </div>
                    <div class="field-group">
                      <label>Headline</label>
                      <input type="text" data-st-f="title" value="${esc(s.title)}">
                    </div>
                  </div>
                  <div class="field-group" style="margin-bottom:10px">
                    <label>Story Summary</label>
                    <textarea data-st-f="summary">${esc(s.summary)}</textarea>
                  </div>
                  <div class="two-col" style="margin-bottom:10px">
                    <div class="field-group">
                      <label>Image Path (under assets/photos/)</label>
                      <input type="text" data-st-f="image" value="${esc(s.image)}">
                    </div>
                    <div class="field-group">
                      <label>Photo Alt Description</label>
                      <input type="text" data-st-f="alt" value="${esc(s.alt)}">
                    </div>
                  </div>
                  <div class="two-col">
                    <div class="field-group">
                      <label>Facebook Credit Label</label>
                      <input type="text" data-st-f="creditLabel" value="${esc(s.creditLabel)}">
                    </div>
                    <div class="field-group">
                      <label>Facebook Post URL</label>
                      <input type="url" data-st-f="creditUrl" value="${esc(s.creditUrl)}" placeholder="https://www.facebook.com/photo.php?fbid=...">
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    $('story-upload').addEventListener('change', async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const compressed = await compressImageFile(file, 1600, 'image/jpeg', 0.84);
        const fname = H.slugifyFilename(`${Date.now().toString(36)}-${file.name}`, 'jpg');
        const repoPath = `assets/photos/${fname}`;
        stagedFiles.set(repoPath, { path: repoPath, ...compressed });
        state.stories.unshift({
          eyebrow: `DODGER NATION / ${state.season}`,
          title: 'New team moment',
          summary: '',
          image: repoPath,
          alt: 'Humboldt Minor Baseball players on the diamond.',
          width: compressed.width,
          height: compressed.height,
          actionLabel: 'Suggest a player story',
          actionUrlKey: 'contact',
          creditLabel: 'Source · Humboldt Minor Baseball Facebook',
          creditUrl: state.links.facebook || 'https://www.facebook.com/HumboldtMinorBaseball'
        });
        $('commit-msg').value = 'Admin: add Facebook photo story';
        markDirty(true);
        renderStoriesTab(panel);
      } catch (err) {
        showAlert(`Image upload error: ${err.message}`, 'err');
      }
    });

    $('btn-add-story').addEventListener('click', () => {
      state.stories.push({
        eyebrow: `DODGER NATION / ${state.season}`,
        title: 'New story headline',
        summary: '',
        image: 'assets/photos/dodgers-huddle.jpg',
        alt: 'Humboldt Dodgers players.',
        width: 1600,
        height: 1200,
        actionLabel: 'Suggest a player story',
        actionUrlKey: 'contact',
        creditLabel: 'Source · Humboldt Minor Baseball Facebook',
        creditUrl: state.links.facebook
      });
      markDirty(true);
      renderStoriesTab(panel);
    });

    panel.querySelectorAll('[data-st-move]').forEach(btn => {
      btn.addEventListener('click', () => {
        const [i, dir] = btn.dataset.stMove.split(':').map(Number);
        const j = i + dir;
        if (j < 0 || j >= state.stories.length) return;
        [state.stories[i], state.stories[j]] = [state.stories[j], state.stories[i]];
        markDirty(true);
        renderStoriesTab(panel);
      });
    });

    panel.querySelectorAll('[data-st-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.stDel);
        const removed = state.stories.splice(idx, 1)[0];
        if (removed && stagedFiles.has(removed.image)) stagedFiles.delete(removed.image);
        markDirty(true);
        renderStoriesTab(panel);
      });
    });

    panel.querySelectorAll('[data-story-idx]').forEach(card => {
      const idx = Number(card.dataset.storyIdx);
      card.querySelectorAll('[data-st-f]').forEach(inp => {
        inp.addEventListener('input', () => {
          state.stories[idx][inp.dataset.stF] = inp.value;
          markDirty(true);
        });
      });
    });
  }

  function renderBulletinsTab(panel) {
    const linkOpts = Object.keys(state.links || {});
    panel.innerHTML = `
      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">OFF THE FIELD</p>
          <h3>NOTICEBOARD BULLETINS (${state.bulletins.length})</h3>
        </div>
        <button type="button" id="btn-add-bul" class="btn-mini">+ Add Bulletin</button>
      </div>
      ${state.bulletins.map((b, idx) => `
        <div class="item-card" data-bul-idx="${idx}">
          <div class="item-card-head">
            <strong>#${idx + 1} · ${esc(b.title || 'Bulletin')}</strong>
            <button type="button" class="btn-mini danger" data-bul-del="${idx}">Remove</button>
          </div>
          <div class="two-col" style="margin-bottom:10px">
            <div class="field-group"><label>Category Tag</label><input type="text" data-bul-f="category" value="${esc(b.category)}"></div>
            <div class="field-group"><label>Title</label><input type="text" data-bul-f="title" value="${esc(b.title)}"></div>
          </div>
          <div class="field-group" style="margin-bottom:10px"><label>Message</label><textarea data-bul-f="text">${esc(b.text)}</textarea></div>
          <div class="two-col">
            <div class="field-group">
              <label>Button Link Destination</label>
              <select data-bul-f="link">
                ${linkOpts.map(k => `<option value="${esc(k)}" ${b.link === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
              </select>
            </div>
            <div class="field-group"><label>Button Text</label><input type="text" data-bul-f="action" value="${esc(b.action)}"></div>
          </div>
        </div>
      `).join('')}
    `;

    $('btn-add-bul').addEventListener('click', () => {
      state.bulletins.push({ category: 'ANNOUNCEMENT', title: 'New notice', text: '', link: 'contact', action: 'Learn more' });
      markDirty(true);
      renderBulletinsTab(panel);
    });
    panel.querySelectorAll('[data-bul-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.bulletins.splice(Number(btn.dataset.bulDel), 1);
        markDirty(true);
        renderBulletinsTab(panel);
      });
    });
    panel.querySelectorAll('[data-bul-idx]').forEach(card => {
      const idx = Number(card.dataset.bulIdx);
      card.querySelectorAll('[data-bul-f]').forEach(inp => {
        inp.addEventListener('input', () => {
          state.bulletins[idx][inp.dataset.bulF] = inp.value;
          markDirty(true);
        });
      });
    });
  }

  function renderSponsorsTab(panel) {
    panel.innerHTML = `
      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">LOCAL SUPPORTERS</p>
          <h3>SPONSORS (${state.sponsors.length})</h3>
        </div>
        <button type="button" id="btn-add-sp" class="btn-mini">+ Add Sponsor</button>
      </div>
      ${state.sponsors.length === 0 ? '<p class="admin-sub">No sponsors listed yet. Click "+ Add Sponsor" to feature local businesses in the Community Support section.</p>' : ''}
      ${state.sponsors.map((sp, idx) => {
        const staged = stagedFiles.get(sp.logo);
        return `
          <div class="item-card" data-sp-idx="${idx}">
            <div class="item-card-head">
              <strong>${esc(sp.name || 'Sponsor')}</strong>
              <button type="button" class="btn-mini danger" data-sp-del="${idx}">Remove</button>
            </div>
            <div class="three-col">
              <div class="field-group"><label>Business Name</label><input type="text" data-sp-f="name" value="${esc(sp.name)}"></div>
              <div class="field-group"><label>Website URL (https://)</label><input type="url" data-sp-f="url" value="${esc(sp.url)}"></div>
              <div class="field-group">
                <label>Upload Logo (optional)</label>
                <input type="file" accept="image/*" data-sp-file="${idx}">
                <small style="font:500 10px var(--mono);color:var(--muted)">${esc(sp.logo || 'Text-only badge')}${staged ? ' (staged)' : ''}</small>
              </div>
            </div>
          </div>
        `;
      }).join('')}

      <div class="admin-card-head" style="margin-top:28px">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">DIAMONDS</p>
          <h3>BALLPARKS (${state.parks.length})</h3>
        </div>
        <button type="button" id="btn-add-park" class="btn-mini">+ Add Ballpark</button>
      </div>
      ${state.parks.map((p, idx) => `
        <div class="item-card" data-pk-idx="${idx}">
          <div class="item-card-head">
            <strong>${esc(p.number)} · ${esc(p.name)}</strong>
            <button type="button" class="btn-mini danger" data-pk-del="${idx}">Remove</button>
          </div>
          <div class="three-col" style="margin-bottom:10px">
            <div class="field-group"><label>Number</label><input type="text" data-pk-f="number" value="${esc(p.number)}"></div>
            <div class="field-group"><label>Park Name</label><input type="text" data-pk-f="name" value="${esc(p.name)}"></div>
            <div class="field-group"><label>Diamond Label</label><input type="text" data-pk-f="label" value="${esc(p.label)}"></div>
          </div>
          <div class="two-col">
            <div class="field-group"><label>Google Maps Query</label><input type="text" data-pk-f="location" value="${esc(p.location)}"></div>
            <div class="field-group"><label>Details</label><input type="text" data-pk-f="detail" value="${esc(p.detail)}"></div>
          </div>
        </div>
      `).join('')}
    `;

    $('btn-add-sp').addEventListener('click', () => {
      state.sponsors.push({ name: 'Local Sponsor', url: 'https://', logo: '' });
      markDirty(true);
      renderSponsorsTab(panel);
    });
    panel.querySelectorAll('[data-sp-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.sponsors.splice(Number(btn.dataset.spDel), 1);
        markDirty(true);
        renderSponsorsTab(panel);
      });
    });
    panel.querySelectorAll('[data-sp-idx]').forEach(card => {
      const idx = Number(card.dataset.spIdx);
      card.querySelectorAll('[data-sp-f]').forEach(inp => {
        inp.addEventListener('input', () => {
          state.sponsors[idx][inp.dataset.spF] = inp.value;
          markDirty(true);
        });
      });
    });
    panel.querySelectorAll('[data-sp-file]').forEach(inp => {
      inp.addEventListener('change', async () => {
        const idx = Number(inp.dataset.spFile);
        const file = inp.files && inp.files[0];
        if (!file) return;
        const compressed = await compressImageFile(file, 500, 'image/png', 0.9);
        const repoPath = `assets/sponsors/${H.slugifyFilename(file.name, 'png')}`;
        stagedFiles.set(repoPath, { path: repoPath, ...compressed });
        state.sponsors[idx].logo = repoPath;
        markDirty(true);
        renderSponsorsTab(panel);
      });
    });

    $('btn-add-park').addEventListener('click', () => {
      state.parks.push({ number: `0${state.parks.length + 1}`, name: 'New Diamond', label: 'DIAMOND', location: 'Humboldt, Saskatchewan', detail: '' });
      markDirty(true);
      renderSponsorsTab(panel);
    });
    panel.querySelectorAll('[data-pk-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.parks.splice(Number(btn.dataset.pkDel), 1);
        markDirty(true);
        renderSponsorsTab(panel);
      });
    });
    panel.querySelectorAll('[data-pk-idx]').forEach(card => {
      const idx = Number(card.dataset.pkIdx);
      card.querySelectorAll('[data-pk-f]').forEach(inp => {
        inp.addEventListener('input', () => {
          state.parks[idx][inp.dataset.pkF] = inp.value;
          markDirty(true);
        });
      });
    });
  }

  function renderLinksTab(panel) {
    const linkFields = [
      ['registration', 'TeamLinkt Registration URL'],
      ['schedule', 'TeamLinkt Schedule URL'],
      ['standings', 'TeamLinkt Scores & Standings URL'],
      ['locations', 'TeamLinkt Locations URL'],
      ['contact', 'TeamLinkt Contact Form URL'],
      ['app', 'TeamLinkt App URL'],
      ['facebook', 'HMBA Facebook Page URL'],
      ['hatProduct', 'Richardson PTS20 Cap URL'],
      ['kidsport', 'KidSport Saskatchewan URL'],
      ['batRules', 'Baseball Sask Bat Rules URL']
    ];
    const hw = state.headwear || {};
    panel.innerHTML = `
      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">TEAMLINKT EMBEDS</p>
          <h3>LIVE IFRAME WIDGET URLS (OPTIONAL)</h3>
        </div>
      </div>
      <p class="admin-sub">Paste only HTTPS embed src URLs from TeamLinkt Dashboard → Website → Builder → Widgets. Leave blank to keep clean direct links.</p>
      <div class="three-col" style="margin-bottom:26px">
        ${['scheduleUrl', 'standingsUrl', 'registrationUrl'].map(k => {
          const val = (state.teamlinktWidgets || {})[k] || '';
          const valid = !val || Boolean(H.safeWidget(val));
          return `
            <div class="field-group">
              <label>${esc(k)} ${valid ? '' : '· INVALID (must be https://*.teamlinkt.com)'}</label>
              <input type="url" data-widget-f="${k}" value="${esc(val)}" placeholder="https://app.teamlinkt.com/widgets/...">
            </div>
          `;
        }).join('')}
      </div>

      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">ASSOCIATION URLS</p>
          <h3>EXTERNAL LINKS</h3>
        </div>
      </div>
      <div class="two-col" style="margin-bottom:26px">
        ${linkFields.map(([k, lbl]) => `
          <div class="field-group">
            <label>${esc(lbl)}</label>
            <input type="url" data-link-f="${k}" value="${esc((state.links || {})[k] || '')}">
          </div>
        `).join('')}
      </div>

      <div class="admin-card-head">
        <div>
          <p class="eyebrow" style="margin-bottom:6px">EQUIPMENT STANDARD</p>
          <h3>TEAM CAP CARD (${esc(hw.model || '')})</h3>
        </div>
      </div>
      <div class="two-col" style="margin-bottom:12px">
        <div class="field-group"><label>Cap Model Title</label><input type="text" id="hw-model" value="${esc(hw.model)}"></div>
        <div class="field-group"><label>Product Spec URL</label><input type="url" id="hw-url" value="${esc(hw.url)}"></div>
      </div>
      <div class="field-group"><label>Cap Note</label><textarea id="hw-summary">${esc(hw.summary)}</textarea></div>
    `;

    panel.querySelectorAll('[data-widget-f]').forEach(inp => {
      inp.addEventListener('input', () => {
        state.teamlinktWidgets[inp.dataset.widgetF] = inp.value.trim();
        markDirty(true);
      });
    });
    panel.querySelectorAll('[data-link-f]').forEach(inp => {
      inp.addEventListener('input', () => {
        state.links[inp.dataset.linkF] = inp.value.trim();
        markDirty(true);
      });
    });
    $('hw-model').addEventListener('input', e => { state.headwear.model = e.target.value; markDirty(true); });
    $('hw-url').addEventListener('input', e => { state.headwear.url = e.target.value.trim(); markDirty(true); });
    $('hw-summary').addEventListener('input', e => { state.headwear.summary = e.target.value; markDirty(true); });
  }

  function renderActiveTab() {
    document.querySelectorAll('[data-admin-tab]').forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.adminTab === activeTab));
    });
    const panel = $('admin-panel');
    if (activeTab === 'diamond') renderDiamondTab(panel);
    else if (activeTab === 'divisions') renderDivisionsTab(panel);
    else if (activeTab === 'stories') renderStoriesTab(panel);
    else if (activeTab === 'bulletins') renderBulletinsTab(panel);
    else if (activeTab === 'sponsors') renderSponsorsTab(panel);
    else renderLinksTab(panel);
  }

  document.querySelectorAll('[data-admin-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.adminTab;
      renderActiveTab();
    });
  });

  $('btn-connect').addEventListener('click', connectAndLoad);
  $('btn-load-local').addEventListener('click', loadLocalDraft);
  $('btn-clear-token').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    $('gh-token').value = '';
    connectedUser = '';
    $('conn-badge').className = 'status-pill warn';
    $('conn-badge').textContent = 'Token cleared';
    markDirty(dirty);
    showAlert('Saved GitHub token cleared from this browser.', 'ok');
  });
  $('btn-publish').addEventListener('click', publishAll);
  $('btn-download-json').addEventListener('click', downloadJsonBackup);

  loadSavedConnection();
  loadLocalDraft();
})();
