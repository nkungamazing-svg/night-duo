'use strict';

const bridge = window.wikiApi;

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

const state = {
  pin: false,
  query: '',
  source: 'none',
  exact: null,
  results: [],
  total: 0,
  loading: false,
  error: '',
  cached: false,
  clipboardIgnored: false,
  panelKey: '',
  panelSeq: 0,
  game: null,
  candidates: [],
  seq: 0
};

const els = {
  q: document.getElementById('q'),
  clear: document.getElementById('btn-clear'),
  pin: document.getElementById('btn-pin'),
  close: document.getElementById('btn-close'),
  source: document.querySelector('.source'),
  sourceText: document.getElementById('source-text'),
  detected: document.getElementById('detected'),
  detectedList: document.getElementById('detected-list'),
  body: document.querySelector('.pop-body'),
  loading: document.getElementById('loading'),
  error: document.getElementById('error'),
  errorMsg: document.getElementById('error-msg'),
  retry: document.getElementById('btn-retry'),
  openWiki: document.getElementById('btn-open-wiki'),
  empty: document.getElementById('empty'),
  emptyTitle: document.getElementById('empty-title'),
  emptyText: document.getElementById('empty-text'),
  card: document.getElementById('card'),
  wikiPanelWrap: document.getElementById('wiki-panel-wrap'),
  wikiPanel: document.getElementById('wiki-panel'),
  gameExtra: document.getElementById('game-extra'),
  cardIcon: document.getElementById('card-icon'),
  cardName: document.getElementById('card-name'),
  cardSub: document.getElementById('card-sub'),
  cardStats: document.getElementById('card-stats'),
  cardDesc: document.getElementById('card-desc'),
  cardNotes: document.getElementById('card-notes'),
  openPage: document.getElementById('btn-open-page'),
  resultsWrap: document.getElementById('results-wrap'),
  resultsTitle: document.getElementById('results-title'),
  results: document.getElementById('results'),
  cacheNote: document.getElementById('cache-note')
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function sourceLabel() {
  switch (state.source) {
    case 'selection':
      return 'จากข้อความที่เลือกในเกม';
    case 'hover':
    case 'game':
      return 'ตรวจพบจากไอเทมที่เปิด/ชี้อยู่ในเกม';
    case 'clipboard':
      return 'จากข้อความใน Clipboard';
    case 'typed':
      return 'ค้นหาด้วยคำที่พิมพ์เอง';
    case 'reading':
      return 'กำลังอ่านไอเทมจากหน้าจอ…';
    case 'none':
      if (Array.isArray(state.candidates) && state.candidates.length) {
        return 'ตรวจพบไอเทมในหน้าจอ — เลือกจากรายการด้านล่าง หรือพิมพ์ชื่อเอง';
      }
      if (state.clipboardIgnored) {
        return 'ไม่พบไอเทมที่ชี้ในเกม — ไม่ดึง Clipboard ที่ค้างอยู่ (กด Ctrl+V เพื่อวางชื่อไอเทม)';
      }
      return state.query
        ? 'ไม่พบข้อความในเกม — พิมพ์คำค้นหาเอง'
        : 'พิมพ์ชื่อไอเทม สกิล หรือมอนสเตอร์เพื่อค้นหา';
    default:
      return 'พิมพ์ชื่อไอเทมเพื่อค้นหา';
  }
}

function updateClear() {
  els.clear.hidden = els.q.value.length === 0;
}

// รายชื่อไอเทมที่อ่านได้จากหน้าเกม (แบบเดียวกับเทเลเมทรี) ให้กดเลือกได้เลย
// โดยไม่ต้องพิมพ์ชื่อเอง — แสดงเฉพาะตอนที่ยังไม่ได้ค้นอะไร
function renderCandidates() {
  const el = els.detected;
  const list = els.detectedList;
  if (!el || !list) return;
  const names = Array.isArray(state.candidates) ? state.candidates : [];
  const show = names.length > 0 && !state.exact && !state.loading && !state.error;
  el.hidden = !show;
  list.innerHTML = '';
  if (!show) return;
  for (const name of names) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'detected-chip';
    chip.textContent = name;
    chip.title = `ค้นหา ${name}`;
    chip.addEventListener('click', () => {
      els.q.value = name;
      updateClear();
      state.source = 'hover';
      runSearch(name);
    });
    list.append(chip);
  }
}

