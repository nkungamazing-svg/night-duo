'use strict';

const api = window.marketApi;

const PRICE_TTL_MS = 60000;
const MISS_TTL_MS = 150000;
const SALES_TTL_MS = 60000;

const state = {
  snapshot: null,
  items: new Map(),
  inventory: [],
  watch: [],
  query: '',
  sort: 'sales',
  cat: 'all',
  sub: 'all',
  view: 'market',
  selected: '',
  loading: false,
  fetching: false,
  pending: new Set(),
  auto: false,
  timer: null,
  live: false,
  priceAt: new Map(),
  missAt: new Map(),
  icons: new Map(),
  iconPending: new Set(),
  iconTries: new Map(),
  sales: new Map(),
  salesAt: new Map(),
  wiki: new Map(),
  wikiSeq: 0,
  alerted: new Set()
};

const els = {
  status: document.getElementById('status'),
  updated: document.getElementById('updated'),
  live: document.getElementById('live'),
  refresh: document.getElementById('refresh'),
  auto: document.getElementById('auto'),
  q: document.getElementById('q'),
  sort: document.getElementById('sort'),
  views: Array.from(document.querySelectorAll('.pb-view')),
  cats: document.getElementById('cats'),
  catButtons: Array.from(document.querySelectorAll('.pb-cat')),
  subs: document.getElementById('subs'),
  subButtons: Array.from(document.querySelectorAll('.pb-sub')),
  mineBadge: document.getElementById('mine-badge'),
  dealsBadge: document.getElementById('deals-badge'),
  watchBadge: document.getElementById('watch-badge'),
  list: document.getElementById('list'),
  listNote: document.getElementById('list-note'),
  empty: document.getElementById('empty'),
  emptyTitle: document.getElementById('empty-title'),
  emptyText: document.getElementById('empty-text'),
  alert: document.getElementById('alert'),
  alertText: document.getElementById('alert-text'),
  alertClose: document.getElementById('alert-close'),
  detailEmpty: document.getElementById('detail-empty'),
  detailBody: document.getElementById('detail-body'),
  dIcon: document.getElementById('d-icon'),
  dName: document.getElementById('d-name'),
  dKind: document.getElementById('d-kind'),
  ownedBox: document.getElementById('owned-box'),
  ownedText: document.getElementById('owned-text'),
  watchToggle: document.getElementById('watch-toggle'),
  watchBox: document.getElementById('watch-box'),
  dTarget: document.getElementById('d-target'),
  dTargetState: document.getElementById('d-target-state'),
  dStats: document.getElementById('d-stats'),
  priceHint: document.getElementById('price-hint'),
  chart: document.getElementById('chart'),
  chartRange: document.getElementById('chart-range'),
  chartNote: document.getElementById('chart-note'),
  listings: document.getElementById('d-listings'),
  listingsCount: document.getElementById('listings-count'),
  listingsEmpty: document.getElementById('listings-empty'),
  sales: document.getElementById('d-sales'),
  salesCount: document.getElementById('sales-count'),
  salesEmpty: document.getElementById('sales-empty'),
  wikiNote: document.getElementById('wiki-note'),
  wikiFrame: document.getElementById('wiki-frame')
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null);

function fmt(value) {
  const n = num(value);
  return n == null ? '—' : n.toLocaleString('th-TH');
}

