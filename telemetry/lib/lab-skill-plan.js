import { LAB_JOBS } from './lab-jobs.js';

// The official wiki does not state how many skill points a Job Level grants.
// Use the same visible assumption as other community simulators: 1 point per Job Lv after Lv 1.
export const POINTS_PER_JOB_LEVEL = 1;
export const SKILL_POINT_RULE = 'สมมติฐาน: 1 แต้มต่อ Job Lv (เริ่มที่ Lv 2) · วิกิไม่ได้ระบุจำนวนแต้มต่อเลเวล';

const lvOf = (v) => {
  const n = typeof v === 'number' ? v : (v && typeof v === 'object' ? v.lv : v);
  const x = Number(n);
  return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
};

export function allSkillIds() {
  const ids = new Set();
  for (const jid of Object.keys(LAB_JOBS)) for (const sid of Object.keys(LAB_JOBS[jid].sk || {})) ids.add(sid);
  return Array.from(ids);
}

// Jobs from the root class down to the selected job.
export function jobPath(jobId) {
  const path = [];
  const seen = new Set();
  let cur = typeof jobId === 'string' ? jobId : '';
  while (cur && LAB_JOBS[cur] && !seen.has(cur)) {
    seen.add(cur);
    path.unshift(cur);
    cur = LAB_JOBS[cur].from || '';
  }
  return path;
}

// The selected job's tree plus the trees of its earlier jobs (needed for cross-job prerequisites).
export function jobSkillTree(jobId) {
  const path = jobPath(jobId);
  const cur = path[path.length - 1] || '';
  const jobs = {};
  for (const jid of path) jobs[jid] = LAB_JOBS[jid].sk || {};
  return {
    jobId: cur,
    path,
    jobs,
    current: jobs[cur] || {},
    ancestors: path.slice(0, -1),
    info: LAB_JOBS[cur] ? { n: LAB_JOBS[cur].n, tier: LAB_JOBS[cur].tier, from: LAB_JOBS[cur].from, maxJob: LAB_JOBS[cur].maxJob } : null,
  };
}

// Pure validation of skill levels, prerequisites, max levels and the point budget.
export function checkSkillBuild(jobId, levels, jobLv, order) {
  const tree = jobSkillTree(jobId);
  const src = levels && typeof levels === 'object' && !Array.isArray(levels) ? levels : {};
  const clean = {};
  for (const id of Object.keys(src)) {
    const lv = lvOf(src[id]);
    if (lv > 0) clean[id] = lv;
  }
  const issues = [];
  const unknown = [];
  const max = (jid, id) => Number((tree.jobs[jid] && tree.jobs[jid][id] && tree.jobs[jid][id].max) || 10);
  const jobOfSkill = new Map();
  for (const jid of tree.path) for (const sid of Object.keys(tree.jobs[jid] || {})) jobOfSkill.set(sid, jid);

  let spent = 0;
  let pathSpent = 0;
  for (const id of Object.keys(clean)) {
    const lv = clean[id];
    const jid = jobOfSkill.get(id);
    if (!jid) { unknown.push(id); issues.push({ type: 'unknown', skillId: id, lv }); continue; }
    const cap = max(jid, id);
    pathSpent += lv;
    if (jid === tree.jobId) spent += lv;
    if (lv > cap) issues.push({ type: 'overmax', skillId: id, lv: Math.min(lv, cap), max: cap });
    const row = tree.jobs[jid][id] || {};
    if (row.reqUnknown) issues.push({ type: 'unknown-req', skillId: id });
    for (const req of Array.isArray(row.req) ? row.req : []) {
      const rid = req[0];
      const need = Math.max(1, Number(req[1]) || 1);
      const have = clean[rid] || 0;
      if (have < need) issues.push({ type: 'missing-req', skillId: id, reqId: rid, need, have, lv: Math.min(lv, cap) });
    }
  }

  const hasJobLv = Number.isFinite(Number(jobLv)) && Number(jobLv) >= 1;
  const available = hasJobLv ? Math.max(0, Math.floor(Number(jobLv)) - 1) * POINTS_PER_JOB_LEVEL : null;
  const over = available != null && spent > available ? spent - available : 0;
  if (over > 0) issues.push({ type: 'over-budget', spent, available, over });

  // Auto/hotbar order from the game: keep known learned active damage skills, then add other learned ones at the end.
  const learned = Object.keys(clean).filter((id) => jobOfSkill.has(id));
  const ordered = [];
  const seen = new Set();
  const push = (id) => { if (clean[id] > 0 && jobOfSkill.has(id) && !seen.has(id)) { seen.add(id); ordered.push(id); } };
  for (const id of Array.isArray(order) ? order : []) push(id);
  for (const id of learned) push(id);
  const orderIndex = {};
  ordered.forEach((id, i) => { orderIndex[id] = i; });
  // A skill listed before its prerequisite is an ordering warning only (auto can still use it after learning).
  for (let i = 0; i < ordered.length; i++) {
    const id = ordered[i];
    const jid = jobOfSkill.get(id);
    for (const req of Array.isArray(tree.jobs[jid]?.[id]?.req) ? tree.jobs[jid][id].req : []) {
      const rid = req[0];
      if (clean[rid] > 0 && orderIndex[rid] != null && orderIndex[rid] > i) {
        issues.push({ type: 'order-req', skillId: id, reqId: rid });
      }
    }
  }

  return {
    ok: issues.filter((x) => x.type !== 'unknown-req').length === 0,
    jobId: tree.jobId,
    path: tree.path,
    levels: clean,
    learned,
    ordered,
    spent,
    pathSpent,
    hasJobLv,
    available,
    remaining: available == null ? null : Math.max(0, available - spent),
    over,
    issues,
    unknown,
    rule: SKILL_POINT_RULE,
  };
}