function applyPin() {
  els.pin.classList.toggle('active', state.pin);
  els.pin.title = state.pin
    ? 'ปลดหมุด (Always on Top)'
    : 'ปักหมุดให้อยู่หน้าสุดเสมอ (Always on Top)';
  els.pin.setAttribute('aria-pressed', state.pin ? 'true' : 'false');
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function paintIcon(el, icon, size) {
  el.style.backgroundImage = '';
  el.style.backgroundPosition = '';
  el.style.backgroundSize = '';
  el.style.filter = '';
  el.hidden = !icon;
  if (!icon) return;

  if (icon.type === 'direct') {
    el.style.backgroundImage = `url("${icon.url}")`;
    el.style.backgroundSize = 'contain';
    el.style.backgroundPosition = 'center';
    if (icon.hue) el.style.filter = `hue-rotate(${icon.hue}deg) saturate(1.2)`;
    return;
  }

  const scale = size / icon.cell;
  const rows = Math.ceil(icon.count / icon.cols);
  el.style.backgroundImage = `url("${icon.url}")`;
  el.style.backgroundPosition = `-${(icon.index % icon.cols) * icon.cell * scale}px -${
    Math.floor(icon.index / icon.cols) * icon.cell * scale
  }px`;
  el.style.backgroundSize = `${icon.cols * icon.cell * scale}px ${rows * icon.cell * scale}px`;
}

const PANEL_FONT_LINK =
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mitr:wght@400;500;600;700&display=swap">';

function buildPanelDoc(result) {
  // ใช้ฟอนต์เดียวกับโปรแกรม (Mitr) ไม่ใช้ฟอนต์ของวิกิ
  const links = [...(result.styles || [])]
    .filter(Boolean)
    .map((href) => `<link rel="stylesheet" href="${String(href).replace(/"/g, '&quot;')}">`)
    .join('');

  return (
    '<!doctype html><html lang="th"><head><meta charset="utf-8">' +
    '<base href="https://play.nightcamp.app/wiki/">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    links +
    PANEL_FONT_LINK +
    '<style>' +
    'html,body{margin:0;padding:0;background:#100d13!important;color:#efe4d0!important}' +
    'body,body *{font-family:"Mitr","Segoe UI",system-ui,sans-serif!important}' +
    'body{padding:0!important}' +
    'body{background:linear-gradient(180deg,rgba(38,33,24,.55),rgba(16,13,19,.9))!important}' +
    ':root{--ink:#f3e7d2;--f-ui:"Mitr",sans-serif}' +
    '#panel,#info,#mat,#set,#piece{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0!important}' +
    ':is(#panel,#info,#piece) .box,:is(#panel,#info,#piece) .tryon__box{background:rgba(255,255,255,.04)!important;border:1px solid rgba(224,184,106,.22)!important;border-radius:9px!important;margin:6px 0!important;overflow:hidden}' +
    ':is(#panel,#info,#piece) .box__h{background:rgba(255,190,110,.09)!important;color:#ffc978!important;font-size:11.5px!important;font-weight:600!important;padding:5px 9px!important;border-bottom:1px solid rgba(255,190,110,.14)!important}' +
    ':is(#panel,#info,#piece) .box__b{background:transparent!important;color:#e9dfcd!important;font-size:12px!important;padding:7px 9px!important}' +
    ':is(#panel,#info,#piece) .muted{color:#b7a992!important}' +
    /* หน้าวิกิใช้ตัวหนังสือกรมท่าบนพื้นสว่าง — บังคับเป็นโทนสว่างบนพื้นดำของแอป */ +
    ':is(#panel,#info) :is(dl,dt,dd,p,li,span,div,small,td,th){color:#e9dfcd!important}' +
    ':is(#panel,#info) dt,:is(#panel,#info) small{color:#b7a992!important}' +
    ':is(#panel,#info) dd,:is(#panel,#info) b,:is(#panel,#info) strong{color:#ffe3b5!important}' +
    ':is(#panel,#info,#piece) .pl{background:var(--c,rgba(255,255,255,.14))!important;color:#fff!important}' +
    '#panel .m-big{display:none!important}' +
    ':is(#panel,#info,#piece) a{color:#ffc978!important}' +
    ':is(#panel,#info,#piece) .drop1{background:rgba(255,255,255,.03)!important;border:1px solid rgba(224,184,106,.18)!important;border-radius:8px!important;color:#e9dfcd!important}' +
    ':is(#panel,#info,#piece) .drop1 b{color:#ffe3b5!important}' +
    ':is(#panel,#info,#piece) .tags2{margin:4px 0 6px!important;display:flex;flex-wrap:wrap;gap:4px}' +
    ':is(#panel,#info,#piece) img{border-radius:7px}' +
    '#info [class*="tryon"]{background:transparent!important}' +
    '#panel h2.panel__t,#info h2.tryon__t,#info .tryon__kind,#info .tryon__go,#piece h2,#piece h3,#piece .opc__t{display:none!important}' +
    /* ---- ชุด/เครื่องประดับ: หน้าวิกิใช้ธีมสว่าง ต้องแปลงเป็นธีมมืดของแอป ---- */ +
    '#piece *{color:#e9dfcd!important}' +
    '#piece a{color:#ffc978!important}' +
    '#piece b{color:#ffe3b5!important}' +
    '#piece small,#piece em,#piece .muted{color:#b7a992!important}' +
    '#piece h4{color:#ffc978!important;font-size:11.5px!important;font-weight:600!important;margin:8px 0 5px!important;letter-spacing:.02em}' +
    '#piece .pl{color:#fff!important;background:var(--c,rgba(255,255,255,.14))!important;border:0!important;border-radius:999px!important;padding:2px 8px!important;font-size:10.5px!important;font-weight:500!important}' +
    '#piece .chip{background:rgba(255,190,110,.12)!important;border:1px solid rgba(224,184,106,.38)!important;color:#ffd9a0!important;border-radius:999px!important;padding:3px 9px!important;font-size:11px!important}' +
    '#piece .opc__one{display:flex!important;gap:10px!important;align-items:flex-start!important;padding:2px 0 4px!important}' +
    '#piece .opc__one>i.ai{display:none!important}' +
    '#piece .opc__d{color:#e9dfcd!important;font-size:12px!important;line-height:1.55!important;margin:0!important}' +
    '#piece .opc__st{margin:7px 0 0!important;padding:0!important;list-style:none!important;display:flex!important;flex-wrap:wrap!important;gap:6px!important}' +
    '#piece .opc__st li{background:rgba(255,255,255,.05)!important;border:1px solid rgba(224,184,106,.22)!important;border-radius:7px!important;padding:3px 8px!important;font-size:11.5px!important;display:inline-flex!important;gap:6px!important;align-items:baseline!important}' +
    '#piece .opc__drops{margin:0!important;padding:0!important;list-style:none!important;display:grid!important;gap:6px!important}' +
    '#piece .opc__drops li{display:flex!important;align-items:center!important;gap:8px!important;background:rgba(255,255,255,.04)!important;border:1px solid rgba(224,184,106,.18)!important;border-radius:8px!important;padding:6px 8px!important}' +
    '#piece .opc__mon img{border-radius:6px!important}' +
    '#piece .opc__tags{display:flex!important;flex-wrap:wrap!important;gap:5px!important;margin:0 0 4px!important}' +
    '.w-big{display:none!important}' +
    '</style>' +
    '</head><body>' +
    (result.html || '') +
    '</body></html>'
  );
}

let resizeTimer;
function scheduleResize() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    try {
      const needed = Math.ceil(window.innerHeight + (els.body.scrollHeight - els.body.clientHeight));
      if (Number.isFinite(needed) && needed > 0) bridge.resize(needed);
    } catch {
      /* ignore */
    }
  }, 140);
}