function formatClock(ms) {
  const n = num(ms);
  if (!n) return '';
  try {
    return new Date(n).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatShortDate(ms) {
  const n = num(ms);
  if (!n) return '';
  try {
    return new Date(n).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

const KIND_WORDS = { mat: 'วัสดุ', item: 'ไอเทม', rune: 'รูน', pot: 'ยา', pet: 'สัตว์เลี้ยง', card: 'การ์ด' };

function kindText(item) {
  if (!item) return '';
  if (item.kind) return String(item.kind);
  const k = String(item.k || '');
  return KIND_WORDS[k] || k || '';
}

function categoryOf(item) {
  if (!item) return 'other';
  const k = String(item.k || '');
  if (k === 'mat') return 'mat';
  if (k === 'pot') return 'pot';
  if (k === 'rune') return 'rune';
  if (k === 'pet') return 'pet';
  if (k === 'look') return 'fashion';
  const kind = String(item.kind || '');
  if (kind.includes('สัตว์เลี้ยง')) return 'pet';
  if (kind.includes('การ์ด')) return 'equip';
  if (kind.includes('แฟชั่น')) return 'fashion';
  return 'equip';
}

function subOf(item) {
  if (!item) return 'other';
  const kind = String(item.kind || '');
  if (kind.includes('การ์ด')) return 'card';
  if (kind.includes('อาวุธ')) return 'weapon';
  const id = String(item.id || '').toLowerCase();
  if (/^sw_|^bow_|^wb_|^wg_|^st_/.test(id)) return 'weapon';
  if (/^ht_/.test(id)) return 'hat';
  if (/^tp_/.test(id)) return 'top';
  if (/^pt_|^shoes_|^sh_/.test(id)) return 'pants';
  if (/^rb_/.test(id)) return 'robe';
  if (/^cp_/.test(id)) return 'cape';
  if (/^ac_|^gl_|^ring|^neck|^ear/.test(id)) return 'acc';
  return 'other';
}

function discountOf(item) {
  const median = num(item && item.median);
  const cheapest = num(item && item.cheapest);
  if (!median || !cheapest) return null;
  return ((median - cheapest) / median) * 100;
}

function watchOf(key) {
  return state.watch.find((row) => row.key === key) || null;
}

// ราคาที่การ์ดตลาดให้มา (ถูกสุดจริง) ต่างจากราคากลาง/ราคาล่าสุดที่ RPC คืนมา
function bestPrice(item) {
  const cheapest = num(item && item.cheapest);
  if (cheapest) return { value: cheapest, source: 'listing' };
  const median = num(item && item.median);
  if (median) return { value: median, source: 'median' };
  const last = num(item && item.last);
  if (last) return { value: last, source: 'last' };
  return { value: null, source: 'none' };
}

function currentPrice(item) {
  return bestPrice(item).value;
}

function hasListings() {
  for (const item of state.items.values()) {
    if (item.cheapest || item.forSale || item.listings) return true;
  }
  return false;
}

function isHit(item) {
  const row = watchOf(item && item.key);
  if (!row || !row.target) return false;
  const price = currentPrice(item);
  return price != null && price <= row.target;
}

function ownedOf(key) {
  return state.inventory.find((row) => row.key === key) || null;
}

function dealRows() {
  const rows = [];
  for (const item of state.items.values()) {
    const diff = discountOf(item);
    if (diff != null && diff >= 12 && (item.listings || item.forSale)) rows.push({ item, diff });
  }
  rows.sort((a, b) => b.diff - a.diff);
  return rows;
}

function iconFor(item) {
  return (item && state.icons.get(item.key)) || '';
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function mergeItems(snapshot) {
  const map = new Map();
  // เก็บราคาที่ดึงสดไว้กับไอเทมเดิม — snapshot ใหม่จากเกมไม่มีราคาของไอเทมที่ตลาดไม่ได้โหลด
  const old = state.items instanceof Map ? state.items : new Map();
  const seed = (key) => (old.get(key) ? { ...old.get(key) } : {});
  for (const row of snapshot && Array.isArray(snapshot.catalog) ? snapshot.catalog : []) {
    if (!row || !row.key) continue;
    map.set(row.key, {
      ...seed(row.key),
      key: row.key,
      k: String(row.key).split(':')[0],
      id: String(row.key).split(':').slice(1).join(':'),
      name: row.name || row.key,
      kind: row.kind || '',
      catalog: true
    });
  }
  for (const item of snapshot && Array.isArray(snapshot.items) ? snapshot.items : []) {
    if (!item || !item.key) continue;
    const prev = { ...seed(item.key), ...(map.get(item.key) || {}) };
    map.set(item.key, {
      ...prev,
      ...item,
      name: item.name || prev.name || item.key,
      k: item.k || prev.k,
      id: item.id || prev.id
    });
  }
  for (const row of state.watch) {
    if (!map.has(row.key)) {
      map.set(row.key, {
        key: row.key,
        k: String(row.key).split(':')[0],
        id: String(row.key).split(':').slice(1).join(':'),
        name: row.name || row.key,
        watchOnly: true,
        missing: true
      });
    }
  }
  state.items = map;
  state.inventory = snapshot && Array.isArray(snapshot.inventory) ? snapshot.inventory.slice() : [];
}

function ownedRows() {
  const map = new Map();
  for (const row of state.inventory) {
    if (!row || !row.key) continue;
    const prev = map.get(row.key);
    if (prev) {
      prev.n += num(row.n) || 0;
      continue;
    }
    map.set(row.key, {
      key: row.key,
      name: row.name || row.key,
      k: row.k,
      id: row.id,
      n: num(row.n) || 0,
      npc: num(row.npc) || 0
    });
  }
  const rows = [];
  for (const own of map.values()) {
    const item = state.items.get(own.key) || {
      key: own.key,
      k: own.k,
      id: own.id,
      name: own.name,
      missing: true
    };
    const unit = currentPrice(item) ?? (own.npc || null);
    rows.push({ item, own, unit, total: unit != null ? unit * own.n : null });
  }
  rows.sort((a, b) => (b.total == null ? -Infinity : b.total) - (a.total == null ? -Infinity : a.total));
  return rows;
}

function setBadge(element, count) {
  if (!element) return;
  element.hidden = !count;
  element.textContent = count ? fmt(count) : '';
}

function setStatus() {
  const snapshot = state.snapshot;
  const parts = [];
  if (snapshot && snapshot.ok) {
    parts.push(snapshot.total ? `ตลาด ${fmt(snapshot.total)} รายการ` : 'ตลาดยังไม่ถูกอ่าน — เปิดตลาดในเกมเพื่อดูประกาศขาย');
    if (snapshot.slotName) parts.push(snapshot.slotName);
  } else {
    parts.push('ยังต่อเกมไม่ได้');
  }
  parts.push(`ไอเทม ${fmt(state.items.size)}`);
  if (state.inventory.length) parts.push(`ในกระเป๋า ${fmt(state.inventory.length)}`);
  els.status.textContent = parts.join(' · ');
  els.live.hidden = !state.live;
}

function setUpdated() {
  const snapshot = state.snapshot;
  const when = formatClock(snapshot && snapshot.at);
  if (!when) {
    els.updated.textContent = '';
    return;
  }
  const prices = Array.from(state.priceAt.values()).sort((a, b) => b - a)[0];
  els.updated.textContent = `อ่านล่าสุด ${formatClock(prices || snapshot.at)}${snapshot && snapshot.stale ? ' (ตลาดปิดอยู่)' : ''}`;
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

function matchesQuery(item, query) {
  if (!query) return true;
  const haystack = [item.name, item.key, kindText(item)].join(' ').toLowerCase();
  return haystack.includes(query);
}

function matchCategory(item) {
  if (state.cat !== 'all' && categoryOf(item) !== state.cat) return false;
  if (state.cat === 'equip' && state.sub !== 'all' && subOf(item) !== state.sub) return false;
  return true;
}

function byName(a, b) {
  return String(a.item.name || '').localeCompare(String(b.item.name || ''), 'th');
}

function sortRows(rows) {
  const value = (row, pick) => {
    const n = num(pick(row.item, row));
    return n == null ? -Infinity : n;
  };
  switch (state.sort) {
    case 'sales':
      rows.sort((a, b) => value(b, (x) => x.sales) - value(a, (x) => x.sales) || byName(a, b));
      break;
    case 'price-asc':
      // ไอเทมที่ยังไม่มีราคาต้องไปท้าย ไม่ใช่ขึ้นหัวลิสต์
      rows.sort((a, b) => {
        const pa = bestPrice(a.item).value;
        const pb = bestPrice(b.item).value;
        return (pa == null ? Infinity : pa) - (pb == null ? Infinity : pb) || byName(a, b);
      });
      break;
    case 'price-desc':
      rows.sort((a, b) => {
        const pa = bestPrice(a.item).value;
        const pb = bestPrice(b.item).value;
        return (pb == null ? -Infinity : pb) - (pa == null ? -Infinity : pa) || byName(a, b);
      });
      break;
    case 'name':
      rows.sort(byName);
      break;
    case 'discount':
    default:
      rows.sort((a, b) => {
        const da = a.diff != null ? a.diff : discountOf(a.item);
        const db = b.diff != null ? b.diff : discountOf(b.item);
        return (db == null ? -Infinity : db) - (da == null ? -Infinity : da) || byName(a, b);
      });
  }
  return rows;
}

function visibleRows() {
  const query = state.query.trim().toLowerCase();
  if (state.view === 'mine') {
    return ownedRows().filter((row) => matchesQuery(row.item, query) && matchCategory(row.item));
  }
  if (state.view === 'deals') {
    return sortRows(dealRows().filter((row) => matchesQuery(row.item, query) && matchCategory(row.item)));
  }
  let items = Array.from(state.items.values());
  if (state.view === 'watch') {
    const keys = new Set(state.watch.map((row) => row.key));
    items = items.filter((item) => keys.has(item.key));
  }
  const rows = items
    .filter((item) => matchesQuery(item, query) && matchCategory(item))
    .map((item) => ({ item }));
  return sortRows(rows);
}

function paintIconTile(span, item) {
  if (!span) return;
  const url = iconFor(item);
  if (url) {
    if (span.dataset.icon === url) return;
    span.dataset.icon = url;
    span.textContent = '';
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.addEventListener('error', () => {
      span.textContent = String(item.name || '?').slice(0, 1);
    });
    span.append(img);
    return;
  }
  if (!span.textContent && !span.dataset.icon) span.textContent = String(item.name || '?').slice(0, 1);
}

function iconTile(item, className) {
  const span = document.createElement('span');
  span.className = className;
  paintIconTile(span, item);
  return span;
}

function renderList() {
  const rows = visibleRows();
  const limit = 400;
  const shown = state.view === 'mine' ? rows : rows.slice(0, limit);
  els.list.textContent = '';

  const fragment = document.createDocumentFragment();
  for (const row of shown) {
    const item = row.item;
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pb-row';
    button.dataset.key = item.key;
    if (item.key === state.selected) button.classList.add('selected');
    if (isHit(item)) button.classList.add('hit');
    button.title = item.name;

    const tile = iconTile(item, 'pb-row-icon');

    const main = document.createElement('span');
    main.className = 'pb-row-main';
    const name = document.createElement('span');
    name.className = 'pb-row-name';
    name.textContent = item.name;
    const meta = document.createElement('span');
    meta.className = 'pb-row-meta';
    const metaParts = [kindText(item)];
    if (state.view === 'mine' && row.own) {
      metaParts.unshift(`มี ${fmt(row.own.n)} ชิ้น`);
      if (row.unit != null) metaParts.push(`ชิ้นละ ${fmt(row.unit)}`);
    } else {
      if (item.sales) metaParts.push(`ขาย ${fmt(item.sales)}`);
      if (item.listings) metaParts.push(`${fmt(item.listings)} ประกาศ`);
    }
    if (state.view === 'deals' && row.diff != null) metaParts.push(`ถูกกว่ากลาง ${Math.round(row.diff)}%`);
    if (item.missing && !currentPrice(item)) metaParts.push('ยังไม่มีราคา');
    meta.textContent = metaParts.filter(Boolean).join(' · ');
    main.append(name, meta);

    const price = document.createElement('span');
    price.className = 'pb-row-price';
    const best = document.createElement('b');
    const delta = document.createElement('small');
    if (state.view === 'mine') {
      best.textContent = fmt(row.total);
      delta.textContent = row.total == null ? 'ยังไม่มีราคากลาง' : 'มูลค่ารวม';
    } else {
      const q = bestPrice(item);
      best.textContent = fmt(q.value);
      if (q.source === 'listing') {
        const diff = discountOf(item);
        if (diff == null || Math.abs(diff) < 0.5) {
          delta.textContent = 'เท่าราคากลาง';
        } else if (diff > 0) {
          delta.textContent = `ถูกกว่า ${Math.round(diff)}%`;
          delta.classList.add('good');
        } else {
          delta.textContent = `แพงกว่า ${Math.round(Math.abs(diff))}%`;
          delta.classList.add('bad');
        }
        button.title = `${item.name} · ถูกสุด ${fmt(q.value)}`;
      } else if (q.source === 'median') {
        delta.textContent = 'ราคากลาง';
        button.title = `${item.name} · ราคากลาง ${fmt(q.value)} (ยังไม่มีประกาศขาย)`;
      } else if (q.source === 'last') {
        delta.textContent = 'ขายล่าสุด';
        button.title = `${item.name} · ขายล่าสุด ${fmt(q.value)}`;
      } else {
        delta.textContent = 'ยังไม่มีราคา';
      }
    }
    price.append(best, delta);

    button.append(tile, main, price);
    button.addEventListener('click', () => selectItem(item.key));
    li.append(button);
    fragment.append(li);
  }
  els.list.append(fragment);

  const hasRows = state.view === 'mine' ? state.inventory.length > 0 : state.items.size > 0;
  els.empty.hidden = hasRows && rows.length > 0;
  if (!els.empty.hidden) {
    const noGame = !(state.snapshot && state.snapshot.ok) && !state.live;
    if (noGame) {
      els.emptyTitle.textContent = 'ยังอ่านเกมไม่ได้';
      els.emptyText.textContent = 'เปิดเกม NightCamp และเข้าเซิร์ฟก่อน แล้วกด “รีเฟรช” — สมุดราคาจะดึงราคาให้เองโดยไม่ต้องเปิดตลาดในเกม';
    } else if (!hasRows) {
      els.emptyTitle.textContent = 'ยังไม่มีไอเทมให้แสดง';
      els.emptyText.textContent = 'กด “รีเฟรช” อีกครั้ง หรือพิมพ์ชื่อไอเทมเพื่อค้นหา';
    } else if (state.view === 'deals') {
      els.emptyTitle.textContent = 'ยังไม่พบดีลในรอบนี้';
      els.emptyText.textContent = hasListings()
        ? 'ดีล = ไอเทมที่มีของขายและถูกกว่าราคากลางตั้งแต่ 12% ขึ้นไป'
        : 'ดีลต้องมีประกาศขายในตลาด — เปิดตลาดในเกมหนึ่งครั้งแล้วกด “รีเฟรช”';
    } else {
      els.emptyTitle.textContent = 'ไม่พบไอเทมที่ตรงกับตัวกรอง';
      els.emptyText.textContent = 'ลองเปลี่ยนประเภทหรือล้างช่องค้นหา';
    }
  }

  if (rows.length > limit) {
    els.listNote.hidden = false;
    els.listNote.textContent = `แสดง ${limit} จาก ${fmt(rows.length)} รายการ — พิมพ์คำค้นเพื่อแคบลง`;
  } else if (state.view === 'mine' && rows.length) {
    els.listNote.hidden = false;
    els.listNote.textContent = `ไอเทมในกระเป๋า ${fmt(rows.length)} ชนิด · เรียงตามมูลค่ารวม`;
  } else if (state.view === 'watch' && rows.length) {
    els.listNote.hidden = false;
    els.listNote.textContent = `ไอเทมที่เฝ้าราคา ${fmt(rows.length)} รายการ`;
  } else {
    els.listNote.hidden = true;
    els.listNote.textContent = '';
  }

  setBadge(els.mineBadge, new Set(state.inventory.map((row) => row.key)).size);
  setBadge(els.dealsBadge, dealRows().length);
  setBadge(els.watchBadge, state.watch.length);
  ensureIcons(shown.map((row) => row.item));
}

/* ------------------------------------------------------------------ */
/* Detail                                                              */
/* ------------------------------------------------------------------ */

function statCard(label, value, tone) {
  const box = document.createElement('div');
  box.className = 'pb-stat';
  const span = document.createElement('span');
  span.textContent = label;
  const b = document.createElement('b');
  b.textContent = value;
  if (tone) b.classList.add(tone);
  box.append(span, b);
  return box;
}

function renderStats(item) {
  const q = bestPrice(item);
  const diff = discountOf(item);
  els.dStats.textContent = '';
  els.dStats.append(
    statCard('ราคากลาง', fmt(item.median), ''),
    statCard('ถูกสุดตอนนี้', q.source === 'listing' ? fmt(q.value) : 'ไม่มีประกาศ', q.source === 'listing' ? 'good' : ''),
    statCard('ต่ำสุด / สูงสุด', `${fmt(item.low)} / ${fmt(item.high)}`),
    statCard('ขาย 24 ชม.', fmt(item.sales), 'amber'),
    statCard('ประกาศ · ร้าน', `${fmt(item.listings)} · ${fmt(item.sellers)}`),
    statCard('ชิ้นวางขาย', fmt(item.forSale)),
    statCard('เทียบราคากลาง', diff == null ? '—' : `${diff > 0 ? '−' : '+'}${Math.round(Math.abs(diff))}%`, diff != null && diff > 0 ? 'good' : diff != null ? 'bad' : ''),
    statCard('ราคาล่าสุด', item.last == null ? '—' : `${fmt(item.last)}${item.lastAt ? ` · ${formatClock(item.lastAt)}` : ''}`)
  );
  if (els.priceHint) {
    els.priceHint.hidden = q.source !== 'median' && q.source !== 'last';
    els.priceHint.textContent = q.source === 'median'
      ? 'ยังไม่เห็นประกาศขายของไอเทมนี้ — ตัวเลขที่เห็นคือราคากลาง เปิดตลาดในเกมหนึ่งครั้งเพื่ออ่านราคาถูกสุดจริง'
      : 'ยังไม่เห็นประกาศขายของไอเทมนี้ — ตัวเลขที่เห็นคือราคาซื้อขายครั้งล่าสุด เปิดตลาดในเกมหนึ่งครั้งเพื่ออ่านราคาถูกสุดจริง';
  }
}

function renderDetail() {
  const item = state.items.get(state.selected);
  if (!item) {
    els.detailEmpty.hidden = false;
    els.detailBody.hidden = true;
    return;
  }
  els.detailEmpty.hidden = true;
  els.detailBody.hidden = false;

  els.dName.textContent = item.name;
  const kindParts = [kindText(item)];
  if (item.grade != null) kindParts.push(`เกรด ${fmt(item.grade)}`);
  if (item.sellers) kindParts.push(`${fmt(item.sellers)} ร้าน`);
  if (item.hot) kindParts.push('ขายดี 24 ชม.');
  els.dKind.textContent = kindParts.filter(Boolean).join(' · ');
  const freshIcon = iconTile(item, 'pb-detail-icon');
  freshIcon.id = 'd-icon';
  els.dIcon.replaceWith(freshIcon);
  els.dIcon = freshIcon;

  const own = ownedOf(item.key);
  els.ownedBox.hidden = !own || !own.n;
  if (own && own.n) {
    const unit = currentPrice(item);
    const total = unit != null ? unit * own.n : null;
    els.ownedText.textContent = `ในกระเป๋า ${fmt(own.n)} ชิ้น · มูลค่าตามราคาตลาด ${fmt(total)}${unit != null ? ` (ชิ้นละ ${fmt(unit)})` : ''} · มูลค่าขาย NPC ${fmt((own.npc || 0) * own.n)}`;
  }

  const watched = watchOf(item.key);
  els.watchToggle.textContent = watched ? 'เลิกเฝ้า' : 'เฝ้าราคา';
  els.watchToggle.classList.toggle('active', Boolean(watched));
  els.watchBox.hidden = !watched;
  // ไม่เขียนทับค่าที่ผู้ใช้กำลังพิมพ์อยู่ (auto refresh เรียก renderDetail ทุก 30 วิ)
  if (document.activeElement !== els.dTarget) {
    els.dTarget.value = watched && watched.target ? String(watched.target) : '';
  }

  renderStats(item);

  if (watched) {
    const target = watched.target;
    const price = currentPrice(item);
    if (!target) {
      els.dTargetState.textContent = 'ยังไม่ได้ตั้งเป้า';
      els.dTargetState.className = 'pb-watch-state';
    } else if (price == null) {
      els.dTargetState.textContent = `เป้า ${fmt(target)} · ยังไม่มีราคา`;
      els.dTargetState.className = 'pb-watch-state';
    } else if (price <= target) {
      els.dTargetState.textContent = `ถึงเป้าแล้ว (${fmt(price)})`;
      els.dTargetState.className = 'pb-watch-state good';
    } else {
      els.dTargetState.textContent = `สูงกว่าเป้า ${Math.round(((price - target) / target) * 100)}%`;
      els.dTargetState.className = 'pb-watch-state bad';
    }
  }

  renderChart(item);
  renderListings(item);
  renderSales(item);
  loadWiki(item);
  ensureIcons([item]);
  loadSales(item);
}

function chartBuckets(item) {
  const snapshot = state.snapshot;
  const chart = snapshot && snapshot.charts ? snapshot.charts[item.key] : null;
  if (chart && Array.isArray(chart.buckets)) {
    const buckets = chart.buckets.filter((bucket) => num(bucket.avg) != null);
    if (buckets.length >= 2) return { buckets: buckets.map((b) => ({ t: num(b.t) || 0, avg: num(b.avg), n: num(b.n) || 0 })), range: chart.range || '' };
  }
  const sales = state.sales.get(item.key);
  if (!Array.isArray(sales) || sales.length < 2) return null;
  const rows = sales.filter((row) => num(row.price) != null && num(row.at) != null).slice().sort((a, b) => a.at - b.at);
  if (rows.length < 2) return null;
  const span = rows[rows.length - 1].at - rows[0].at;
  const step = span <= 12 * 3600 * 1000 ? 1800 * 1000 : span <= 3 * 86400 * 1000 ? 3 * 3600 * 1000 : 86400 * 1000;
  const map = new Map();
  for (const row of rows) {
    const bucket = Math.floor(row.at / step) * step;
    const entry = map.get(bucket) || { t: bucket, sum: 0, weight: 0, n: 0 };
    const weight = Math.max(1, num(row.n) || 1);
    entry.sum += Number(row.price) * weight;
    entry.weight += weight;
    entry.n += num(row.n) || 1;
    map.set(bucket, entry);
  }
  const buckets = Array.from(map.values())
    .sort((a, b) => a.t - b.t)
    .map((entry) => ({ t: entry.t, avg: entry.sum / entry.weight, n: entry.n }));
  return buckets.length >= 2 ? { buckets, range: 'จากยอดขายล่าสุด' } : null;
}

function renderChart(item) {
  els.chart.textContent = '';
  els.chartRange.textContent = '';
  const data = chartBuckets(item);
  if (!data) {
    els.chartNote.textContent = 'ยังมีข้อมูลขายไม่พอสำหรับกราฟ — กดรีเฟรชหรือเลือกไอเทมที่มีคนขาย';
    return;
  }

  const { buckets } = data;
  els.chartRange.textContent = data.range ? `· ${data.range}` : '';

  const width = 320;
  const height = 120;
  const padX = 8;
  const padY = 12;
  const values = buckets.map((bucket) => Number(bucket.avg));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const xAt = (index) => padX + (index * (width - padX * 2)) / Math.max(1, buckets.length - 1);
  const yAt = (value) => height - padY - ((value - min) / span) * (height - padY * 2);

  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `กราฟราคาเฉลี่ย ${buckets.length} ช่วง`);

  const points = buckets.map((bucket, index) => `${xAt(index).toFixed(1)},${yAt(Number(bucket.avg)).toFixed(1)}`);
  const area = document.createElementNS(svgNs, 'path');
  area.setAttribute('d', `M ${padX},${height - padY} L ${points.join(' L ')} L ${width - padX},${height - padY} Z`);
  area.setAttribute('fill', 'rgba(220, 174, 99, 0.13)');
  svg.append(area);

  const line = document.createElementNS(svgNs, 'polyline');
  line.setAttribute('points', points.join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', '#dcae63');
  line.setAttribute('stroke-width', '1.6');
  line.setAttribute('stroke-linejoin', 'round');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(line);

  const end = points[points.length - 1].split(',');
  const dot = document.createElementNS(svgNs, 'circle');
  dot.setAttribute('cx', end[0]);
  dot.setAttribute('cy', end[1]);
  dot.setAttribute('r', '2.6');
  dot.setAttribute('fill', '#dcae63');
  svg.append(dot);

  const label = (text, x, y, anchor) => {
    const node = document.createElementNS(svgNs, 'text');
    node.setAttribute('x', String(x));
    node.setAttribute('y', String(y));
    node.setAttribute('fill', '#a4937a');
    node.setAttribute('font-size', '8');
    node.setAttribute('text-anchor', anchor || 'start');
    node.textContent = text;
    svg.append(node);
  };
  label(fmt(Math.round(max)), padX, 9);
  label(fmt(Math.round(min)), padX, height - 3);

  els.chart.append(svg);
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  els.chartNote.textContent = `${formatShortDate(first.t)} – ${formatShortDate(last.t)} · ${fmt(buckets.length)} ช่วง · ${fmt(buckets.reduce((sum, bucket) => sum + (num(bucket.n) || 0), 0))} ชิ้น`;
}

function renderListings(item) {
  const all = state.snapshot && Array.isArray(state.snapshot.listings) ? state.snapshot.listings : [];
  const rows = all.filter((row) => row.key === item.key).slice(0, 40);
  const median = num(item.median);
  els.listings.textContent = '';
  els.listingsCount.textContent = rows.length ? `· ${fmt(rows.length)} รายการ` : '';
  els.listingsEmpty.hidden = rows.length > 0;
  for (const row of rows) {
    const li = document.createElement('li');
    li.className = 'pb-listing';
    if (median && num(row.price) != null && Number(row.price) <= median * 0.88) li.classList.add('cheap');
    const left = document.createElement('span');
    const seller = document.createElement('span');
    seller.className = 'seller';
    seller.textContent = row.seller || 'ไม่ทราบผู้ขาย';
    const meta = document.createElement('span');
    meta.className = 'meta';
    const metaParts = [];
    if (row.n) metaParts.push(`${fmt(row.n)} ชิ้น`);
    if (row.taxPct) metaParts.push(`ภาษี ${fmt(row.taxPct)}%`);
    if (row.expires) metaParts.push(`ถึง ${formatClock(row.expires)}`);
    if (median && num(row.price) != null) metaParts.push(`กลาง ${fmt(median)}`);
    meta.textContent = metaParts.join(' · ');
    left.append(seller, meta);
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = fmt(row.price);
    li.append(left, price);
    els.listings.append(li);
  }
}

function renderSales(item) {
  const rows = state.sales.get(item.key) || [];
  els.sales.textContent = '';
  els.salesCount.textContent = rows.length ? `· ${fmt(rows.length)} รายการ` : '';
  els.salesEmpty.hidden = rows.length > 0;
  const median = num(item.median);
  for (const row of rows.slice(0, 20)) {
    const li = document.createElement('li');
    li.className = 'pb-listing';
    if (median && num(row.price) != null && Number(row.price) <= median * 0.88) li.classList.add('cheap');
    const left = document.createElement('span');
    const label = document.createElement('span');
    label.className = 'seller';
    label.textContent = `${formatClock(row.at)} · ${formatShortDate(row.at)}`;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = row.n ? `${fmt(row.n)} ชิ้น` : '';
    left.append(label, meta);
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = fmt(row.price);
    li.append(left, price);
    els.sales.append(li);
  }
}

/* ------------------------------------------------------------------ */
/* Realtime prices + icons                                             */
/* ------------------------------------------------------------------ */

function applyPrices(prices) {
  if (!prices || typeof prices !== 'object') return { changed: 0, missing: 0 };
  let changed = 0;
  let missing = 0;
  for (const [key, price] of Object.entries(prices)) {
    if (!price || typeof price !== 'object') {
      // ตลาดไม่มีข้อมูลคีย์นี้ — พักไว้ก่อน ไม่ต้องถามซ้ำทุกรอบ
      state.missAt.set(key, Date.now());
      missing += 1;
      continue;
    }
    let item = state.items.get(key);
    if (!item) {
      item = {
        key,
        k: String(key).split(':')[0],
        id: String(key).split(':').slice(1).join(':'),
        name: key,
        missing: true
      };
      state.items.set(key, item);
    }
    item.median = num(price.median) ?? item.median;
    item.low = num(price.low) ?? item.low;
    item.high = num(price.high) ?? item.high;
    item.last = num(price.last) ?? item.last;
    item.lastAt = num(price.lastAt) || item.lastAt || 0;
    item.sales = num(price.sales) ?? item.sales;
    item.pieces = num(price.pieces) ?? item.pieces;
    state.priceAt.set(key, Date.now());
    state.missAt.delete(key);
    changed += 1;
  }
  if (changed) state.live = true;
  return { changed, missing };
}

// คิวเดี่ยว: คำขอระหว่างกำลังดึงจะถูกต่อท้ายรอบปัจจุบัน ไม่ถูกทิ้ง
function requestPrices(keys) {
  for (const key of keys) {
    if (key) state.pending.add(key);
  }
  return pumpPrices();
}

async function pumpPrices() {
  if (state.fetching) return 0;
  state.fetching = true;
  let changed = 0;
  try {
    while (state.pending.size) {
      const batch = Array.from(state.pending).slice(0, 80);
      for (const key of batch) state.pending.delete(key);
      try {
        const result = await api.prices(batch);
        if (result && result.ok) {
          changed += applyPrices(result.prices).changed;
          if (result.slotName) {
            state.snapshot = state.snapshot || {};
            state.snapshot.slotName = result.slotName;
          }
        }
      } catch {
        /* รอบนี้ดึงไม่ได้ */
      }
      if (state.pending.size) {
        els.status.textContent = `กำลังดึงราคา… เหลืออีก ${fmt(state.pending.size)} รายการ`;
      }
    }
  } finally {
    state.fetching = false;
  }
  setStatus();
  if (changed) {
    setUpdated();
    renderList();
    renderDetail();
  }
  return changed;
}

let backfillTimer = null;

// เติมราคาให้แถวที่เหลือหลังรอบหลักเสร็จ แบบไม่บล็อกปุ่มรีเฟรช
function scheduleBackfill() {
  clearTimeout(backfillTimer);
  backfillTimer = setTimeout(async () => {
    if (document.hidden) return;
    const now = Date.now();
    const keys = visibleRows()
      .slice(60, 320)
      .map((row) => row.item.key)
      .filter((key) => {
        if (!key || state.priceAt.get(key)) return false;
        const miss = state.missAt.get(key) || 0;
        return !(miss && now - miss < MISS_TTL_MS);
      });
    if (!keys.length) return;
    const changed = await requestPrices(keys.slice(0, 60));
    // ถ้าดึงไม่ได้เลย หยุด ไม่งั้นจะวนขอซ้ำไม่สิ้นสุด
    if (changed) scheduleBackfill();
  }, 1400);
}

function keysNeedingPrices() {
  const keys = [];
  const now = Date.now();
  const add = (key) => {
    if (!key) return;
    if (now - (state.priceAt.get(key) || 0) <= PRICE_TTL_MS) return;
    const miss = state.missAt.get(key) || 0;
    if (miss && now - miss < MISS_TTL_MS) return;
    keys.push(key);
  };
  add(state.selected);
  for (const row of state.inventory) add(row.key);
  for (const row of state.watch) add(row.key);
  // เฉพาะแถวหัวลิสต์ที่มองเห็น — ลดจำนวน RPC ต่อรอบไม่ให้หน้าค้าง
  for (const row of visibleRows().slice(0, 60)) add(row.item.key);
  return Array.from(new Set(keys)).slice(0, 120);
}

function paintIcons() {
  for (const row of document.querySelectorAll('.pb-row')) {
    const key = row.dataset.key;
    if (!key) continue;
    const tile = row.querySelector('.pb-row-icon');
    const item = state.items.get(key);
    if (tile && item) paintIconTile(tile, item);
  }
  const item = state.items.get(state.selected);
  if (item && els.dIcon) paintIconTile(els.dIcon, item);
}

async function ensureIcons(items) {
  const want = [];
  for (const item of items) {
    if (!item || !item.key || state.icons.has(item.key) || state.iconPending.has(item.key)) continue;
    state.iconPending.add(item.key);
    want.push(item.key);
  }
  for (let i = 0; i < want.length; i += 50) {
    const chunk = want.slice(i, i + 50);
    if (!chunk.length) continue;
    try {
      const result = await api.icons(chunk);
      if (result && result.ok && result.icons) {
        let got = 0;
        for (const [key, url] of Object.entries(result.icons)) {
          if (url) {
            state.icons.set(key, url);
            got += 1;
          }
        }
        if (got) paintIcons();
      }
    } catch {
      /* ไม่มีไอคอนก็ใช้ตัวอักษรแทน */
    } finally {
      for (const key of chunk) state.iconPending.delete(key);
    }
  }
  // สไปรท์บางชุดโหลดช้า: ลองใหม่ไม่กี่รอบจนกว่าจะครบ
  const retry = items.filter((item) => item && item.key && !state.icons.has(item.key)
    && (state.iconTries.get(item.key) || 0) < 3);
  if (retry.length) {
    for (const item of retry) state.iconTries.set(item.key, (state.iconTries.get(item.key) || 0) + 1);
    setTimeout(() => ensureIcons(retry), 2600);
  }
}

async function loadSales(item) {
  if (!item || !item.key) return;
  const at = state.salesAt.get(item.key) || 0;
  if (Date.now() - at < SALES_TTL_MS) return;
  state.salesAt.set(item.key, Date.now());
  try {
    const result = await api.sales(item.key);
    if (result && result.ok && Array.isArray(result.sales)) {
      state.sales.set(item.key, result.sales);
      if (state.selected === item.key) {
        renderChart(item);
        renderSales(item);
        renderDetailStatsOnly(item);
      }
    }
  } catch {
    /* ไม่มียอดขาย */
  }
}

function renderDetailStatsOnly(item) {
  if (state.items.get(state.selected) !== item) return;
  renderStats(item);
}

/* ------------------------------------------------------------------ */
/* Wiki (สกิลเสริม/พาสซีฟ)                                             */
/* ------------------------------------------------------------------ */

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wikiDoc(data) {
  const base = /^https:\/\/play\.nightcamp\.app\/wiki\//i.test(String(data.url || '')) ? data.url.split('#')[0] : 'https://play.nightcamp.app/wiki/';
  const links = []
    .concat(Array.isArray(data.styles) ? data.styles : [])
    .concat(Array.isArray(data.fonts) ? data.fonts : [])
    .filter((href) => /^https:\/\/(play\.nightcamp\.app|fonts\.googleapis\.com|fonts\.gstatic\.com)\//i.test(String(href)))
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`)
    .join('');
  return `<!doctype html><html lang="th"><head><meta charset="utf-8"><base href="${escapeHtml(base)}">
<style>
  html,body{margin:0;padding:0;background:transparent;color:#e9eef7;font:13px/1.55 "Segoe UI","Leelawadee UI","Noto Sans Thai",sans-serif}
  img{max-width:100%;height:auto}
  table{border-collapse:collapse;max-width:100%}
  td,th{padding:3px 6px;border-bottom:1px solid #3a3226;vertical-align:top}
  h1,h2,h3,h4{color:#f5e6c4;margin:.6em 0 .3em;font-size:1.05em}
  p{margin:.4em 0}
  a{color:#e8c27c;text-decoration:none}
  .sec,.panel,#panel,#mat,#piece{background:transparent!important;border-color:#3a3226!important}
</style>${links}</head><body>${data.html || ''}</body></html>`;
}

function showWikiNote(text) {
  els.wikiFrame.hidden = true;
  els.wikiFrame.removeAttribute('srcdoc');
  els.wikiNote.hidden = false;
  els.wikiNote.textContent = text;
}

function applyWiki(data) {
  if (!data || !data.ok || !data.html) {
    const reason = data && data.reason === 'not-found'
      ? 'วิกิยังไม่มีหน้ารายละเอียดของไอเทมนี้'
      : data && data.reason === 'timeout'
        ? 'วิกิใช้เวลานานเกินไป — ลองเลือกไอเทมอีกครั้ง'
        : 'วิกิยังไม่มีหน้ารายละเอียดของไอเทมนี้ (หรือโหลดไม่สำเร็จ)';
    showWikiNote(reason);
    return;
  }
  els.wikiNote.hidden = true;
  els.wikiNote.textContent = '';
  els.wikiFrame.hidden = false;
  els.wikiFrame.srcdoc = wikiDoc(data);
}

async function loadWiki(item) {
  const seq = ++state.wikiSeq;
  const cached = state.wiki.get(item.key);
  if (cached) {
    applyWiki(cached);
    return;
  }
  showWikiNote('กำลังโหลดรายละเอียดจากวิกิ…');
  try {
    const data = await Promise.race([
      api.wiki({ key: item.key, name: item.name, id: item.id, kindKey: item.k, kindText: item.kind }),
      new Promise((resolve) => setTimeout(() => resolve({ ok: false, reason: 'timeout' }), 30000))
    ]);
    if (seq !== state.wikiSeq) return;
    state.wiki.set(item.key, data);
    applyWiki(data);
  } catch (error) {
    if (seq !== state.wikiSeq) return;
    showWikiNote(`โหลดรายละเอียดจากวิกิไม่สำเร็จ: ${String((error && error.message) || error)}`);
  }
}

/* ------------------------------------------------------------------ */
/* Selection + watchlist                                               */
/* ------------------------------------------------------------------ */

function selectItem(key) {
  state.selected = key;
  renderList();
  renderDetail();
  // จอครึ่งเดียว: เปิดรายละเอียดเป็นแผงเต็มพื้นที่ พร้อมปุ่มกลับ
  try {
    if (window.matchMedia('(max-width: 1000px)').matches) document.body.classList.add('pb-show-detail');
  } catch { /* ไม่รองรับ matchMedia */ }
  savePrefs();
  requestPrices([key]);
}

async function persistWatch() {
  try {
    const saved = await api.watchSet(state.watch.map((row) => ({
      key: row.key,
      name: row.name,
      kind: row.kind,
      target: row.target,
      addedAt: row.addedAt
    })));
    if (saved && Array.isArray(saved.watch)) state.watch = saved.watch;
  } catch {
    /* เก็บในหน่วยความจำต่อได้ */
  }
}

async function toggleWatch() {
  const item = state.items.get(state.selected);
  if (!item) return;
  const existing = watchOf(item.key);
  if (existing) {
    state.watch = state.watch.filter((row) => row.key !== item.key);
  } else {
    state.watch = [
      ...state.watch,
      { key: item.key, name: item.name, kind: kindText(item), target: 0, addedAt: Date.now() }
    ];
  }
  await persistWatch();
  renderList();
  renderDetail();
  requestPrices([item.key]);
}

async function updateTarget(value) {
  const item = state.items.get(state.selected);
  if (!item) return;
  const row = watchOf(item.key);
  if (!row) return;
  row.target = Math.max(0, Math.round(Number(String(value).replace(/[^\d]/g, '')) || 0));
  await persistWatch();
  renderDetail();
  renderList();
}

/* ------------------------------------------------------------------ */
/* Alerts                                                              */
/* ------------------------------------------------------------------ */

function showAlert(messages) {
  if (!messages.length) return;
  els.alertText.textContent = messages.join(' · ');
  els.alert.hidden = false;
}

function checkAlerts(prevItems, snapshot) {
  if (!snapshot || !snapshot.ok) return;
  const messages = [];
  for (const row of state.watch) {
    const item = state.items.get(row.key);
    if (!item) continue;
    const price = currentPrice(item);
    if (price == null) continue;
    const prev = prevItems.get(row.key);
    if (row.target && price <= row.target) {
      const id = `target:${row.key}:${price}`;
      if (state.alerted.has(id)) continue;
      state.alerted.add(id);
      messages.push(`${item.name} ถึงเป้า ${fmt(row.target)} (ถูกสุด ${fmt(price)})`);
    } else if (item.listings > 0 && (!prev || !prev.listings)) {
      const id = `new:${row.key}:${item.listings}`;
      if (state.alerted.has(id)) continue;
      state.alerted.add(id);
      messages.push(`${item.name} มีคนลงขายแล้ว ${fmt(item.listings)} ประกาศ (ถูกสุด ${fmt(item.cheapest)})`);
    }
  }
  if (!messages.length) return;
  showAlert(messages.slice(0, 3));
  for (const message of messages.slice(0, 4)) api.notify('สมุดราคาตลาด', message);
}

/* ------------------------------------------------------------------ */
/* Refresh loop                                                        */
/* ------------------------------------------------------------------ */

async function refresh() {
  if (state.loading) return;
  state.loading = true;
  els.refresh.disabled = true;
  els.status.textContent = 'กำลังอ่านข้อมูลจากเกม…';
  const prevItems = state.items;
  try {
    const snapshot = await api.snapshot();
    state.snapshot = snapshot && typeof snapshot === 'object' ? snapshot : { ok: false, reason: 'closed' };
    mergeItems(state.snapshot);
    setStatus();
    setUpdated();
    renderList();
    renderDetail();
    const keys = keysNeedingPrices();
    if (keys.length) {
      els.status.textContent = 'กำลังดึงราคาเรียลไทม์จากเกม…';
      await requestPrices(keys);
    }
    // ตรวจแจ้งเตือนหลังได้ราคาของรอบนี้แล้ว (เดิมช้าไปหนึ่งรอบ)
    checkAlerts(prevItems, state.snapshot);
    scheduleBackfill();
  } catch (error) {
    els.status.textContent = `อ่านข้อมูลไม่สำเร็จ: ${String((error && error.message) || error)}`;
  } finally {
    state.loading = false;
    els.refresh.disabled = false;
    setStatus();
  }
}

function setAuto(enabled) {
  state.auto = Boolean(enabled);
  els.auto.checked = state.auto;
  clearInterval(state.timer);
  state.timer = null;
  if (state.auto) {
    state.timer = setInterval(() => {
      if (!state.loading) refresh();
    }, 30000);
  }
  try {
    localStorage.setItem('nightcamp-pricebook-auto', state.auto ? '1' : '0');
  } catch {
    /* จำค่าไม่ได้ก็ไม่เป็นไร */
  }
}

/* ------------------------------------------------------------------ */
/* Preferences + tab semantics                                         */
/* ------------------------------------------------------------------ */

const PREF_KEY = 'nightcamp-pricebook-prefs';

function savePrefs() {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({
      sort: state.sort,
      cat: state.cat,
      sub: state.sub,
      view: state.view,
      selected: state.selected
    }));
  } catch {
    /* จำค่าไม่ได้ก็ไม่เป็นไร */
  }
}

function loadPrefs() {
  let prefs = null;
  try {
    prefs = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
  } catch {
    prefs = null;
  }
  if (!prefs || typeof prefs !== 'object') return;
  if (['sales', 'discount', 'price-asc', 'price-desc', 'name'].includes(prefs.sort)) state.sort = prefs.sort;
  if (els.catButtons.some((button) => button.dataset.cat === prefs.cat)) state.cat = prefs.cat;
  if (els.subButtons.some((button) => button.dataset.sub === prefs.sub)) state.sub = prefs.sub;
  if (els.views.some((button) => button.dataset.view === prefs.view)) state.view = prefs.view;
  if (typeof prefs.selected === 'string' && prefs.selected) state.selected = prefs.selected;
}

function syncTabs(buttons, key, active) {
  for (const button of buttons) {
    const on = button.dataset[key] === active;
    button.classList.toggle('is-active', on);
    button.setAttribute('aria-selected', on ? 'true' : 'false');
    button.tabIndex = on ? 0 : -1;
  }
}

function wireArrowTabs(container, buttons) {
  if (!container) return;
  container.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const list = buttons.filter((button) => !button.disabled && !button.hidden);
    const at = list.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    const next = list[(at + (event.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
    next.focus();
    next.click();
  });
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

els.refresh.addEventListener('click', () => {
  // กดรีเฟรชเอง = ล้างการพักคีย์ที่ตลาดไม่ตอบ แล้วลองใหม่ทันที
  state.missAt.clear();
  refresh();
});

els.q.addEventListener('input', () => {
  state.query = els.q.value;
  renderList();
});

els.sort.addEventListener('change', () => {
  state.sort = els.sort.value;
  savePrefs();
  renderList();
});

els.auto.addEventListener('change', () => setAuto(els.auto.checked));

const detailBack = document.getElementById('detail-back');
if (detailBack) {
  detailBack.addEventListener('click', () => document.body.classList.remove('pb-show-detail'));
}

els.alertClose.addEventListener('click', () => {
  els.alert.hidden = true;
});

for (const button of els.views) {
  button.addEventListener('click', () => {
    state.view = button.dataset.view || 'market';
    syncTabs(els.views, 'view', state.view);
    if (state.view === 'watch' && !state.selected && state.watch[0]) state.selected = state.watch[0].key;
    if (state.view === 'mine' && !state.selected && state.inventory[0]) state.selected = state.inventory[0].key;
    savePrefs();
    renderList();
    if (state.selected) requestPrices([state.selected]);
  });
}

for (const button of els.catButtons) {
  button.addEventListener('click', () => {
    state.cat = button.dataset.cat || 'all';
    syncTabs(els.catButtons, 'cat', state.cat);
    els.subs.hidden = state.cat !== 'equip';
    state.sub = 'all';
    syncTabs(els.subButtons, 'sub', state.sub);
    savePrefs();
    renderList();
  });
}

for (const button of els.subButtons) {
  button.addEventListener('click', () => {
    state.sub = button.dataset.sub || 'all';
    syncTabs(els.subButtons, 'sub', state.sub);
    savePrefs();
    renderList();
  });
}

wireArrowTabs(document.querySelector('.pb-views'), els.views);
wireArrowTabs(els.cats, els.catButtons);
wireArrowTabs(els.subs, els.subButtons);

els.watchToggle.addEventListener('click', toggleWatch);
els.dTarget.addEventListener('change', () => updateTarget(els.dTarget.value));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('pb-show-detail')) {
    document.body.classList.remove('pb-show-detail');
    return;
  }
  if (event.key === '/' && document.activeElement !== els.q && !(document.activeElement instanceof HTMLInputElement)) {
    event.preventDefault();
    els.q.focus();
  }
});

(async function boot() {
  try {
    const saved = await api.watchGet();
    if (saved && Array.isArray(saved.watch)) state.watch = saved.watch;
  } catch {
    state.watch = [];
  }
  try {
    setAuto(localStorage.getItem('nightcamp-pricebook-auto') === '1');
  } catch {
    setAuto(false);
  }
  loadPrefs();
  els.sort.value = state.sort;
  syncTabs(els.views, 'view', state.view);
  syncTabs(els.catButtons, 'cat', state.cat);
  els.subs.hidden = state.cat !== 'equip';
  syncTabs(els.subButtons, 'sub', state.sub);
  await refresh();
  els.q.focus();
})();
