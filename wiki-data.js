'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { app, net } = require('electron');

const WIKI_BASE = 'https://play.nightcamp.app/wiki/';
const DATA_URL = `${WIKI_BASE}data/wiki_en.js`;
const TH_DATA_URL = `${WIKI_BASE}data/i18n_th.js`;

const DATA_TTL_MS = 6 * 60 * 60 * 1000; // ข้อมูลวิกิรีเฟรชทุก 6 ชั่วโมง
const QUERY_TTL_MS = 10 * 60 * 1000; // แคชผลการค้นหา 10 นาที
const MAX_RESULTS = 10;

const TYPE_LABELS = {
  weapon: 'อาวุธ',
  hat: 'หมวก',
  top: 'เสื้อ',
  pants: 'กางเกง/รองเท้า',
  robe: 'ชุดคลุม',
  cape: 'ผ้าคลุม',
  acc: 'เครื่องประดับ',
  glasses: 'แว่น',
  shield: 'โล่',
  card: 'การ์ด',
  material: 'วัตถุดิบ'
};

const RARITY = {
  common: { label: 'Normal', color: '#d8d0bd' },
  rare: { label: 'Rare', color: '#7ea7ff' },
  epic: { label: 'Epic', color: '#c084fc' },
  legend: { label: 'Legendary', color: '#e7a34c' },
  fashion: { label: 'Fashion', color: '#5fd9c2' }
};

const RARITY_TH = {
  Normal: 'ปกติ',
  Rare: 'หายาก',
  Epic: 'เอพิค',
  Legendary: 'ในตำนาน',
  Fashion: 'แฟชั่น'
};

const STAT_LABELS = {
  def: 'DEF',
  mdef: 'MDEF',
  hp: 'HP',
  sp: 'SP',
  atk: 'ATK',
  matk: 'MAG',
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
  hit: 'HIT',
  flee: 'FLEE',
  crit: 'CRIT',
  spd: 'Move Speed',
  cdr: 'Cooldown',
  skill: 'Skill Damage',
  hpPct: 'HP'
};

const PERCENT_STATS = new Set(['spd', 'cdr', 'skill', 'hpPct', 'atk', 'matk', 'crit', 'critDmg']);

let wiki = null;
let index = null;
let updatedAt = 0;
let loadPromise = null;
let retryAfter = 0;
let lastLoadSource = 'none';
let thaiI18n = null;
let thaiDict = { enToTh: new Map(), thToEn: new Map() };

const queryCache = new Map();

/* ------------------------------------------------------------------ */
/* Disk cache                                                          */
/* ------------------------------------------------------------------ */

function cacheFile() {
  return path.join(app.getPath('userData'), 'wiki-cache', 'wiki_en.json');
}

function parseWikiPayload(text) {
  const src = String(text || '');
  const start = src.indexOf('{');
  const end = src.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('รูปแบบข้อมูลวิกิไม่ถูกต้อง');
  return JSON.parse(src.slice(start, end + 1));
}

async function fetchFresh() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await net.fetch(DATA_URL, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`โหลดข้อมูลวิกิไม่สำเร็จ (HTTP ${response.status})`);
    }
    const text = await response.text();
    const data = parseWikiPayload(text);
    if (!data || !Array.isArray(data.items)) throw new Error('ข้อมูลวิกิไม่สมบูรณ์');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function saveToDisk(data, i18n) {
  try {
    const file = cacheFile();
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(
      file,
      JSON.stringify({ savedAt: Date.now(), wiki: data, i18n: i18n || null }),
      'utf8'
    );
  } catch {
    /* แคชบนดิสก์ไม่ critical */
  }
}

async function readFromDisk() {
  try {
    const raw = await fs.readFile(cacheFile(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.wiki || !Array.isArray(parsed.wiki.items)) return null;
    return {
      wiki: parsed.wiki,
      i18n: parsed.i18n || null,
      savedAt: Number(parsed.savedAt) || 0
    };
  } catch {
    return null;
  }
}

async function fetchThaiDict() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await net.fetch(TH_DATA_URL, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseWikiPayload(await response.text());
  } finally {
    clearTimeout(timer);
  }
}