let userScrolled = false;
els.body.addEventListener('wheel', () => { userScrolled = true; }, { passive: true });
els.body.addEventListener('pointerdown', () => { userScrolled = true; });
els.body.addEventListener('keydown', () => { userScrolled = true; });
els.body.addEventListener('scroll', () => {
  // กันการเลื่อนเองจากการโฟกัส/รูปโหลดช้า (ผู้ใช้ยังเลื่อนเองได้)
  if (!userScrolled) els.body.scrollTop = 0;
});

function keepTop() {
  if (!userScrolled) els.body.scrollTop = 0;
}

function fitPanel() {
  try {
    const doc = els.wikiPanel.contentDocument;
    if (!doc) return;
    const height = Math.max(
      doc.documentElement ? doc.documentElement.scrollHeight : 0,
      doc.body ? doc.body.scrollHeight : 0
    );
    if (height > 120) {
      els.wikiPanel.style.height = `${Math.min(640, Math.ceil(height) + 4)}px`;
    }
    scheduleResize();
  } catch {
    /* iframe ยังโหลดไม่เสร็จ */
  }
}

// ลิงก์ในแผง (เช่น รูปมอนในแถวดรอป) ต้องไม่พา iframe ไปหน้าอื่นจนจอขาว — ใช้ค้นต่อในป๊อปอัปแทน
function panelLinkQuery(anchor) {
  const img = anchor.querySelector('img');
  // ปุ่มรูปมอนในแถวดรอปมีแต่รูป — ชื่ออยู่ใน <b> ของแถวเดียวกัน
  const row = anchor.closest('li, tr, .opc__one, .box') || anchor.parentElement;
  const rowName = row ? row.querySelector('b, strong') : null;
  const raw = [anchor.innerText, anchor.getAttribute('title'), img && img.alt, rowName && rowName.innerText]
    .map((value) => String(value || '').replace(/\s+/g, ' ').trim())
    .find(Boolean) || '';
  return raw.split(' · ')[0].trim();
}

