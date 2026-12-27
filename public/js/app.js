'use strict';

function findDivision(config, birthYear) {
  if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > config.season) return null;
  return config.divisions.find(d => birthYear >= d.minYear && (d.maxYear === null || birthYear <= d.maxYear)) || null;
}

// Junior and Senior Rally Cap share a birth-year range until HMBA sets the split.
function sharedRallyCap(config, division) {
  return division.id.startsWith('rally-') && config.divisions.some(d =>
    d !== division && d.id.startsWith('rally-') && d.minYear === division.minYear && d.maxYear === division.maxYear);
}

function safeHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function safeWidget(value) {
  const valid = safeHttps(value);
  if (!valid) return '';
  const host = new URL(valid).hostname;
  return host === 'teamlinkt.com' || host.endsWith('.teamlinkt.com') ? valid : '';
}

function safeAssetPath(value) {
  if (typeof value !== 'string') return '';
  if (!/^assets\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg|webp|svg)$/i.test(value)) return '';
  return value.includes('..') ? '' : value;
}

function currentFieldStatus(status, now = new Date()) {
  const updated = new Date(status.updatedAt);
  const age = now.getTime() - updated.getTime();
  const timed = /(?:Z|[+-]\d{2}:\d{2})$/.test(status.updatedAt || '');
  if (!['OPEN', 'CAUTION', 'CLOSED'].includes(status.state) || !timed || !Number.isFinite(age) || age < 0 || age >= 24 * 60 * 60 * 1000) {
    return { state: 'UNPOSTED', message: 'Check with your coach before heading out.' };
  }
  return { state: status.state, message: status.message, updatedAt: updated };
}

const diamondLabels = { OPEN:'Open', CAUTION:'Caution', CLOSED:'Closed', UNPOSTED:'Not posted' };
function currentDiamondStatuses(statuses, now = new Date()) {
  return Array.isArray(statuses) ? statuses.map(row => ({name: row.name, park: row.park, ...currentFieldStatus(row, now)})) : [];
}
function diamondOverview(rows) {
  const counts = {OPEN:0, CAUTION:0, CLOSED:0, UNPOSTED:0};
  for (const row of rows) counts[row.state]++;
  const active = Object.keys(counts).filter(key => counts[key]);
  const state = active.length > 1 ? 'MIXED' : active[0] || 'UNPOSTED';
  const label = state === 'MIXED' ? 'Mixed conditions' : state === 'UNPOSTED' ? 'Status not posted' : 'All listed diamonds ' + diamondLabels[state].toLowerCase();
  return { state, label, message: active.map(key => `${counts[key]} ${diamondLabels[key].toLowerCase()}`).join(' · ') };
}

function rolloverSeason(config, nextSeason) {
  const target = Number(nextSeason);
  if (!Number.isInteger(target) || target < 2000 || target > 2100) {
    throw new Error('Target season must be a valid 4-digit year.');
  }
  const prevSeason = Number(config.season);
  const delta = target - prevSeason;
  const copy = JSON.parse(JSON.stringify(config));
  copy.season = target;

  if (typeof copy.divisionalChartLabel === 'string' && copy.divisionalChartLabel.includes(String(prevSeason))) {
    copy.divisionalChartLabel = copy.divisionalChartLabel.replaceAll(String(prevSeason), String(target));
  }
  if (typeof copy.divisionalChartUrl === 'string' && copy.divisionalChartUrl.includes(String(prevSeason))) {
    copy.divisionalChartUrl = copy.divisionalChartUrl.replaceAll(String(prevSeason), String(target));
  }

  copy.divisions = (copy.divisions || []).map(d => {
    const minYear = Number(d.minYear) + delta;
    const maxYear = d.maxYear === null || d.maxYear === '' || d.maxYear === undefined ? null : Number(d.maxYear) + delta;
    const years = maxYear === null ? `${minYear} or later` : minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
    return { ...d, minYear, maxYear, years };
  });

  return copy;
}