function buildThaiDictionary(i18n) {
  const dict = { enToTh: new Map(), thToEn: new Map() };
  if (!i18n) return dict;

  for (const section of [i18n.data, i18n.ui]) {
    if (!section) continue;
    for (const [english, thai] of Object.entries(section)) {
      if (typeof english !== 'string' || typeof thai !== 'string') continue;
      if (!/[\u0E00-\u0E7F]/.test(thai)) continue;
      if (!dict.enToTh.has(english)) dict.enToTh.set(english, thai);
      const key = normText(thai);
      if (key && !dict.thToEn.has(key)) dict.thToEn.set(key, english);
    }
  }

  return dict;
}

function translateNamePart(part, dict) {
  if (!part) return part;
  const direct = dict.enToTh.get(part);
  if (direct) return direct;
  return part
    .split(' · ')
    .map((piece) => dict.enToTh.get(piece) || piece)
    .join(' · ');
}

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

function normText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ')
    .trim();
}

function niceNumber(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value == null ? '' : value);
  return numeric.toLocaleString('en-US');
}

function formatStat(key, value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value == null ? '' : value);
  if (PERCENT_STATS.has(key) && Math.abs(numeric) <= 3) {
    const percent = numeric * 100;
    return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
  }
  return String(numeric);
}

function isSubsequence(needle, haystack) {
  if (needle.length < 3) return false;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j += 1) {
    if (haystack[j] === needle[i]) i += 1;
  }
  return i === needle.length;
}

/* ------------------------------------------------------------------ */
/* Index building                                                      */
/* ------------------------------------------------------------------ */

function makeEntry(source) {
  const rarity = RARITY[source.rarity] || null;
  const subParts = [source.typeLabel];
  if (rarity && rarity.label) subParts.push(rarity.label);
  if (source.level != null && source.level !== '') subParts.push(`Lv ${source.level}`);

  const entry = {
    id: source.id,
    name: String(source.name || '').trim(),
    kind: source.kind || 'entry',
    typeLabel: source.typeLabel || '',
    category: source.category || source.typeLabel || '',
    href: source.href || '',
    url: WIKI_BASE + (source.href || ''),
    rarity: source.rarity || '',
    rarityLabel: rarity ? rarity.label : '',
    rarityColor: rarity ? rarity.color : '#e6ddc8',
    level: source.level == null ? null : source.level,
    subtype: source.subtype || '',
    sourceId: source.sourceId || '',
    skillIcon: source.skillIcon || '',
    subline: subParts.filter(Boolean).join(' · '),
    description: source.description || '',
    fields: Array.isArray(source.fields)
      ? source.fields.filter((field) => field && field.label && field.value !== '' && field.value != null)
      : [],
    notes: Array.isArray(source.notes) ? source.notes.filter(Boolean) : []
  };

  entry.normName = normText(entry.name);
  entry.searchText = normText(
    [entry.name, entry.typeLabel, entry.category, entry.description].join(' ')
  );
  return entry;
}