// Read the real auto-skill order the game will use from a grabbed buildFull.
// Sources in priority: premium per-character skillOrder, game auto order, hotbar slot order, skill list order.
export function autoSkillOrder(buildFull, jobId) {
  const b = buildFull && typeof buildFull === 'object' ? buildFull : {};
  const tree = jobSkillTree(jobId || b.job);
  const known = new Set();
  for (const jid of Object.keys(LAB_JOBS)) for (const sid of Object.keys(LAB_JOBS[jid].sk || {})) known.add(sid);
  const levels = {};
  for (const id of Object.keys(b.skills || {})) {
    const lv = lvOf((b.skills || {})[id]);
    if (lv > 0) levels[id] = lv;
  }
  const list = (arr) => {
    const out = [];
    const add = (x) => {
      if (typeof x === 'string' && x) out.push(x);
      else if (x && typeof x === 'object') {
        const id = x.skillId || x.id || x.sk || x.skill;
        if (typeof id === 'string' && id) out.push(id);
      }
    };
    if (Array.isArray(arr)) for (const x of arr) add(x);
    else if (arr && typeof arr === 'object') for (const k of Object.keys(arr)) { if (arr[k]) add(k); }
    return out;
  };
  const name = String(b.name || '');
  const prem = b.autoPremium && b.autoPremium[name] && typeof b.autoPremium[name] === 'object' ? b.autoPremium[name] : null;
  const auto = b.auto && typeof b.auto === 'object' ? b.auto : null;
  const hotbar = list(b.hotbar);
  const candidates = [];
  if (prem) {
    const o = list(prem.skillOrder);
    if (o.length) candidates.push({ source: 'autoPremium.skillOrder', sourceLabel: 'ลำดับสกิลออโต้พรีเมียมในเกม', ids: o });
  }
  if (auto) {
    for (const key of ['skillOrder', 'skillsOrder', 'order']) {
      const o = list(auto[key]);
      if (o.length) { candidates.push({ source: `auto.${key}`, sourceLabel: 'ลำดับจากตั้งค่าออโต้เกม', ids: o }); break; }
    }
    if (auto.slots) {
      const o = list(auto.slots);
      if (o.length) candidates.push({ source: 'auto.slots', sourceLabel: 'ช่องสกิลออโต้ในเกม', ids: o });
    }
  }
  if (hotbar.length) candidates.push({ source: 'hotbar', sourceLabel: 'ลำดับช่องสกิล (hotbar) จากเกม', ids: hotbar });
  let chosen = null;
  for (const c of candidates) {
    const ids = [];
    const seen = new Set();
    for (const id of c.ids) {
      if (!known.has(id) || seen.has(id)) continue;
      if (!(levels[id] > 0)) continue;
      if (LAB_JOBS[tree.jobId] && !tree.jobs[tree.jobId]?.[id] && !tree.ancestors.some((a) => tree.jobs[a]?.[id])) continue;
      seen.add(id);
      ids.push(id);
    }
    if (ids.length) { chosen = { source: c.source, sourceLabel: c.sourceLabel, ids }; break; }
  }
  if (!chosen) {
    const ids = Object.keys(levels).filter((id) => tree.jobs[tree.jobId]?.[id] || tree.ancestors.some((a) => tree.jobs[a]?.[id]));
    chosen = { source: 'skills-order', sourceLabel: 'ลำดับรายการสกิลจากบิลด์เกม', ids };
  }
  return {
    order: chosen.ids,
    source: chosen.source,
    sourceLabel: chosen.sourceLabel,
    levels,
    autoSkills: auto && auto.skills !== undefined ? !!auto.skills : null,
    skillOnly: auto && auto.skillOnly !== undefined ? !!auto.skillOnly : null,
    keepBuffs: auto && Array.isArray(auto.keepBuffs) ? auto.keepBuffs.filter((x) => typeof x === 'string') : [],
    job: tree.jobId,
    path: tree.path,
  };
}