function onPanelLinkClick(event) {
  const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
  if (!anchor) return;
  if (!/^(?:[^:]+|https?:\/\/play\.nightcamp\.app\/wiki\/)/.test(anchor.getAttribute('href') || '')) return;
  event.preventDefault();
  event.stopPropagation();
  const query = panelLinkQuery(anchor);
  if (query) {
    els.q.value = query;
    updateClear();
    runSearch(query);
  }
  keepTop();
}

els.wikiPanel.addEventListener('load', () => {
  fitPanel();
  keepTop();
  try {
    const doc = els.wikiPanel.contentDocument;
    if (doc) doc.addEventListener('click', onPanelLinkClick, true);
  } catch {
    /* ignore */
  }
  [150, 400, 900, 1600].forEach((ms) => {
    setTimeout(fitPanel, ms);
    setTimeout(keepTop, ms);
  });
  try {
    const doc = els.wikiPanel.contentDocument;
    if (doc)
      Array.from(doc.images).forEach((img) =>
        img.addEventListener('load', () => {
          fitPanel();
          keepTop();
        })
      );
  } catch {
    /* ignore */
  }
});

async function loadPanel(entry) {
  const key = entry && entry.id;
  if (!key || !entry.url) return;
  const token = ++state.panelSeq;

  els.wikiPanelWrap.hidden = true;
  els.card.classList.remove('is-wiki');
  userScrolled = false;

  if (state.panelKey === key) {
    els.wikiPanelWrap.hidden = false;
    els.card.classList.add('is-wiki');
    keepTop();
    fitPanel();
    return;
  }

  try {
    const result = await bridge.panel(entry.url, {
      id: entry.sourceId,
      icon: entry.icon,
      name: entry.name,
      nameThai: entry.nameThai,
      kind: entry.kind,
      card: entry.kind === 'card'
    });
    if (token !== state.panelSeq || state.exact !== entry) return;
    if (!result || result.error || !result.html) {
      // ห้ามค้างแผงของรายการก่อนหน้าไว้ให้เข้าใจผิด
      state.panelKey = '';
      els.wikiPanel.srcdoc = '';
      els.wikiPanelWrap.hidden = true;
      els.card.classList.remove('is-wiki');
      return;
    }
    state.panelKey = key;
    els.wikiPanel.srcdoc = buildPanelDoc(result);
    els.wikiPanelWrap.hidden = false;
    els.card.classList.add('is-wiki');
    keepTop();
    fitPanel();
    setTimeout(keepTop, 250);
    setTimeout(keepTop, 700);
  } catch {
    /* ใช้การ์ดสำรอง */
    if (token === state.panelSeq) {
      state.panelKey = '';
      els.wikiPanel.srcdoc = '';
      els.wikiPanelWrap.hidden = true;
      els.card.classList.remove('is-wiki');
    }
  }
}

function renderCard(entry) {
  if (!entry) {
    els.card.hidden = true;
    return;
  }

  paintIcon(els.cardIcon, entry.icon, 76);
  els.cardName.textContent = entry.nameThai || entry.name;
  els.cardName.style.color = entry.rarityColor || '#e7dcc4';

  const subParts = [];
  if (entry.nameThai) subParts.push(entry.name);
  subParts.push(entry.sublineThai || entry.subline || entry.typeLabel || '');
  els.cardSub.textContent = subParts.filter(Boolean).join(' · ');

  els.cardStats.innerHTML = '';
  const fields = Array.isArray(entry.fields) ? entry.fields : [];
  for (const field of fields) {
    const row = document.createElement('div');
    row.className = 'stat';
    const label = document.createElement('span');
    label.textContent = field.label;
    const value = document.createElement('b');
    value.textContent = field.value;
    row.append(label, value);
    els.cardStats.append(row);
  }
  els.cardStats.hidden = fields.length === 0;

  els.cardDesc.textContent = entry.descriptionThai || entry.description || '';

  els.cardNotes.innerHTML = '';
  const notes = Array.isArray(entry.notes) ? entry.notes : [];
  for (const note of notes) {
    const item = document.createElement('li');
    item.textContent = note;
    els.cardNotes.append(item);
  }

  renderGameExtra(state.game);
  els.openPage.dataset.url = entry.url || '';
  els.card.hidden = false;
  loadPanel(entry);
}