function buildIndex(data) {
  const entries = [];
  const maps = data.maps || [];
  const mapsById = new Map(maps.map((map) => [map.id, map]));
  const monstersById = new Map((data.monsters || []).map((monster) => [monster.id, monster]));

  /* ---------- icon atlases (เหมือนที่หน้าเว็บวิกิใช้) ---------- */
  const atlas = data.atlas || {};
  const atlasIndex = {};
  for (const kind of ['items', 'skills', 'mats', 'mons', 'jobs']) {
    const ids = Array.isArray(atlas[kind]) ? atlas[kind] : [];
    atlasIndex[kind] = new Map(ids.map((id, i) => [id, i]));
  }
  const hats = data.hats128 && Array.isArray(data.hats128.ids) ? data.hats128 : null;
  const hatsIndex = hats ? new Map(hats.ids.map((id, i) => [id, i])) : new Map();
  const assetV = `?v=${String(data.at || '').replace(/\D/g, '')}`;

  const spriteIcon = (kind, id, file) => {
    if (id == null) return null;
    const i = atlasIndex[kind].get(id);
    const meta = atlas.meta && atlas.meta[kind];
    if (i == null || !meta) return null;
    return {
      type: 'sprite',
      url: `${WIKI_BASE}data/${file}${assetV}`,
      index: i,
      cols: meta.cols,
      cell: meta.cell,
      count: meta.n || atlasIndex[kind].size
    };
  };

  const hatIcon = (id) => {
    if (!hats || id == null) return null;
    const i = hatsIndex.get(id);
    if (i == null) return null;
    return {
      type: 'sprite',
      url: `${WIKI_BASE}data/wiki_hats128.webp${assetV}`,
      index: i,
      cols: hats.cols,
      cell: hats.cell,
      count: hats.ids.length
    };
  };

  const dropPct = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    return `${n.toFixed(n < 1 ? 2 : 1).replace(/\.?0+$/, '')}%`;
  };

  const itemSource = (item) => {
    const src = item.src;
    if (!Array.isArray(src) || !src.length) return '';
    if (src[0] === 'g') return 'ได้จาก: กล่องแฟชั่น';
    if (src[0] === 'w') return `ได้จาก: ดรอปทั่วไป · ${dropPct(src[2])}`;
    const monster = monstersById.get(src[1]);
    return `ได้จาก: ${monster ? monster.n : src[1]}${src[2] != null ? ` · ${dropPct(src[2])}` : ''}`;
  };
  const isCardData = (item) => /(?:\bcard\b|การ์ด|art\s+card)/i.test(`${item && item.n || ''} ${item && item.d || ''}`)
    || Boolean(item && item.s === 'card');
  const cardSourceId = (item) => String(
    item.cardId ?? item.loreId ?? (typeof item.card === 'string' || typeof item.card === 'number' ? item.card : item.id)
  );
  const itemHref = (item, isCard = false) => {
    if (isCard) return `lorebook.html#${cardSourceId(item)}`;
    if (item.s === 'weapon') return `weapons.html#${item.id}`;
    if (item.s === 'hat' || item.s === 'glasses') return `hats.html#${item.id}`;
    return `outfits.html#${item.id}`;
  };

  /* ---------- equipment items ---------- */
  for (const item of data.items || []) {
    const card = isCardData(item);
    const typeLabel = card ? 'การ์ด' : TYPE_LABELS[item.s] || 'ไอเทม';
    const fields = [];

    if (item.s === 'weapon') {
      if (item.atk != null) fields.push({ label: 'ATK', value: niceNumber(item.atk) });
      if (item.wt && data.wtypes && data.wtypes[item.wt]) {
        fields.push({ label: 'ประเภทอาวุธ', value: data.wtypes[item.wt] });
      }
      if (item.el && data.elements && data.elements[item.el]) {
        fields.push({ label: 'ธาตุ', value: data.elements[item.el] });
      }
    }

    for (const [key, value] of Object.entries(item.st || {})) {
      fields.push({ label: STAT_LABELS[key] || key.toUpperCase(), value: formatStat(key, value) });
    }

    entries.push(
      makeEntry({
        id: `${card ? 'card' : 'item'}:${cardSourceId(item)}`,
        name: item.n,
        kind: card ? 'card' : 'item',
        typeLabel,
        category: typeLabel,
        href: itemHref(item, card),
        rarity: item.r,
        level: item.lv,
        description: item.d,
        sourceId: card ? cardSourceId(item) : item.id,
        subtype: card ? 'material-card' : item.s,
        notes: [itemSource(item)].filter(Boolean),
        fields
      })
    );
  }

  /* ---------- skills ---------- */
  for (const job of data.jobs || []) {
    for (const skill of job.sk || []) {
      const fields = [];
      if (skill.el && data.elements && data.elements[skill.el]) {
        fields.push({ label: 'ธาตุ', value: data.elements[skill.el] });
      }
      if (skill.sp) fields.push({ label: 'ใช้มานา', value: String(skill.sp) });
      if (skill.cd != null) fields.push({ label: 'คูลดาวน์', value: `${skill.cd}s` });
      if (skill.max != null) fields.push({ label: 'เลเวลสูงสุด', value: String(skill.max) });

      entries.push(
        makeEntry({
          id: `skill:${job.id}:${skill.id}`,
          name: skill.n,
          kind: 'skill',
          typeLabel: `สกิล · ${job.n}`,
          category: 'สกิล',
          href: `skills.html#${skill.id}`,
          description: skill.d,
          sourceId: skill.id,
          skillIcon: skill.icon,
          fields
        })
      );
    }
  }

  /* ---------- monsters ---------- */
  for (const monster of data.monsters || []) {
    const typeLabel = `${monster.boss ? 'Boss' : 'Monster'}${
      monster.lv != null ? ` · Lv ${monster.lv}` : ''
    }`;
    const fields = [];
    if (monster.el && data.elements && data.elements[monster.el]) {
      fields.push({ label: 'Element', value: data.elements[monster.el] });
    }
    if (monster.race && data.races && data.races[monster.race]) {
      fields.push({ label: 'Race', value: data.races[monster.race] });
    }
    if (monster.hp != null) fields.push({ label: 'HP', value: niceNumber(monster.hp) });
    if (monster.atk != null) fields.push({ label: 'ATK', value: niceNumber(monster.atk) });
    if (monster.def != null) fields.push({ label: 'DEF', value: niceNumber(monster.def) });
    if (monster.exp != null) fields.push({ label: 'EXP', value: niceNumber(monster.exp) });

    const foundIn = (monster.maps || [])
      .map((id) => mapsById.get(id))
      .filter(Boolean)
      .map((map) => map.n)
      .slice(0, 3);

    entries.push(
      makeEntry({
        id: `monster:${monster.id}`,
        name: monster.n,
        kind: 'monster',
        typeLabel,
        category: monster.boss ? 'Bosses' : 'Monsters',
        href: `monsters.html#${monster.id}`,
        sourceId: monster.id,
        notes: foundIn.length ? [`พบใน: ${foundIn.join(', ')}`] : [],
        fields
      })
    );
  }

  /* ---------- maps ---------- */
  for (const map of maps) {
    const typeLabel = `${map.kind === 'dungeon' ? 'Dungeon' : 'Map'}${
      map.lv ? ` · ${map.lv}` : ''
    }`;
    const fields = [];
    if (Array.isArray(map.zones) && map.zones.length) {
      fields.push({ label: 'Zones', value: String(map.zones.length) });
    }
    if (Array.isArray(map.mons) && map.mons.length) {
      fields.push({ label: 'Monsters', value: String(map.mons.length) });
    }

    entries.push(
      makeEntry({
        id: `map:${map.id}`,
        name: map.n,
        kind: 'map',
        typeLabel,
        category: 'Maps',
        href: `maps.html#${map.id}`,
        fields
      })
    );
  }

  /* ---------- materials ---------- */
  for (const material of data.materials || []) {
    const card = isCardData(material);
    const from = Array.isArray(material.from)
      ? material.from.filter(Boolean).join(', ')
      : material.from;
    entries.push(
      makeEntry({
        id: `${card ? 'card' : 'material'}:${card ? cardSourceId(material) : material.id}`,
        name: material.n,
        kind: card ? 'card' : 'material',
        typeLabel: card ? 'การ์ด' : 'วัตถุดิบ',
        category: card ? 'การ์ด' : 'วัตถุดิบ',
        href: card ? `lorebook.html#${cardSourceId(material)}` : `drops.html#mat=${material.id}`,
        description: material.d,
        sourceId: card ? cardSourceId(material) : material.id,
        subtype: card ? 'material-card' : '',
        fields:
          material.p != null
            ? [{ label: 'ราคาขาย', value: niceNumber(material.p) }]
            : [],
        notes: from ? [`ได้จาก: ${from}`] : []
      })
    );
  }

  /* ---------- jobs ---------- */
  for (const job of data.jobs || []) {
    entries.push(
      makeEntry({
        id: `job:${job.id}`,
        name: job.n,
        kind: 'job',
        typeLabel: job.tier ? `Job · Tier ${job.tier}` : 'Starting Job',
        category: 'Jobs',
        href: `jobs.html#${job.id}`,
        description: job.d,
        sourceId: job.id
      })
    );
  }

  /* ---------- equipment sets ---------- */
  for (const set of data.sets || []) {
    entries.push(
      makeEntry({
        id: `set:${set.id}`,
        name: set.n,
        kind: 'set',
        typeLabel: 'เซ็ตอุปกรณ์',
        category: 'ชุดสวมใส่',
        href: `outfits.html#${set.id}`,
        level: set.lv,
        notes: [set.b2, set.b3, set.pas].filter(Boolean)
      })
    );
  }

  /* ---------- quests ---------- */
  for (const quest of data.quests || []) {
    entries.push(
      makeEntry({
        id: `quest:${quest.id}`,
        name: quest.t,
        kind: 'quest',
        typeLabel: `Quest${quest.lv ? ` · Lv ${quest.lv}` : ''}`,
        category: 'Quests',
        href: `quests.html#${quest.id}`,
        description: quest.ch,
        notes: Array.isArray(quest.obj) ? quest.obj : []
      })
    );
  }

  /* ---------- season 2 runes / relics / keystones ---------- */
  const s2 = data.s2 || {};
  for (const [key, rune] of Object.entries((s2.runes && s2.runes.list) || {})) {
    const typeLabel =
      rune.kind === 'proc' ? 'Proc Rune' : rune.kind === 'pierce' ? 'Pierce Rune' : 'Skill Rune';
    entries.push(
      makeEntry({
        id: `rune:${key}`,
        name: rune.n,
        kind: 'rune',
        typeLabel,
        category: 'Runes',
        href: `runes.html#${key}`,
        notes: Array.isArray(rune.t) ? rune.t : []
      })
    );
  }

  for (const [key, relic] of Object.entries((s2.relics && s2.relics.list) || {})) {
    entries.push(
      makeEntry({
        id: `relic:${key}`,
        name: relic.n,
        kind: 'relic',
        typeLabel: 'Boss Relic',
        category: 'Boss Relics',
        href: 'systems.html#relics',
        notes: [relic.gain, relic.price].filter(Boolean)
      })
    );
  }

  for (const [key, node] of Object.entries((s2.keystone && s2.keystone.branches) || {})) {
    entries.push(
      makeEntry({
        id: `keystone:${key}`,
        name: node.n,
        kind: 'keystone',
        typeLabel: 'Keystone',
        category: 'Keystones',
        href: 'systems.html#keystones',
        notes: [node.small, node.gain, node.price].filter(Boolean)
      })
    );
  }

  // เพิ่มชื่อไทย/ประเภทไทยจากพจนานุกรมของวิกิ (ชื่อไทยตรงกับที่เกมแสดง)
  for (const entry of entries) {
    const nameThai = thaiDict.enToTh.get(entry.name) || '';
    const typeThai = translateNamePart(entry.typeLabel, thaiDict);
    const rarityThai = entry.rarityLabel
      ? thaiDict.enToTh.get(entry.rarityLabel) || RARITY_TH[entry.rarityLabel] || ''
      : '';

    entry.nameThai = nameThai;
    entry.normThai = nameThai ? normText(nameThai) : '';
    entry.typeLabelThai = typeThai;
    entry.descriptionThai = thaiDict.enToTh.get(entry.description) || '';
    entry.rarityLabelThai = rarityThai;
    entry.sublineThai = [
      typeThai || entry.typeLabel,
      rarityThai || entry.rarityLabel,
      entry.level ? `Lv ${entry.level}` : ''
    ]
      .filter(Boolean)
      .join(' · ');
    entry.searchText = normText(`${entry.searchText} ${nameThai} ${typeThai} ${entry.descriptionThai}`);

    if (entry.kind === 'item' || entry.kind === 'card') {
      const hat = entry.subtype === 'hat' || entry.subtype === 'glasses';
      const cardIcon = entry.subtype === 'material-card' ? spriteIcon('mats', entry.sourceId, 'wiki_mats.webp') : null;
      entry.icon = cardIcon || (hat ? hatIcon(entry.sourceId) : null) || spriteIcon('items', entry.sourceId, 'wiki_items.webp');
    } else if (entry.kind === 'skill') {
      entry.icon = spriteIcon('skills', entry.skillIcon, 'wiki_skills.webp');
    } else if (entry.kind === 'material') {
      entry.icon = spriteIcon('mats', entry.sourceId, 'wiki_mats.webp');
    } else if (entry.kind === 'job') {
      entry.icon = spriteIcon('jobs', entry.sourceId, 'wiki_jobs.webp');
    } else if (entry.kind === 'monster') {
      const monster = monstersById.get(entry.sourceId);
      entry.icon = monster
        ? {
            type: 'direct',
            url: `${WIKI_BASE}assets/m/${monster.eliteOf || monster.id}.webp`,
            hue: monster.eliteOf ? Number(monster.hue) || 0 : 0
          }
        : null;
    } else {
      entry.icon = null;
    }
  }

  return entries;
}

