'use strict';

const api = window.marketApi;

const state = {
  snapshot: null,
  items: new Map(),
  inventory: [],
  watch: [],
  query: '',
  sort: 'discount',
  view: 'market',
  selected: '',
  loading: false,
  auto: false,
  timer: null,
  wiki: new Map(),
  wikiSeq: 0,
  alerted: new Set()
};

const els = {
  status: document.getElementById('status'),
  updated: document.getElementById('updated'),
  refresh: document.getElementById('refresh'),
  auto: document.getElementById('auto'),
  q: document.getElementById('q'),
  sort: document.getElementById('sort'),
  views: Array.from(document.querySelectorAll('.pb-view')),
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
  dName: document.getElementById('d-name'),
  dKind: document.getElementById('d-kind'),
  ownedBox: document.getElementById('owned-box'),
  ownedText: document.getElementById('owned-text'),
  watchToggle: document.getElementById('watch-toggle'),
  watchBox: document.getElementById('watch-box'),
  dTarget: document.getElementById('d-target'),
  dTargetState: document.getElementById('d-target-state'),
  dStats: document.getElementById('d-stats'),
  chart: document.getElementById('chart'),
  chartRange: document.getElementById('chart-range'),
  chartNote: document.getElementById('chart-note'),
  listings: document.getElementById('d-listings'),
  listingsCount: document.getElementById('listings-count'),
  listingsEmpty: document.getElementById('listings-empty'),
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
  const k = String(item.k || '').split(':')[0];
  return KIND_WORDS[k] || k || '';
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

function currentPrice(item) {
  return num(item && item.cheapest) ?? num(item && item.median) ?? num(item && item.last);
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
    if (!item.listings) continue;
    const diff = discountOf(item);
    if (diff != null && diff >= 12) rows.push({ item, diff });
  }
  rows.sort((a, b) => b.diff - a.diff);
  return rows;
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

function mergeItems(snapshot) {
  const map = new Map();
  for (const row of snapshot && Array.isArray(snapshot.catalog) ? snapshot.catalog : []) {
    if (!row || !row.key) continue;
    map.set(row.key, {
      key: row.key,
      k: String(row.key).split(':')[0],
      id: String(row.key).split(':').slice(1).join(':'),
      name: row.name || row.key,
      catalog: true
    });
  }
  for (const item of snapshot && Array.isArray(snapshot.items) ? snapshot.items : []) {
    if (!item || !item.key) continue;
    const prev = map.get(item.key) || {};
    map.set(item.key, {
      ...prev,
      ...item,
      name: item.name || prev.name || item.key,
      k: item.k || prev.k,
      id: item.id || prev.id
    });
  }
  for (const row of state.watch) {
    if (map.has(row.key)) continue;
    map.set(row.key, {
      key: row.key,
      k: String(row.key).split(':')[0],
      id: String(row.key).split(':').slice(1).join(':'),
      name: row.name || row.key,
      watchOnly: true,
      missing: true
    });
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
  if (!snapshot || !snapshot.ok) {
    els.status.textContent = 'ยังอ่านตลาดไม่ได้ — เปิดตลาดกลางในเกมก่อน แล้วกดรีเฟรช';
    return;
  }
  const parts = [];
  parts.push(snapshot.total ? `ตลาด ${fmt(snapshot.total)} รายการ` : 'ตลาดพร้อมอ่าน');
  parts.push(`ไอเทม ${fmt(state.items.size)}`);
  if (snapshot.inventory && snapshot.inventory.length) parts.push(`ในกระเป๋า ${fmt(snapshot.inventory.length)}`);
  if (snapshot.slotName) parts.push(snapshot.slotName);
  if (snapshot.stale) parts.push('ข้อมูลจากรอบก่อน');
  els.status.textContent = parts.join(' · ');
}

function setUpdated() {
  const snapshot = state.snapshot;
  if (!snapshot || !snapshot.ok) {
    els.updated.textContent = '';
    return;
  }
  const when = formatClock(snapshot.at);
  els.updated.textContent = when ? `อ่านล่าสุด ${when}${snapshot.stale ? ' (ตลาดปิดอยู่)' : ''}` : '';
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

function matchesQuery(item, query) {
  if (!query) return true;
  const haystack = [item.name, item.key, kindText(item)].join(' ').toLowerCase();
  return haystack.includes(query);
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
      rows.sort((a, b) => value(a, (x) => x.cheapest ?? x.median) - value(b, (x) => x.cheapest ?? x.median) || byName(a, b));
      break;
    case 'price-desc':
      rows.sort((a, b) => value(b, (x) => x.cheapest ?? x.median) - value(a, (x) => x.cheapest ?? x.median) || byName(a, b));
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
    return ownedRows().filter((row) => matchesQuery(row.item, query));
  }
  if (state.view === 'deals') {
    return sortRows(dealRows().filter((row) => matchesQuery(row.item, query)));
  }
  let items = Array.from(state.items.values());
  if (state.view === 'watch') {
    const keys = new Set(state.watch.map((row) => row.key));
    items = items.filter((item) => keys.has(item.key));
  }
  const rows = items.filter((item) => matchesQuery(item, query)).map((item) => ({ item }));
  return sortRows(rows);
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
    if (item.key === state.selected) button.classList.add('selected');
    if (isHit(item)) button.classList.add('hit');
    button.title = item.name;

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
    if (item.missing) metaParts.push('ยังไม่มีราคาในรอบนี้');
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
      best.textContent = fmt(item.cheapest ?? item.median ?? item.last);
      const diff = discountOf(item);
      if (diff == null) {
        delta.textContent = item.median ? `กลาง ${fmt(item.median)}` : '—';
      } else if (Math.abs(diff) < 0.5) {
        delta.textContent = 'เท่าราคากลาง';
      } else if (diff > 0) {
        delta.textContent = `ถูกกว่า ${Math.round(diff)}%`;
        delta.classList.add('good');
      } else {
        delta.textContent = `แพงกว่า ${Math.round(Math.abs(diff))}%`;
        delta.classList.add('bad');
      }
    }
    price.append(best, delta);

    button.append(main, price);
    button.addEventListener('click', () => selectItem(item.key));
    li.append(button);
    fragment.append(li);
  }
  els.list.append(fragment);

  const hasRows = state.view === 'mine' ? state.inventory.length > 0 : state.items.size > 0;
  els.empty.hidden = hasRows && rows.length > 0;
  if (!els.empty.hidden) {
    if (!hasRows) {
      els.emptyTitle.textContent = state.snapshot && state.snapshot.ok ? 'ยังไม่มีไอเทมจากตลาด' : 'ยังไม่มีข้อมูลตลาด';
      els.emptyText.textContent = state.snapshot && state.snapshot.ok
        ? 'เปิดหน้าตลาดในเกมให้แสดงรายการสินค้า แล้วกด “รีเฟรช” อีกครั้ง'
        : 'เปิดตลาดในเกม (เมนูตลาดกลาง) แล้วกด “รีเฟรช” ที่มุมขวาบน';
    } else {
      els.emptyTitle.textContent = state.view === 'deals' ? 'ยังไม่พบดีลในรอบนี้' : 'ไม่พบไอเทมที่ตรงกับคำค้น';
      els.emptyText.textContent = state.view === 'deals'
        ? 'ดีล = ไอเทมที่มีของขายและถูกกว่าราคากลางตั้งแต่ 12% ขึ้นไป'
        : 'ลองพิมพ์ชื่อสั้นลง หรือล้างช่องค้นหา';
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
  els.dTarget.value = watched && watched.target ? String(watched.target) : '';

  const diff = discountOf(item);
  els.dStats.textContent = '';
  els.dStats.append(
    statCard('ราคากลาง', fmt(item.median), ''),
    statCard('ถูกสุดตอนนี้', fmt(item.cheapest), diff != null && diff > 0 ? 'good' : 'cyan'),
    statCard('ต่ำสุด / สูงสุด', `${fmt(item.low)} / ${fmt(item.high)}`),
    statCard('ขาย 24 ชม.', fmt(item.sales), 'amber'),
    statCard('ประกาศ · ร้าน', `${fmt(item.listings)} · ${fmt(item.sellers)}`),
    statCard('ชิ้นวางขาย', fmt(item.forSale)),
    statCard('เทียบราคากลาง', diff == null ? '—' : `${diff > 0 ? '−' : '+'}${Math.round(Math.abs(diff))}%`, diff != null && diff > 0 ? 'good' : diff != null ? 'bad' : ''),
    statCard('ราคาล่าสุด', item.last == null ? '—' : `${fmt(item.last)}${item.lastAt ? ` · ${formatClock(item.lastAt)}` : ''}`)
  );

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
  loadWiki(item);
}

function renderChart(item) {
  els.chart.textContent = '';
  els.chartRange.textContent = '';
  const snapshot = state.snapshot;
  const chart = snapshot && snapshot.charts ? snapshot.charts[item.key] : null;
  const buckets = chart && Array.isArray(chart.buckets)
    ? chart.buckets.filter((bucket) => num(bucket.avg) != null)
    : [];

  if (buckets.length < 2) {
    els.chartNote.textContent = item.missing
      ? 'ยังไม่มีการ์ดของไอเทมนี้ในรอบที่อ่าน — เปิดไอเทมในตลาดเกมแล้วกดรีเฟรช'
      : 'ยังไม่มีกราฟของไอเทมนี้ — เปิดไอเทมในตลาดเกมแล้วกดรีเฟรช';
    return;
  }

  const range = chart.range ? chart.range.replace('d', ' วัน') : '';
  els.chartRange.textContent = range ? `· ${range}` : '';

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
  area.setAttribute(
    'd',
    `M ${padX},${height - padY} L ${points.join(' L ')} L ${width - padX},${height - padY} Z`
  );
  area.setAttribute('fill', 'rgba(232, 194, 124, 0.14)');
  svg.append(area);

  const line = document.createElementNS(svgNs, 'polyline');
  line.setAttribute('points', points.join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', '#e8c27c');
  line.setAttribute('stroke-width', '1.6');
  line.setAttribute('stroke-linejoin', 'round');
  svg.append(line);

  const label = (text, x, y, anchor) => {
    const node = document.createElementNS(svgNs, 'text');
    node.setAttribute('x', String(x));
    node.setAttribute('y', String(y));
    node.setAttribute('fill', '#8290a6');
    node.setAttribute('font-size', '8');
    node.setAttribute('text-anchor', anchor || 'start');
    node.textContent = text;
    svg.append(node);
  };
  label(fmt(max), padX, 9);
  label(fmt(min), padX, height - 3);

  els.chart.append(svg);
  const first = buckets[0];
  const last = buckets[buckets.length - 1];
  els.chartNote.textContent = `${formatShortDate(first.t)} – ${formatShortDate(last.t)} · ${fmt(buckets.length)} ช่วง · แต่ละช่วงมี ${fmt(buckets.reduce((sum, bucket) => sum + (num(bucket.n) || 0), 0))} รายการขาย`;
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
  const links = []
    .concat(Array.isArray(data.styles) ? data.styles : [])
    .concat(Array.isArray(data.fonts) ? data.fonts : [])
    .filter((href) => /^https:\/\/(play\.nightcamp\.app|fonts\.googleapis\.com|fonts\.gstatic\.com)\//i.test(String(href)))
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`)
    .join('');
  return `<!doctype html><html lang="th"><head><meta charset="utf-8">
<style>
  html,body{margin:0;padding:0;background:transparent;color:#e9eef7;font:13px/1.55 "Segoe UI","Leelawadee UI","Noto Sans Thai",sans-serif}
  img{max-width:100%;height:auto}
  table{border-collapse:collapse;max-width:100%}
  td,th{padding:3px 6px;border-bottom:1px solid #22304a;vertical-align:top}
  h1,h2,h3,h4{color:#f5e6c4;margin:.6em 0 .3em;font-size:1.05em}
  p{margin:.4em 0}
  a{color:#7fd7e8;text-decoration:none}
  .sec,.panel,#panel,#mat,#piece{background:transparent!important;border-color:#22304a!important}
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
/* Snapshot                                                            */
/* ------------------------------------------------------------------ */

async function refresh() {
  if (state.loading) return;
  state.loading = true;
  els.refresh.disabled = true;
  els.status.textContent = 'กำลังอ่านตลาดจากหน้าเกม…';
  const prevItems = state.items;
  try {
    const snapshot = await api.snapshot();
    state.snapshot = snapshot && typeof snapshot === 'object' ? snapshot : { ok: false, reason: 'closed' };
    mergeItems(state.snapshot);
    setStatus();
    setUpdated();
    checkAlerts(prevItems, state.snapshot);
    renderList();
    renderDetail();
  } catch (error) {
    state.snapshot = { ok: false, reason: 'error' };
    setStatus();
    els.status.textContent = `อ่านตลาดไม่สำเร็จ: ${String((error && error.message) || error)}`;
  } finally {
    state.loading = false;
    els.refresh.disabled = false;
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
/* Events                                                              */
/* ------------------------------------------------------------------ */

els.refresh.addEventListener('click', refresh);

els.q.addEventListener('input', () => {
  state.query = els.q.value;
  renderList();
});

els.sort.addEventListener('change', () => {
  state.sort = els.sort.value;
  renderList();
});

els.auto.addEventListener('change', () => setAuto(els.auto.checked));

els.alertClose.addEventListener('click', () => {
  els.alert.hidden = true;
});

for (const button of els.views) {
  button.addEventListener('click', () => {
    state.view = button.dataset.view || 'market';
    for (const other of els.views) {
      other.classList.toggle('is-active', other === button);
      other.setAttribute('aria-selected', other === button ? 'true' : 'false');
    }
    if (state.view === 'watch' && !state.selected && state.watch[0]) state.selected = state.watch[0].key;
    if (state.view === 'mine' && !state.selected && state.inventory[0]) state.selected = state.inventory[0].key;
    renderList();
    renderDetail();
  });
}

els.watchToggle.addEventListener('click', toggleWatch);
els.dTarget.addEventListener('change', () => updateTarget(els.dTarget.value));

document.addEventListener('keydown', (event) => {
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
  els.views[0].setAttribute('aria-selected', 'true');
  await refresh();
  els.q.focus();
})();