function renderGameExtra(details) {
  const el = els.gameExtra;
  if (!el) return;
  const skills = details && details.skills ? String(details.skills) : '';
  const passives = details && details.passives ? String(details.passives) : '';
  if (!skills && !passives) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'ge-title';
  title.textContent = 'จากการ์ดในเกม';
  el.append(title);
  const addRow = (label, text) => {
    if (!text) return;
    const row = document.createElement('div');
    row.className = 'ge-row';
    const tag = document.createElement('span');
    tag.className = 'ge-label';
    tag.textContent = label;
    const value = document.createElement('p');
    value.className = 'ge-text';
    value.textContent = text;
    row.append(tag, value);
    el.append(row);
  };
  addRow('สกิล', skills);
  addRow('พาสซีฟ', passives);
  el.hidden = false;
}

function renderResults(list) {
  els.results.innerHTML = '';
  for (const entry of list) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'result';

    const icon = document.createElement('i');
    icon.className = 'r-icon';
    paintIcon(icon, entry.icon, 30);

    const dot = document.createElement('i');
    dot.className = 'r-dot';
    dot.dataset.kind = entry.kind || '';
    dot.hidden = Boolean(entry.icon);

    const text = document.createElement('span');
    text.className = 'r-text';
    const name = document.createElement('span');
    name.className = 'r-name';
    name.textContent = entry.nameThai || entry.name;
    const meta = document.createElement('span');
    meta.className = 'r-meta';
    meta.textContent = entry.sublineThai || entry.subline || entry.category || '';
    text.append(name, meta);

    const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chev.setAttribute('class', 'icon r-chev');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#w-chev');
    chev.append(use);

    button.append(icon, dot, text, chev);
    button.addEventListener('click', () => showEntry(entry));
    li.append(button);
    els.results.append(li);
  }
}

function render() {
  const visibleResults = state.exact
    ? state.results.filter((entry) => entry.id !== state.exact.id)
    : state.results;

  els.loading.hidden = !state.loading;
  els.error.hidden = !state.error;
  els.errorMsg.textContent = state.error || '';

  const showCard = Boolean(state.exact) && !state.loading && !state.error;
  if (showCard) {
    renderCard(state.exact);
  } else {
    els.card.hidden = true;
    els.card.classList.remove('is-wiki');
    els.wikiPanelWrap.hidden = true;
    if (els.gameExtra) els.gameExtra.hidden = true;
    state.panelSeq += 1;
  }

  const showResults = !state.loading && !state.error && visibleResults.length > 0;
  els.resultsWrap.hidden = !showResults;
  if (showResults) {
    els.resultsTitle.textContent = state.exact
      ? 'ผลลัพธ์อื่น'
      : `ผลลัพธ์ใกล้เคียง${state.total ? ` (${state.total.toLocaleString('th-TH')})` : ''}`;
    renderResults(visibleResults);
  }

  const showEmpty =
    !state.loading && !state.error && !state.exact && visibleResults.length === 0;
  els.empty.hidden = !showEmpty;
  if (showEmpty) {
    els.emptyTitle.textContent = state.query ? 'ไม่พบข้อมูลที่ตรงกัน' : 'ค้นหาไอเทมจากวิกิ';
    els.emptyText.textContent = state.query
      ? 'ลองพิมพ์ชื่อให้สั้นลง หรือกดเปิดหน้าเต็มในวิกิด้านบน'
      : 'พิมพ์ชื่อไอเทม สกิล หรือมอนสเตอร์ แล้วผลลัพธ์จะขึ้นทันที';
  }

  els.sourceText.textContent = sourceLabel();
  els.source.classList.toggle('is-clipboard', state.source === 'clipboard');
  els.source.classList.toggle(
    'is-selection',
    state.source === 'selection' || state.source === 'hover' || state.source === 'game'
  );

  els.cacheNote.textContent = state.cached ? 'แคชผลลัพธ์' : '';
  renderCandidates();
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

let debounceTimer = null;

async function runSearch(query, options = {}) {
  const text = String(query == null ? '' : query);
  state.query = text;
  if (options.fromInput) state.source = 'typed';

  const trimmed = text.trim();
  const token = ++state.seq;
  state.cached = false;
  state.error = '';

  if (!trimmed) {
    state.loading = false;
    state.exact = null;
    state.results = [];
    state.total = 0;
    render();
    return;
  }

  state.loading = true;
  state.exact = null;
  state.results = [];
  render();

  try {
    const result = await bridge.search(trimmed);
    if (token !== state.seq) return;

    state.loading = false;
    if (!result || result.error) {
      state.error = (result && result.error) || 'โหลดข้อมูลวิกิไม่สำเร็จ';
      render();
      return;
    }

    state.exact = result.exact || null;
    state.results = Array.isArray(result.results) ? result.results : [];
    state.total = result.total || 0;
    state.cached = Boolean(result.cached);
    render();
  } catch (error) {
    if (token !== state.seq) return;
    state.loading = false;
    state.error = String((error && error.message) || error || 'ค้นหาไม่สำเร็จ');
    render();
  }
}

function showEntry(entry) {
  if (!entry) return;
  state.exact = entry;
  state.game = null;
  els.body.scrollTop = 0;
  render();
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

els.q.addEventListener('input', () => {
  updateClear();
  state.source = 'typed';
  state.game = null;
  clearTimeout(debounceTimer);

  if (!els.q.value.trim()) {
    runSearch('');
    return;
  }

  debounceTimer = setTimeout(() => {
    runSearch(els.q.value, { fromInput: true });
  }, 220);
});

els.q.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  clearTimeout(debounceTimer);

  if (!state.exact && state.results.length > 0) {
    showEntry(state.results[0]);
    return;
  }
  runSearch(els.q.value, { fromInput: true });
});