/* ------------------------------------------------------------------ */
/* Loading + searching                                                 */
/* ------------------------------------------------------------------ */

async function loadWikiData(options = {}) {
  const force = Boolean(options.force);

  if (wiki && !force && Date.now() - updatedAt < DATA_TTL_MS) return wiki;
  if (wiki && !force && Date.now() < retryAfter) return wiki;
  if (loadPromise) return loadPromise;

  const memoryFallback = wiki;

  loadPromise = (async () => {
    let data = null;
    let i18n = null;
    let source = 'network';

    try {
      const [wikiResult, thaiResult] = await Promise.allSettled([fetchFresh(), fetchThaiDict()]);
      if (wikiResult.status !== 'fulfilled') throw wikiResult.reason;
      data = wikiResult.value;
      i18n = thaiResult.status === 'fulfilled' ? thaiResult.value : thaiI18n;
      updatedAt = Date.now();
      retryAfter = 0;
      await saveToDisk(data, i18n);
    } catch (error) {
      const disk = await readFromDisk();
      if (disk) {
        data = disk.wiki;
        i18n = disk.i18n || thaiI18n;
        updatedAt = disk.savedAt || 0;
        source = 'disk';
      } else if (memoryFallback) {
        data = memoryFallback;
        i18n = thaiI18n;
        source = 'memory';
      } else {
        retryAfter = Date.now() + 60000;
        throw new Error('โหลดข้อมูลวิกิไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      }
      retryAfter = Date.now() + 60000;
    }

    if (!data) throw new Error('ไม่พบข้อมูลวิกิ');
    wiki = data;
    thaiI18n = i18n;
    thaiDict = buildThaiDictionary(i18n);
    index = buildIndex(data);
    lastLoadSource = source;
    queryCache.clear();
    return wiki;
  })();

  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

function scoreEntry(entry, query, tokens) {
  const names = [entry.normName, entry.normThai].filter(Boolean);
  let best = 0;

  for (const name of names) {
    if (name === query) return 1000;
    if (name.startsWith(query)) best = Math.max(best, 860 - Math.min(80, name.length));
    else if (name.includes(` ${query}`)) best = Math.max(best, 790);
    else {
      const at = name.indexOf(query);
      if (at >= 0) best = Math.max(best, 620 - at);
    }
  }

  if (best) return best;
  if (tokens.length > 1 && tokens.every((token) => entry.searchText.includes(token))) return 300;
  if (entry.searchText.includes(query)) return 240;
  if (isSubsequence(query, entry.normName)) return 90;
  return 0;
}

function buildQueryVariants(normalized) {
  const variants = new Set();
  const add = (value) => {
    const text = normText(value);
    if (text) variants.add(text);
  };

  add(normalized);
  const direct = thaiDict.thToEn.get(normalized);
  if (direct) add(direct);

  const cleaned = cleanLookupText(normalized);
  if (cleaned && cleaned !== normalized) {
    add(cleaned);
    const translated = thaiDict.thToEn.get(cleaned);
    if (translated) add(translated);
  }

  return [...variants];
}

// ตัดสถานะที่เกมต่อท้ายชื่ออุปกรณ์ เช่น "สวมอยู่ ทน 92%" ก่อนค้นหา
function cleanLookupText(value) {
  let text = String(value || '').trim();
  // ในเกมการ์ด/สมุดวิชามอนจะมีคำว่า "การ์ด" นำหน้าชื่อ — ค้นวิกิโดยไม่ต้องใส่คำนี้
  text = text.replace(/^(?:การ์ด|card)\s*/i, '').trim();
  for (let pass = 0; pass < 3; pass += 1) {
    const previous = text;
    text = text
      .replace(/\s*[\[(](?:ไม่ถูกขาย|ไม่สามารถขาย|ไม่ถูกทิ้ง|ไม่สามารถทิ้ง|แลกเปลี่ยนไม่ได้|ไม่สามารถแลกเปลี่ยน|locked|bound)[^\])]*[\])]?\s*$/i, '')
      .replace(/\s*[|·,;:]\s*(?:ของแจก|ผูกตัว(?:\s+\d+)?|เจาะเกราะ\s+[\d.,%\s()–-]+|(?:ATK|DEF|HP|SP|MATK)\s*[+：:]?\s*[\d.,%\s()–-]+)\s*$/i, '')
      .replace(/\s+(?:ล็อก(?:ไว้)?|ผูกตัว|bound|locked)(?:\s+.*)?$/i, '')
      .replace(/(?:\s*[|·,;:]\s*)?(?:ทน(?:ทาน)?(?:เหลือ)?|ความทนทาน|durability|dur)\s*[:：]?\s*\d+(?:\.\d+)?\s*%?\s*$/i, '')
      .replace(/\s*\(?\s*\d+(?:\.\d+)?\s*%\s*\)?\s*$/, '');
    text = text.replace(/\s*(?:สวมอยู่|ใส่อยู่|ถืออยู่|ใช้งานอยู่|ติดตั้งอยู่|อยู่ในช่อง|equipped)\s*$/i, '');
    text = text.replace(/\s+\d{1,4}\s*$/, '');
    if (text === previous) break;
  }
  return text.trim();
}

function publicEntry(entry) {
  const { normName, searchText, ...rest } = entry;
  return rest;
}

async function searchWiki(rawQuery) {
  const query = String(rawQuery == null ? '' : rawQuery).slice(0, 120);
  const normalized = normText(cleanLookupText(query));

  const base = {
    query,
    total: 0,
    exact: null,
    results: [],
    cached: false,
    updatedAt
  };

  if (!normalized) return base;

  const cached = queryCache.get(normalized);
  if (cached && Date.now() - cached.at < QUERY_TTL_MS) {
    return { ...cached.value, cached: true, updatedAt };
  }

  await loadWikiData();

  const variants = buildQueryVariants(normalized);
  const hits = [];
  for (const entry of index || []) {
    let best = 0;
    for (const variant of variants) {
      const tokens = variant.split(' ').filter(Boolean);
      const score = scoreEntry(entry, variant, tokens);
      if (score > best) best = score;
    }
    if (best > 0) hits.push({ score: best, entry });
  }

  hits.sort((a, b) => b.score - a.score || a.entry.name.length - b.entry.name.length);

  const top = hits.slice(0, MAX_RESULTS + 1).map((hit) => hit.entry);
  const exactEntry =
    top.find((entry) =>
      variants.some(
        (variant) =>
          variant === entry.normName || (entry.normThai && variant === entry.normThai)
      )
    ) || null;
  const results = top
    .filter((entry) => !exactEntry || entry.id !== exactEntry.id)
    .slice(0, MAX_RESULTS);

  const value = {
    query,
    total: hits.length,
    exact: exactEntry ? publicEntry(exactEntry) : null,
    results: results.map(publicEntry),
    cached: false,
    updatedAt
  };

  queryCache.set(normalized, { at: Date.now(), value });
  return value;
}

async function isKnownItemName(rawText) {
  const normalized = normText(cleanLookupText(String(rawText || '').slice(0, 120)));
  if (!normalized) return false;
  try {
    await loadWikiData();
  } catch {
    return false;
  }
  const variants = buildQueryVariants(normalized);
  for (const entry of index || []) {
    for (const variant of variants) {
      if (variant === entry.normName) return true;
      if (entry.normThai && variant === entry.normThai) return true;
    }
  }
  return false;
}

function getWikiStatus() {
  return {
    loaded: Boolean(index),
    entries: index ? index.length : 0,
    updatedAt,
    source: lastLoadSource
  };
}

function getWikiMaps() {
  if (!wiki || !Array.isArray(wiki.maps)) return [];
  return wiki.maps
    .filter((map) => map && map.id != null && String(map.n || '').trim())
    .map((map) => ({
      id: String(map.id),
      name: String(map.n).trim(),
      kind: map.kind === 'dungeon' ? 'dungeon' : 'map',
      level: map.lv == null ? '' : String(map.lv)
    }));
}

module.exports = {
  WIKI_BASE,
  searchWiki,
  loadWikiData,
  getWikiMaps,
  isKnownItemName,
  getWikiStatus
};
