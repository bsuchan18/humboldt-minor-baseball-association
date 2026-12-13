'use strict';

function findDivision(config, birthYear) {
  if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > config.season) return null;
  return config.divisions.find(d => birthYear >= d.minYear && (d.maxYear === null || birthYear <= d.maxYear)) || null;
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
  if (!['OPEN', 'CAUTION', 'CLOSED'].includes(status.state) || !timed || !Number.isFinite(age) || age < 0 || age > 24 * 60 * 60 * 1000) {
    return { state: 'UNPOSTED', message: 'Check with your coach before heading out.' };
  }
  return { state: status.state, message: status.message, updatedAt: updated };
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
    const years = maxYear === null ? `${minYear} or later` : `${minYear}–${maxYear}`;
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
  safeHttps,
  safeWidget,
  safeAssetPath,
  currentFieldStatus,
  rolloverSeason,
  slugifyFilename,
  validateSiteData
};

if (typeof window !== 'undefined') {
  window.HMBA_HELPERS = HMBA_HELPERS;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = HMBA_HELPERS;
}

if (typeof document !== 'undefined' && document.getElementById('division-form')) {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const $ = id => document.getElementById(id);
  const external = (url, label, className = '') => {
    const safe = safeHttps(url);
    if (!safe) return '';
    return `<a class="${esc(className)}" href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  };

  async function loadConfig() {
    try {
      const res = await fetch('content/site-data.json', { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch {
      // Fallback for file:// local previews without a web server.
    }
    return window.HMBA_CONFIG;
  }

  function initPublicSite(config) {
    if (!config) return;

    // Apply section availability toggles
    if (config.visibility && typeof config.visibility === 'object') {
      document.querySelectorAll('[data-section]').forEach(el => {
        const key = el.dataset.section;
        if (Object.prototype.hasOwnProperty.call(config.visibility, key)) {
          el.hidden = config.visibility[key] === false;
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
      const status = currentFieldStatus(config.fieldStatus || {});
      const label = status.state === 'UNPOSTED' ? 'Status not posted' : status.state;
      $('field-status').innerHTML = `<span class="status-dot ${status.state.toLowerCase()}"></span>${esc(label)}`;
      const updated = status.updatedAt
        ? ` Updated ${status.updatedAt.toLocaleString('en-CA', { timeZone: 'America/Regina', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} SK time.`
        : '';
      $('field-note').textContent = status.message + updated;
    }
    renderStatus();
    setInterval(renderStatus, 60000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderStatus();
    });

    $('bulletins').innerHTML = (config.bulletins || []).map(b =>
      `<article class="bulletin"><p class="eyebrow">${esc(b.category)}</p><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p>${external(config.links[b.link], `${esc(b.action)} ↗`)}</article>`
    ).join('');

    const storyWrap = $('story-cards');
    if (storyWrap && Array.isArray(config.stories)) {
      storyWrap.innerHTML = config.stories.map(s => {
        const imgPath = safeAssetPath(s.image);
        const actionHref = s.actionUrlKey ? config.links[s.actionUrlKey] : s.actionUrl;
        const actionLink = s.actionLabel && actionHref ? external(actionHref, `${esc(s.actionLabel)} ↗`, 'hmba-action') : '';
        const creditLink = s.creditLabel && s.creditUrl ? external(s.creditUrl, esc(s.creditLabel), 'hmba-credit') : '';
        const imgTag = imgPath
          ? `<img src="${esc(imgPath)}" alt="${esc(s.alt)}" width="${esc(s.width || 1600)}" height="${esc(s.height || 1200)}" loading="lazy">`
          : '';
        return `<article>${imgTag}<div class="hmba-feature-copy"><p class="eyebrow">${esc(s.eyebrow)}</p><h3>${esc(s.title)}</h3><p>${esc(s.summary)}</p>${actionLink}${creditLink}</div></article>`;
      }).join('');
    }

    let selectedDivision = '';
    function divisionActionLink(d) {
      if (d.operator === 'ECBA') {
        return external(config.links.contact, 'Contact HMBA for East Central Baseball info ↗');
      }
      return external(config.links.registration, 'View HMBA registration forms ↗');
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
      $('division-detail').innerHTML = `<p class="eyebrow">${esc(config.season)} DIVISION GUIDE</p><h3>${esc(d.name)} · ${esc(d.years)}</h3><p class="division-operator-note">${esc(operatorText)}</p><p>${esc(d.description)}</p>${divisionActionLink(d)}`;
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
      $('finder-result').innerHTML = `<span class="eyebrow">${esc(config.season)} REFERENCE · BORN ${esc(birthYear)}</span><strong>${esc(d.name)}</strong><p class="division-operator-note">RUN BY HUMBOLDT MINOR BASEBALL (HMBA)</p><p>${esc(d.id === 'rally' ? 'Ask HMBA about starting age and local groupings.' : d.focus)}</p><p>Confirm placement and any overage allowance with HMBA.</p>`;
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
        action: 'Find HMBA registration forms',
        sideTitle: 'BEFORE YOU SIGN UP.',
        sideText: 'Have your player’s details ready. Looking for KidSport or Jumpstart support, or 15U/18U ECBA contacts? Reach out to HMBA.',
        widget: 'registrationUrl',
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
      const view = views[tab];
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
      hwWrap.innerHTML = `<p class="eyebrow">${esc(hw.eyebrow)}</p><h4>${esc(hw.model)}</h4><p>${esc(hw.summary)}</p><dl class="headwear-specs">${specsMarkup}</dl>${external(hw.url, 'View Richardson PTS20 Pulse R-Flex specs ↗', 'text-link')}`;
    }

    if (Array.isArray(config.sponsors) && config.sponsors.length) {
      const list = document.createElement('div');
      list.className = 'sponsor-list';
      config.sponsors.forEach(sponsor => {
        const url = safeHttps(sponsor.url);
        if (!url) return;
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const logoPath = safeAssetPath(sponsor.logo);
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

  loadConfig().then(initPublicSite);
}