els.clear.addEventListener('click', () => {
  els.q.value = '';
  updateClear();
  els.q.focus();
  state.source = 'typed';
  runSearch('');
});

els.pin.addEventListener('click', () => {
  state.pin = !state.pin;
  applyPin();
  bridge.setPin(state.pin);
});

els.close.addEventListener('click', () => bridge.close('button'));

els.retry.addEventListener('click', () => {
  runSearch(els.q.value || state.query, { fromInput: false });
});

els.openWiki.addEventListener('click', () => {
  bridge.openPage('https://play.nightcamp.app/wiki/');
});

els.openPage.addEventListener('click', () => {
  const url = els.openPage.dataset.url;
  if (url) bridge.openPage(url);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    bridge.close('escape');
    return;
  }
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.shiftKey &&
    !event.altKey &&
    String(event.key).toLowerCase() === 'd'
  ) {
    event.preventDefault();
    els.q.focus();
    els.q.select();
  }
});

/* ------------------------------------------------------------------ */
/* Main process messages                                               */
/* ------------------------------------------------------------------ */

function applyLookup(payload) {
  if (!payload) return;

  if (payload.stage === 'reading') {
    state.loading = true;
    state.error = '';
    state.game = null;
    state.candidates = [];
    state.clipboardIgnored = false;
    state.exact = null;
    state.results = [];
    state.total = 0;
    state.query = '';
    state.source = 'reading';
    els.q.value = '';
    updateClear();
    render();
    return;
  }

  state.source = payload.source || 'none';
  state.game = payload.details || null;
  state.candidates = Array.isArray(payload.candidates) ? payload.candidates : [];
  state.clipboardIgnored = Boolean(payload.clipboardIgnored);
  els.q.value = payload.query || '';
  updateClear();
  els.q.focus();
  els.q.setSelectionRange(els.q.value.length, els.q.value.length);

  if (payload.query) {
    runSearch(payload.query);
  } else {
    state.query = '';
    state.loading = false;
    state.exact = null;
    state.results = [];
    state.total = 0;
    render();
  }
}

bridge.onLookup(applyLookup);
bridge.onPin((pinned) => {
  state.pin = Boolean(pinned);
  applyPin();
});

(async function boot() {
  try {
    const initial = await bridge.initial();
    if (initial) {
      state.pin = Boolean(initial.pin);
      applyPin();
      if (initial.lookup) applyLookup(initial.lookup);
    }
  } catch (error) {
    console.error('โหลดสถานะ Wiki Popup ไม่สำเร็จ', error);
  }
  updateClear();
  render();
})();