function slugifyFilename(name, ext = 'jpg') {
  const leaf = String(name || 'photo').split(/[\\/]/).pop() || 'photo';
  const base = leaf
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'photo';
  const cleanExt = String(ext || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  return `${base}.${cleanExt}`;
}

function validateSiteData(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return { ok: false, errors: ['Site data must be an object.'] };
  if (!Number.isInteger(Number(data.season)) || Number(data.season) < 2000) {
    errors.push('Season must be a valid year.');
  }
  if (!data.links || typeof data.links !== 'object') errors.push('Links object is required.');
  if (!data.visibility || typeof data.visibility !== 'object') errors.push('Visibility toggles object is required.');
  if (!Array.isArray(data.divisions) || !data.divisions.length) {
    errors.push('At least one division is required.');
  } else {
    data.divisions.forEach((d, idx) => {
      if (!d.name) errors.push(`Division #${idx + 1} needs a name.`);
      if (!Number.isInteger(Number(d.minYear))) errors.push(`Division "${d.name || idx + 1}" needs a numeric minYear.`);
      if (!['HMBA', 'ECBA'].includes(d.operator)) errors.push(`Division "${d.name || idx + 1}" operator must be HMBA or ECBA.`);
    });
  }
  if (!Array.isArray(data.stories)) errors.push('Stories must be an array.');
  return { ok: errors.length === 0, errors };
}

const HMBA_HELPERS = {
  findDivision,
  sharedRallyCap,
  safeHttps,
  safeWidget,
  safeAssetPath,
  currentFieldStatus,
  currentDiamondStatuses,
  diamondOverview,
  rolloverSeason,
  slugifyFilename,
  validateSiteData
};

if (typeof window !== 'undefined') {
  window.HMBA_HELPERS = HMBA_HELPERS;
}
export default HMBA_HELPERS;

if (typeof document !== 'undefined' && document.getElementById('division-form')) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const $ = id => document.getElementById(id);
  const external = (url, label, className = '') => {
    // The contact form is on this page, so it opens in the same tab.
    if (url === '#contact') return `<a class="${esc(className)}" href="#contact">${label}</a>`;
    const safe = safeHttps(url);
    if (!safe) return '';
    return `<a class="${esc(className)}" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  };

  async function loadConfig() {
    try {
      const preview = new URLSearchParams(location.search).get('preview') === '1';
      const res = await fetch('content/site-data.json' + (preview ? '?preview=1' : ''), { cache: 'no-store', headers: preview ? {'X-Demo-Role':'Editor'} : {} });
      if (res.ok) return await res.json();
    } catch {
      // The public site requires the local Worker.
    }
    document.querySelector('.tagline').textContent = 'Site data unavailable. Please refresh or contact HMBA.';
    return null;
  }

  function initGameDay(config) {
    const photos = (config.stories || []).filter(s => s.hero !== false && safeAssetPath(s.image));
    if (!photos.length || config.visibility?.stories === false) {
      $('photo-wall').hidden = true;
      document.querySelector('.photo-controls').hidden = true;
    } else {
      let index = 0;
      function showPhoto(step) {
        index = (index + step + photos.length) % photos.length;
        const story = photos[index];
        const img = new Image();
        img.alt = story.alt || '';
        img.src = photoSrc(story.image);
        $('photo-wall').replaceChildren(img);
        $('photo-caption').textContent = String(index + 1).padStart(2, '0') + '  /  ' + story.eyebrow;
      }
      $('photo-next').onclick = () => showPhoto(1);
      $('photo-prev').onclick = () => showPhoto(-1);
      if (photos.length === 1) $('photo-next').hidden = $('photo-prev').hidden = true;
      showPhoto(0);
    }

    const modal = $('game');
    $('game-open').onclick = () => modal.showModal();
    $('game-close').onclick = () => modal.close();
    const choice = $('park-choice');
    const parks = config.parks || [];
    parks.forEach((park, i) => choice.add(new Option(park.name, i)));
    function setPark() {
      const park = parks[choice.value];
      $('park-detail').textContent = park.label + ' · ' + park.detail;
      $('park-route').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(park.location);
    }
    if (parks.length) {
      choice.onchange = setPark;
      setPark();
    } else $('game-parks').hidden = true;

    const items = (config.packingList || []).map(item => item.name);
    $('gear').innerHTML = items.map(name => `<label><input type="checkbox"> ${esc(name)}</label>`).join('');
    const boxes = [...$('gear').querySelectorAll('input')];
    function countGear() {
      const total = boxes.filter(box => box.checked).length;
      const progress = boxes.length ? total / boxes.length : 0;
      const route = modal.querySelector('.base-run');
      route.style.strokeDashoffset = 1 - progress;
      $('runner').style.offsetDistance = progress * 100 + '%';
      modal.querySelectorAll('.bases circle').forEach((base, i) => {
        base.classList.toggle('reached', progress * 4 >= i + 1);
      });
      modal.classList.toggle('home-run', total === boxes.length);
      $('packing-progress').max = boxes.length;
      $('packing-progress').value = total;
      $('packed').textContent = total === boxes.length ? 'All packed!' : total + ' / ' + boxes.length;
      try { sessionStorage.setItem('hmba-bag', boxes.map(box => +box.checked).join('')); } catch {}
    }
    try {
      const saved = sessionStorage.getItem('hmba-bag') || '';
      boxes.forEach((box, i) => box.checked = saved[i] === '1');
    } catch {}
    $('packing').onchange = countGear;
    $('bag-reset').onclick = () => {
      $('packing').reset();
      countGear();
    };
    countGear();
  }

  const isPreview = new URLSearchParams(location.search).get('preview') === '1';
  const photoSrc = value => {
    const path=safeAssetPath(value);
    return path && isPreview && path.startsWith('assets/uploads/') ? path+'?preview=1' : path;
  };
  function initPublicSite(config) {
    if (!config) return;
    if (isPreview && !document.querySelector('.draft-preview-banner')) {
      const banner=document.createElement('div');banner.className='draft-preview-banner';banner.textContent='DRAFT PREVIEW — saved website changes are not live.';
      document.body.prepend(banner);
    }
    const copy=config.copy||{};
    document.querySelectorAll('[data-copy]').forEach(el=>{const value=copy[el.dataset.copy]; if(typeof value==='string')el.textContent=value;});
    if(copy.seoTitle)document.title=copy.seoTitle;
    if(copy.seoDescription)document.querySelector('meta[name="description"]')?.setAttribute('content',copy.seoDescription);
    const phone=$('public-phone');
    if(phone && typeof copy.phone==='string'){phone.hidden=!copy.phone;phone.textContent=copy.phone;phone.href='tel:'+copy.phone.replace(/[^0-9+]/g,'');}
    if(typeof copy.phone==='string'){$('contact-call').hidden=!copy.phone;$('contact-phone').textContent=copy.phone;$('contact-phone').href='tel:'+copy.phone.replace(/[^0-9+]/g,'');}
    const guide=$('parent-guide');
    if(guide&&Array.isArray(config.faqs)){
      guide.querySelectorAll('details').forEach(el=>el.remove());
      guide.insertAdjacentHTML('beforeend',config.faqs.map(f=>`<details><summary>${esc(f.question)}<span>+</span></summary><p>${esc(f.answer)} ${f.link?external(config.links[f.link],esc(f.action)+' ↗'):''}</p></details>`).join(''));
    }


    // Apply section availability toggles
    if (config.visibility && typeof config.visibility === 'object') {
      document.querySelectorAll('[data-section]').forEach(el => {
        const key = el.dataset.section;
        if (Object.prototype.hasOwnProperty.call(config.visibility, key)) {
          el.hidden = config.visibility[key] === false || (key === 'alumni' && !config.alumni?.length);
        }
      });
    }

    document.querySelectorAll('[data-link]').forEach(a => {
      const url = safeHttps(config.links[a.dataset.link]);
      if (url) a.href = url;
      else {
        a.removeAttribute('href');
        a.setAttribute('aria-disabled', 'true');
      }
    });

    $('season-label').textContent = config.season;
    $('ledger-season').textContent = `${config.season} REFERENCE`;
    $('birth-year').max = String(config.season);
    $('copyright-year').textContent = new Date().getFullYear();

    const chartLink = $('ledger-chart-link');
    if (chartLink) {
      const chartHref = safeHttps(config.divisionalChartUrl);
      if (chartHref) chartLink.href = chartHref;
      if (config.divisionalChartLabel) chartLink.textContent = `${config.divisionalChartLabel} ↗`;
    }

    function renderStatus() {
      const rows = currentDiamondStatuses(config.diamondStatuses);
      if (rows.length) {
        const summary = diamondOverview(rows);
        const dot = summary.state === 'MIXED' ? 'caution' : summary.state.toLowerCase();
        const label = summary.label;
        const notes = [...new Set(rows.filter(row => row.state !== 'UNPOSTED').map(row => row.message).filter(Boolean))];
        const note = `${summary.message}. ${notes.length === 1 ? notes[0] : 'Check with your coach before heading out.'}`;
        $('field-status').innerHTML = `<span class="status-dot ${dot}"></span>${esc(label)}`;
        $('field-note').textContent = note;
        $('game-status').textContent = 'Diamond report · ' + label;
        $('game-note').textContent = note;
        const list = rows.map(row => `<div class="diamond-public-row"><div><strong>${esc(row.name)}</strong>${row.park ? `<small>${esc(row.park)}</small>` : ''}</div><span class="diamond-public-badge ${row.state.toLowerCase()}"><span class="status-dot ${row.state.toLowerCase()}"></span>${esc(diamondLabels[row.state])}</span>${row.state !== 'UNPOSTED' ? `<div class="diamond-public-note">${esc(row.message)}<small>Updated ${esc(row.updatedAt.toLocaleString('en-CA',{timeZone:'America/Regina',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))} SK time</small></div>` : ''}</div>`).join('');
        $('diamond-details').hidden = false;
        $('diamond-status-list').innerHTML = list;
        $('game-diamonds').innerHTML = list;
        return;
      }
      $('diamond-details').hidden = true;
      $('game-diamonds').replaceChildren();
      const status = currentFieldStatus(config.fieldStatus || {});
      const label = status.state === 'UNPOSTED' ? 'Status not posted' : status.state;
      $('field-status').innerHTML = `<span class="status-dot ${status.state.toLowerCase()}"></span>${esc(label)}`;
      const updated = status.updatedAt
        ? ` Updated ${status.updatedAt.toLocaleString('en-CA', { timeZone: 'America/Regina', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} SK time.`
        : '';
      $('field-note').textContent = status.message + updated;
      $('game-status').textContent = 'Diamond report · ' + label;
      $('game-note').textContent = status.message + updated;
    }
    initGameDay(config);
    renderStatus();
    let refreshingDiamonds = false;
    async function refreshDiamondStatus() {
      renderStatus();
      if (refreshingDiamonds || document.hidden) return;
      refreshingDiamonds = true;
      try {
        const res = await fetch('content/site-data.json', {cache:'no-store'});
        if (!res.ok) return;
        const latest = await res.json();
        if (Array.isArray(latest.diamondStatuses)) {
          config.diamondStatuses = latest.diamondStatuses;
          config.fieldStatus = latest.fieldStatus;
          renderStatus();
        }
      } catch { /* Existing timestamps still expire when the connection is unavailable. */ }
      finally { refreshingDiamonds = false; }
    }
    setInterval(refreshDiamondStatus, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void refreshDiamondStatus();
    });

    $('bulletins').innerHTML = (config.bulletins || []).map(b =>
      `<article class="bulletin"><p class="eyebrow">${esc(b.category)}</p><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p>${external(config.links[b.link], `${esc(b.action)} ↗`)}</article>`
    ).join('');

    const finals = config.championships || [];
    const banners = $('banners');
    function showFinal(i) {
      const game = finals[i];
      [...banners.children].forEach((el, n) => el.setAttribute('aria-pressed', String(n === i)));
      const row = (team, runs) => `<div class="score-row"><span>${esc(team)}</span><b>${esc(runs)}</b></div>`;
      $('scoreboard').innerHTML = `<div class="board-date">${esc(game.year)} · ${esc(game.division)} <span>FINAL</span></div>
        ${row('Humboldt Dodgers',game.runs)}${row(game.opponent,game.against)}
        <div class="lamps" aria-hidden="true">★ &nbsp; PROVINCIAL CHAMPIONS &nbsp; ★</div>`;
      $('final-story').innerHTML = `<h3>${esc(game.title)}</h3><p>${esc(game.story)}</p>${external(game.source,'View the result ↗','text-link')}`;
    }
    if (finals.length) {
      banners.innerHTML = finals.map(g => `<button class="banner" type="button" aria-controls="scoreboard final-story">
        <svg aria-hidden="true" viewBox="0 0 110 106"><use href="#cup"/></svg>
        <strong>${esc(g.year)}</strong><span>${esc(g.division)}</span></button>`).join('');
      [...banners.children].forEach((el, i) => el.onclick = () => showFinal(i));
      showFinal(0);
      // Replay once when the historical scoreboard first comes into view.
      if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const observer = new IntersectionObserver(entries => {
          if (!entries.some(e => e.isIntersecting)) return;
          observer.disconnect();
          $('scoreboard').classList.add('in-view');
        }, { threshold: 0.5 });
        observer.observe($('scoreboard'));
      }
    } else { $('our-stories').hidden = true; document.querySelectorAll('a[href="#our-stories"]').forEach(a=>a.href='#cards'); }

    const cards = (config.stories || []).filter(s=>s.card!==false).map((s, i) => ({
      label:s.eyebrow, title:s.title, text:s.summary, image:s.image, alt:s.alt,
      link:s.actionUrlKey ? config.links[s.actionUrlKey] : s.actionUrl,
      action:s.actionLabel, credit:s.creditLabel, source:s.creditUrl
    }));
    cards.unshift(...(config.spotlights || []));
    for (const classic of finals.filter(g => g.featureCard)) cards.push({label:'THE ARCHIVE / ' + classic.year, title:classic.division + ' champions',
      text:classic.story, image:'assets/HMBA_Logo_white.png', alt:'Humboldt Minor Baseball crest',
      action:'See the final score',link:classic.source, crest:true});
    $('story-cards').innerHTML = cards.map((card,i) => {
      const img = photoSrc(card.image) || 'assets/HMBA_Logo_white.png';
      return `<article>
        <button type="button" class="trading" aria-pressed="false" aria-label="Flip card ${i+1}: ${esc(card.title)}">
          <span class="face front">
            <span class="series">HUMBOLDT DODGERS <b>№ ${String(i+1).padStart(2,'0')}</b></span>
            <span class="portrait ${card.crest || !card.image || card.image==='assets/HMBA_Logo_white.png' ? 'seal' : ''}">${img ? `<img loading="lazy" src="${esc(img)}" alt="${esc(card.alt || 'HMBA crest')}">` : ''}</span>
            <span class="card-name"><small>${esc(card.label)}</small><strong>${esc(card.title)}</strong></span>
            <span class="flip-label">↻ &nbsp; FLIP CARD</span>
          </span>
          <span class="face back" aria-hidden="true">
            <span class="series">HUMBOLDT · SK <b>★ ★ ★</b></span>
            <strong>${esc(card.title)}</strong><span class="bio">${esc(card.text)}</span>
            <span class="flip-label">↻ &nbsp; SHOW FRONT</span>
          </span>
        </button>
        <div class="card-links">${card.action ? external(card.link,esc(card.action)+' ↗','text-link') : ''}
          ${card.credit ? external(card.source,esc(card.credit),'hmba-credit') : ''}</div>
      </article>`;
    }).join('');
    document.querySelectorAll('.trading').forEach(card => {
      card.onclick = () => {
        const flipped = card.getAttribute('aria-pressed') !== 'true';
        card.setAttribute('aria-pressed',String(flipped));
        card.querySelector('.front').setAttribute('aria-hidden',String(flipped));
        card.querySelector('.back').setAttribute('aria-hidden',String(!flipped));
        if (flipped) card.setAttribute('aria-description',card.querySelector('.bio').textContent);
        else card.removeAttribute('aria-description');
      };
    });

    const alumniPaths = { college: 'College baseball', teamSask: 'Team Sask', nationals: 'National championships' };
    $('alumni-list').innerHTML = (config.alumni || []).map(player => {
      const img = photoSrc(player.image);
      const paths = Object.keys(alumniPaths).filter(key => player[key]);
      return `<li>
        <div class="alumni-photo${img ? '' : ' seal'}"><img loading="lazy" src="${esc(img || 'assets/HMBA_Logo_white.png')}" alt="${esc(img ? player.alt : '')}"></div>
        <div class="alumni-body">
          <p class="alumni-paths">${paths.map(key => `<span>${esc(alumniPaths[key])}</span>`).join('')}</p>
          <h3>${esc(player.name)}</h3>
          ${player.headline ? `<p class="alumni-headline">${esc(player.headline)}</p>` : ''}
          ${player.story ? `<p>${esc(player.story)}</p>` : ''}
          ${player.years ? `<p class="alumni-years">With HMBA ${esc(player.years)}</p>` : ''}
          ${external(player.source, 'Read more ↗', 'text-link')}
        </div>
      </li>`;
    }).join('');

    let selectedDivision = '';
    function divisionActionLink(d) {
      if (d.operator === 'ECBA') {
        return '<a href="#contact" data-topic="regional">Contact HMBA for East Central Baseball info ↗</a>';
      }
      return external(config.links.registration, 'Register on TeamLinkt ↗');
    }

    function selectDivision(id, moveToDetail = false) {
      const d = (config.divisions || []).find(item => item.id === id);
      if (!d) return;
      selectedDivision = id;
      document.querySelectorAll('.division-row').forEach(row => {
        const active = row.dataset.division === selectedDivision;
        row.classList.toggle('active', active);
        row.querySelector('button').setAttribute('aria-pressed', String(active));
      });
      const operatorText = d.operator === 'ECBA'
        ? 'OPERATED BY EAST CENTRAL BASEBALL ASSOCIATION (ECBA)'
        : 'OPERATED BY HUMBOLDT MINOR BASEBALL (HMBA)';
      $('division-detail').innerHTML = `<p class="eyebrow">${esc(config.season)} DIVISION GUIDE</p><h3>${esc(d.name)} · ${esc(d.years)}</h3><p class="division-operator-note">${esc(operatorText)}</p><p>${esc(d.description)}</p>${sharedRallyCap(config, d) ? '<p>Ask HMBA whether your player fits Junior or Senior Rally Cap.</p>' : ''}${divisionActionLink(d)}`;
      if (moveToDetail) {
        $('division-detail').scrollIntoView({
          block: 'nearest',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
        });
      }
    }

    $('division-rows').innerHTML = (config.divisions || []).map(d => {
      const badgeClass = d.operator === 'ECBA' ? 'ecba' : 'hmba';
      const badgeLabel = d.operator === 'ECBA' ? 'East Central' : 'HMBA';
      return `<tr class="division-row" data-division="${esc(d.id)}"><td><button type="button" class="division-button" aria-pressed="false" aria-controls="division-detail" data-select-division="${esc(d.id)}">${esc(d.name)}</button></td><td>${esc(d.years)}</td><td><span class="operator-badge ${badgeClass}">${esc(badgeLabel)}</span></td><td>${esc(d.focus)}</td><td class="row-arrow" aria-hidden="true">↗</td></tr>`;
    }).join('');

    document.querySelectorAll('[data-select-division]').forEach(b =>
      b.addEventListener('click', () => selectDivision(b.dataset.selectDivision, true))
    );
    if (config.divisions && config.divisions.length) {
      selectDivision(config.divisions[0].id);
    }

    $('division-form').addEventListener('submit', event => {
      event.preventDefault();
      const value = $('birth-year').value.trim();
      const birthYear = Number(value);
      if (!value || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > config.season) {
        $('finder-result').innerHTML = `<p>Enter a valid birth year between 1900 and ${esc(config.season)}.</p>`;
        return;
      }
      const d = findDivision(config, birthYear);
      if (!d) {
        $('finder-result').innerHTML = `<span class="eyebrow">LET'S FIND YOUR NEXT STEP</span><p>This birth year is outside the standard youth age bands shown here. Contact HMBA about eligibility and other opportunities.</p>${external(config.links.contact, 'Contact HMBA ↗')}`;
        return;
      }
      selectDivision(d.id);
      if (d.operator === 'ECBA') {
        $('finder-result').innerHTML = `<span class="eyebrow">${esc(config.season)} REFERENCE · BORN ${esc(birthYear)}</span><strong>${esc(d.name)}</strong><p class="division-operator-note">RUN BY EAST CENTRAL BASEBALL ASSOCIATION</p><p>15U and 18U are operated regionally by East Central Baseball Association rather than HMBA.</p>${external(config.links.contact, 'Ask HMBA for ECBA registration contact ↗')}`;
        return;
      }
      const shared = sharedRallyCap(config, d);
      const rally = d.id.startsWith('rally-');
      $('finder-result').innerHTML = `<span class="eyebrow">${esc(config.season)} REFERENCE · BORN ${esc(birthYear)}</span><strong>${esc(shared ? 'Junior or Senior Rally Cap' : d.name)}</strong><p class="division-operator-note">RUN BY HUMBOLDT MINOR BASEBALL (HMBA)</p><p>${esc(shared ? 'Ask HMBA which Rally Cap group fits your player.' : rally ? 'Ask HMBA about starting age and local groupings.' : d.focus)}</p><p>Confirm placement and any overage allowance with HMBA.</p>${divisionActionLink(d)}`;
    });

    const views = {
      schedule: {
        title: 'THE NEXT FIRST PITCH.',
        eyebrow: 'SCHEDULES & GAME DETAILS',
        description: 'Find your team, game times and locations on the official Humboldt Minor Baseball schedule for Rally Cap, 11U and 13U.',
        action: 'Open the team schedule',
        sideTitle: 'YOUR TEAM. YOUR SCHEDULE.',
        sideText: 'Use the team and division filters in TeamLinkt. Check your team messages for weather updates before leaving for the diamond.',
        widget: 'scheduleUrl',
        link: 'schedule'
      },
      standings: {
        title: 'FOLLOW THE GAME.',
        eyebrow: 'SCORES & SEASON RESULTS',
        description: 'Head to HMBA’s published TeamLinkt results to see the latest available scores.',
        action: 'View published results',
        sideTitle: 'EVERY INNING COUNTS.',
        sideText: 'Published results depend on updates from the team or league. Ask your coach where your league’s standings are maintained.',
        widget: 'standingsUrl',
        link: 'standings'
      },
      registration: {
        title: 'YOUR NEXT INNING.',
        eyebrow: 'HMBA · RALLY CAP, 11U & 13U',
        description: 'Explore available HMBA registration forms in TeamLinkt. (For 15U and 18U, players register through East Central Baseball Association.)',
        action: 'Register on TeamLinkt',
        sideTitle: 'BEFORE YOU SIGN UP.',
        sideText: 'Have your player’s details ready. Looking for KidSport or Jumpstart support, or 15U/18U ECBA contacts? Reach out to HMBA.',
        link: 'registration'
      },
      app: {
        title: 'TAKE THE TEAM WITH YOU.',
        eyebrow: 'THE TEAMLINKT TEAM APP',
        description: 'Keep team communications and schedules close at hand. Access your team through the TeamLinkt app.',
        action: 'Get the TeamLinkt app',
        sideTitle: 'ALREADY ON A TEAM?',
        sideText: 'Sign in with the email associated with your player or team invitation. If you cannot find your team, contact your coach or HMBA.',
        link: 'app'
      }
    };

    function renderDesk(tab) {
      const view = { ...views[tab], ...(config.desk || {})[tab] };
      if (!view) return;
      document.querySelectorAll('[data-tab]').forEach(button => {
        const active = button.dataset.tab === tab;
        button.setAttribute('aria-selected', String(active));
        button.tabIndex = active ? 0 : -1;
      });
      const panel = $('desk-panel');
      panel.setAttribute('aria-labelledby', `tab-${tab}`);
      const url = safeHttps(config.links[view.link]);
      const widget = view.widget ? safeWidget((config.teamlinktWidgets || {})[view.widget]) : '';
      if (widget) {
        panel.innerHTML = `<div class="embed-toolbar"><span>${esc(view.eyebrow)}</span>${external(url, 'Open in TeamLinkt ↗')}</div><iframe class="widget-frame" title="Humboldt Minor Baseball ${esc(tab)}" src="${esc(widget)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="payment"></iframe><p class="widget-fallback">Having trouble with the embedded view? ${external(url, 'Continue directly in TeamLinkt ↗')}.</p>`;
      } else {
        panel.innerHTML = `<div class="desk-empty"><div class="desk-copy"><p class="eyebrow">${esc(view.eyebrow)}</p><h3>${esc(view.title)}</h3><p>${esc(view.description)}</p>${external(url, `${esc(view.action)} <span>↗</span>`, 'button red')}</div><aside class="desk-side"><p class="eyebrow">GOOD TO KNOW</p><strong>${esc(view.sideTitle)}</strong><p>${esc(view.sideText)}</p></aside></div>`;
        if (tab === 'schedule' && Array.isArray(config.tonightGames) && config.tonightGames.length) {
          const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Regina', year: 'numeric', month: '2-digit', day: '2-digit'
          }).format(new Date());
          const games = config.tonightGames.filter(g => g.date === today);
          if (games.length) {
            panel.querySelector('.desk-side').insertAdjacentHTML('beforeend',
              `<ul class="game-list">${games.map(g => `<li><strong>${esc(g.title)}</strong><span>${esc(g.detail)}</span></li>`).join('')}</ul>`
            );
          }
        }
      }
    }

    const tabs = [...document.querySelectorAll('[data-tab]')];
    tabs.forEach((button, index) => {
      button.addEventListener('click', () => renderDesk(button.dataset.tab));
      button.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next !== undefined) {
          event.preventDefault();
          renderDesk(tabs[next].dataset.tab);
          tabs[next].focus();
        }
      });
    });
    renderDesk('schedule');

    const parkIcon = '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M32 55L8 30Q32 1 56 30L32 55Z" stroke="currentColor" stroke-width="1.4"/><path d="M32 55L17 40L32 25L47 40L32 55Z" stroke="currentColor" stroke-width="1.4"/><circle cx="32" cy="40" r="3" fill="currentColor"/><path d="M28 54H36L32 58L28 54Z" fill="currentColor"/></svg>';
    $('parks').innerHTML = (config.parks || []).map(p =>
      `<article class="park"><div class="park-top">${parkIcon}<span class="park-number">${esc(p.number)}</span></div><div class="park-body"><p class="eyebrow">${esc(p.label)}</p><h3>${esc(p.name)}</h3><p>${esc(p.detail)}</p>${external(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.location)}`, 'Find directions <span>↗</span>')}</div></article>`
    ).join('');

    const hwWrap = $('headwear-card');
    if (hwWrap && config.headwear) {
      const hw = config.headwear;
      const specsMarkup = (hw.specs || []).map(sp => `<div><dt>${esc(sp.label)}</dt><dd>${esc(sp.value)}</dd></div>`).join('');
      hwWrap.innerHTML = `<p class="eyebrow">${esc(hw.eyebrow)}</p><h4>${esc(hw.model)}</h4><p>${esc(hw.summary)}</p><dl class="headwear-specs">${specsMarkup}</dl>${external(hw.url, 'View team cap specifications ↗', 'text-link')}`;
    }

    if (Array.isArray(config.sponsors) && config.sponsors.length) {
      const list = document.createElement('div');
      list.className = 'sponsor-list';
      config.sponsors.forEach(sponsor => {
        const url = safeHttps(sponsor.url);
        const a = document.createElement(url ? 'a' : 'span');
        if(url){a.href=url;a.target='_blank';a.rel='noopener noreferrer';}
        const logoPath = photoSrc(sponsor.logo);
        if (logoPath) {
          const img = document.createElement('img');
          img.src = logoPath;
          img.alt = sponsor.name;
          img.loading = 'lazy';
          a.append(img);
        } else {
          a.textContent = sponsor.name;
        }
        list.append(a);
      });
      $('sponsors').append(list);
    }

    const menuButton = $('menu-toggle');
    const nav = $('main-nav');
    function closeMenu() {
      nav.classList.remove('open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Open navigation');
    }
    menuButton.addEventListener('click', () => {
      const open = menuButton.getAttribute('aria-expanded') !== 'true';
      nav.classList.toggle('open', open);
      menuButton.setAttribute('aria-expanded', String(open));
      menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    });
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && nav.classList.contains('open')) {
        closeMenu();
        menuButton.focus();
      }
    });
    document.addEventListener('click', event => {
      if (!nav.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
    });
    window.matchMedia('(min-width: 851px)').addEventListener('change', closeMenu);
  }

  // Set up separately so families can still write in when the site data fails to load.
  function initContact() {
    const form = $('contact-form'), done = $('contact-done'), error = $('contact-error');
    const button = form.querySelector('[type="submit"]');
    document.addEventListener('click', event => {
      const topic = event.target.closest?.('a[href="#contact"][data-topic]')?.dataset.topic;
      if (topic) form.elements.topic.value = topic;
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      button.textContent = 'Sending…';
      error.hidden = true;
      let problem = 'Your message was not sent. Please try again in a few minutes.';
      try {
        const res = await fetch('api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(form)))
        });
        const result = await res.json();
        if (res.ok) problem = '';
        else if (res.status === 400 || res.status === 429) problem = result.error;
      } catch { /* Keep what they typed and show the general message. */ }
      button.disabled = false;
      button.textContent = 'Send message';
      if (problem) {
        error.textContent = problem;
        error.hidden = false;
        return;
      }
      form.reset();
      form.hidden = true;
      done.hidden = false;
      done.focus();
    });
    $('contact-again').onclick = () => {
      done.hidden = true;
      form.hidden = false;
      form.elements.topic.focus();
    };
  }

  initContact();
  loadConfig().then(initPublicSite);
}
