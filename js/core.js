// Saf taktik mantığı: DOM'a dokunmaz, Node testlerinde de çalışır.

export const SIZES = [5, 6, 7, 8, 9, 10, 11];
export const ROLES = ['Kaleci', 'Defans', 'Ortasaha', 'Forvet'];
export const FORMATIONS = {
  5: ['2-1-1', '1-2-1', '2-2', '1-1-2'],
  6: ['2-2-1', '3-1-1', '2-1-2', '1-3-1'],
  7: ['2-3-1', '3-2-1', '2-2-2', '3-1-2', '1-3-2'],
  8: ['3-3-1', '2-3-2', '3-2-2', '3-1-3', '2-4-1'],
  9: ['3-3-2', '3-4-1', '2-4-2', '4-3-1', '3-2-3'],
  10: ['3-4-2', '4-3-2', '4-4-1', '3-3-3', '5-3-1'],
  11: ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2', '3-4-3', '4-1-4-1', '5-4-1'],
};
export const GOAL = { home: { x: 50, y: 93 }, away: { x: 50, y: 7 } };
export const ARROW_KINDS = {
  run: { label: 'Koşu', color: '#fff59d', width: 8, dash: '' },
  pass: { label: 'Pas', color: '#7cc7ff', width: 7, dash: '22 15' },
  shot: { label: 'Şut', color: '#ff8a65', width: 14, dash: '' },
};
export const PALETTE = ['#fff59d', '#ffffff', '#7cc7ff', '#ff8a65', '#d7ff56', '#e0a3ff'];
export const MAX_FRAMES = 12;
export const NOTES_LIMIT = 4000;

const NAMES = {
  home: ['Kaleci', 'Mert', 'Emre', 'Berk', 'Can', 'Ozan', 'Kerem', 'Arda', 'Efe', 'Umut', 'Kaan'],
  away: ['Rakip K.', ...Array.from({ length: 10 }, (_, i) => `Rakip ${i + 2}`)],
};
const DEFAULT_COLORS = { home: '#d8ff52', away: '#ff735f' };

export const uid = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
export const clone = value => JSON.parse(JSON.stringify(value));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

/* ---------- Kadro ve diziliş ---------- */

export const starters = (s, team) => s.players.filter(p => p.team === team && p.onField);
export const keeperOf = (s, team) => s.players.find(p => p.team === team && p.onField && p.gk);
export const findPlayer = (s, id) => s.players.find(p => p.id === id);

/** Kaleci hariç ilk kadro, savunmadan hücuma sıralı. */
export function outfield(s, team) {
  return starters(s, team).filter(p => !p.gk).sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role));
}

/** Her takımda en fazla bir kaleci olur ve daima kalede durur. */
export function lockKeepers(s, fillGoal = false) {
  for (const team of ['home', 'away']) {
    const field = starters(s, team);
    let keeper = field.find(p => p.gk) || field.find(p => p.role === 'Kaleci');
    if (!keeper && fillGoal && field.length >= s.size) keeper = field[0];
    s.players.forEach(p => { if (p.team === team) p.gk = p === keeper; });
    if (keeper) Object.assign(keeper, GOAL[team]);
  }
}

/** Takımlar kendi yarı sahalarına dizilir; böylece iki takım üst üste binmez. */
export function formationCoords(pattern) {
  const lines = pattern.split('-').map(Number);
  return lines.flatMap((count, row) => Array.from({ length: count }, (_, i) => ({
    x: (i + 1) * 100 / (count + 1),
    y: 81 - row * (26 / Math.max(1, lines.length - 1)),
  })));
}
const mirror = c => ({ x: 100 - c.x, y: 100 - c.y });

export function applyFormation(s, team, name, customs = []) {
  const custom = customs.find(c => c.size === s.size && c.name === name);
  if (!custom && !FORMATIONS[s.size].includes(name)) return false;
  s.formations[team] = name;
  lockKeepers(s, true);
  const coords = custom ? custom.coords : formationCoords(name);
  outfield(s, team).forEach((p, i) => {
    const c = coords[i] || { x: 50, y: 60 };
    Object.assign(p, team === 'away' ? mirror(c) : { x: c.x, y: c.y });
  });
  return true;
}

export function captureFormation(s, team, name) {
  const coords = outfield(s, team).map(p => {
    const c = team === 'away' ? mirror(p) : p;
    return { x: c.x, y: c.y };
  });
  return { name, size: s.size, coords };
}

export function resizeSquad(s, size) {
  s.size = size;
  for (const team of ['home', 'away']) {
    const field = starters(s, team);
    const removable = field.filter(p => !p.gk);
    for (let n = field.length; n > size; n--) removable.pop().onField = false;
    const bench = s.players.filter(p => p.team === team && !p.onField);
    if (!keeperOf(s, team)) bench.sort((a, b) => (b.role === 'Kaleci') - (a.role === 'Kaleci'));
    for (let n = field.length; n < size && bench.length; n++) bench.shift().onField = true;
    lockKeepers(s, true);
    applyFormation(s, team, FORMATIONS[size][0]);
  }
}

export function toggleField(s, id) {
  const p = findPlayer(s, id);
  if (!p.onField && starters(s, p.team).length >= s.size) return false;
  p.onField = !p.onField;
  p.gk = false;
  if (p.onField) Object.assign(p, { x: 50, y: p.team === 'home' ? 70 : 30 });
  lockKeepers(s);
  return true;
}

export function substitute(s, outId, inId) {
  const out = findPlayer(s, outId), inn = findPlayer(s, inId);
  if (!out || !inn || out.team !== inn.team || !out.onField || inn.onField) return false;
  Object.assign(inn, { x: out.x, y: out.y, onField: true, gk: out.gk });
  Object.assign(out, { onField: false, gk: false });
  s.markings.forEach(m => {
    if (m.home === out.id) m.home = inn.id;
    if (m.away === out.id) m.away = inn.id;
  });
  s.frames.forEach(f => {
    if (f.positions[out.id]) { f.positions[inn.id] = f.positions[out.id]; delete f.positions[out.id]; }
  });
  lockKeepers(s);
  return true;
}

export function removePlayer(s, id) {
  s.players = s.players.filter(p => p.id !== id);
  s.markings = s.markings.filter(m => m.home !== id && m.away !== id);
  s.frames.forEach(f => delete f.positions[id]);
}

/** Kaleci sabittir: taşınmak istenirse false döner. */
export function movePlayer(s, id, x, y) {
  const p = findPlayer(s, id);
  if (!p || p.gk) return false;
  Object.assign(p, { x: clamp(x, 2, 98), y: clamp(y, 2, 98) });
  return true;
}

/* ---------- Animasyon kareleri ---------- */

export function syncFrame(s) {
  s.frames[s.frame] = {
    positions: Object.fromEntries(s.players.filter(p => p.onField).map(p => [p.id, { x: p.x, y: p.y }])),
    ball: { x: s.ball.x, y: s.ball.y },
    drawings: clone(s.drawings),
  };
}

export function goFrame(s, index) {
  syncFrame(s);
  loadFrame(s, index);
}

function loadFrame(s, index) {
  s.frame = clamp(index, 0, s.frames.length - 1);
  const f = s.frames[s.frame];
  s.players.forEach(p => { if (p.onField && f.positions[p.id]) Object.assign(p, f.positions[p.id]); });
  Object.assign(s.ball, f.ball);
  s.drawings = clone(f.drawings);
  lockKeepers(s);
}

/** Yeni kare mevcut konumlardan başlar; alanlar kalır, oklar temizlenir. */
export function addFrame(s) {
  if (s.frames.length >= MAX_FRAMES) return false;
  syncFrame(s);
  const next = clone(s.frames[s.frame]);
  next.drawings = next.drawings.filter(d => d.type === 'zone');
  s.frames.splice(s.frame + 1, 0, next);
  loadFrame(s, s.frame + 1);
  return true;
}

export function removeFrame(s) {
  if (s.frames.length < 2) return false;
  s.frames.splice(s.frame, 1);
  loadFrame(s, Math.min(s.frame, s.frames.length - 1));
  return true;
}

/** t: 0 … kare sayısı − 1 arasında kesirli konum. */
export function positionsAt(s, t) {
  t = clamp(t, 0, s.frames.length - 1);
  const i = Math.floor(t), j = Math.min(i + 1, s.frames.length - 1);
  const k = t - i, e = k * k * (3 - 2 * k), a = s.frames[i], b = s.frames[j];
  const mix = (p, q) => ({ x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e });
  const players = {};
  s.players.filter(p => p.onField).forEach(p => {
    players[p.id] = p.gk ? GOAL[p.team] : mix(a.positions[p.id] || p, b.positions[p.id] || p);
  });
  return { index: i, players, ball: mix(a.ball, b.ball), drawings: a.drawings };
}

/* ---------- Durum ---------- */

export function defaultState(size = 7) {
  const squad = team => NAMES[team].map((name, i) => ({
    id: uid(), team, name, number: i + 1,
    role: i === 0 ? 'Kaleci' : i < 4 ? 'Defans' : i < 7 ? 'Ortasaha' : 'Forvet',
    onField: i < size, gk: i === 0, x: 50, y: 50,
  }));
  const s = {
    size, players: [...squad('home'), ...squad('away')], drawings: [], markings: [], notes: '',
    formations: { home: FORMATIONS[size][0], away: FORMATIONS[size][0] },
    colors: { ...DEFAULT_COLORS }, settings: { awayOpacity: .55, showAway: true },
    ball: { x: 58, y: 50, show: true },
    match: { opponent: '', date: '', time: '', venue: '' }, frames: [], frame: 0,
  };
  applyFormation(s, 'home', s.formations.home);
  applyFormation(s, 'away', s.formations.away);
  syncFrame(s);
  return s;
}

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const list = v => Array.isArray(v) ? v : [];
const text = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const hex = (v, fallback) => /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
const coord = (v, fallback = 50) => Number.isFinite(v) ? clamp(v, 0, 100) : fallback;
const safeId = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);

function cleanDrawing(d) {
  if (!isObj(d) || !['arrow', 'zone', 'free'].includes(d.type)) return null;
  const out = { id: safeId(d.id) ? d.id : uid(), type: d.type };
  if (d.type === 'free') {
    out.points = list(d.points).filter(p => isObj(p) && Number.isFinite(p.x) && Number.isFinite(p.y))
      .slice(0, 3000).map(p => ({ x: coord(p.x), y: coord(p.y) }));
    if (out.points.length < 2) return null;
  } else {
    if (![d.x1, d.y1, d.x2, d.y2].every(Number.isFinite)) return null;
    Object.assign(out, { x1: coord(d.x1), y1: coord(d.y1), x2: coord(d.x2), y2: coord(d.y2) });
  }
  if (d.type === 'arrow') out.kind = Object.hasOwn(ARROW_KINDS, d.kind) ? d.kind : 'run';
  if (hex(d.color)) out.color = hex(d.color);
  if (text(d.label, 24)) out.label = text(d.label, 24);
  return out;
}
const cleanDrawings = v => list(v).slice(0, 300).map(cleanDrawing).filter(Boolean);

/** Dışarıdan gelen veriyi doğrular; eski (v1) yedekleri de yükseltir. Geçersizse hata fırlatır. */
export function normalizeState(data) {
  const fail = () => { throw new Error('Geçersiz taktik dosyası'); };
  if (!isObj(data) || !Array.isArray(data.players) || !data.players.length || data.players.length > 200) fail();
  const size = SIZES.includes(+data.size) ? +data.size : fail();
  const ids = new Set(), count = { home: 0, away: 0 };
  const players = data.players.map(p => {
    if (!isObj(p) || !safeId(p.id) || ids.has(p.id) || !['home', 'away'].includes(p.team)
      || typeof p.name !== 'string' || !p.name.trim() || !Number.isFinite(+p.number)) fail();
    ids.add(p.id);
    const onField = p.onField === true && count[p.team] < size;
    if (onField) count[p.team]++;
    return {
      id: p.id, team: p.team, name: text(p.name.trim(), 24), number: clamp(Math.round(+p.number), 0, 99),
      role: ROLES.includes(p.role) ? p.role : 'Ortasaha', onField, gk: onField && p.gk === true,
      x: coord(p.x), y: coord(p.y),
    };
  });
  const known = id => typeof id === 'string' && ids.has(id);
  const formation = v => text(v, 24) || FORMATIONS[size][0];
  const settings = isObj(data.settings) ? data.settings : {};
  const match = isObj(data.match) ? data.match : {};
  const ball = isObj(data.ball) ? data.ball : { show: false };
  const s = {
    size, players, drawings: cleanDrawings(data.drawings),
    markings: list(data.markings).filter(m => isObj(m) && known(m.home) && known(m.away))
      .map(m => ({ id: safeId(m.id) ? m.id : uid(), home: m.home, away: m.away })),
    notes: text(data.notes, NOTES_LIMIT),
    formations: { home: formation(data.formations?.home ?? data.formation), away: formation(data.formations?.away) },
    colors: { home: hex(data.colors?.home, DEFAULT_COLORS.home), away: hex(data.colors?.away, DEFAULT_COLORS.away) },
    settings: { awayOpacity: clamp(Number(settings.awayOpacity) || .55, .35, 1), showAway: settings.showAway !== false },
    ball: { x: coord(ball.x, 58), y: coord(ball.y), show: ball.show !== false },
    match: {
      opponent: text(match.opponent, 30), venue: text(match.venue, 40),
      date: /^\d{4}-\d\d-\d\d$/.test(match.date) ? match.date : '', time: /^\d\d:\d\d$/.test(match.time) ? match.time : '',
    },
    frames: [], frame: 0,
  };
  s.frames = list(data.frames).slice(0, MAX_FRAMES).filter(isObj).map(f => ({
    positions: Object.fromEntries(Object.entries(isObj(f.positions) ? f.positions : {})
      .filter(([id, p]) => known(id) && isObj(p)).map(([id, p]) => [id, { x: coord(p.x), y: coord(p.y) }])),
    ball: { x: coord(f.ball?.x, 58), y: coord(f.ball?.y) }, drawings: cleanDrawings(f.drawings),
  }));
  s.frame = Number.isInteger(data.frame) ? clamp(data.frame, 0, Math.max(0, s.frames.length - 1)) : 0;
  if (!isObj(data.formations)) upgradeV1Layout(s);
  lockKeepers(s);
  syncFrame(s);
  return s;
}

/**
 * v1'de iki takımın hazır dizilişleri üst üste biniyordu. Oyuncuları elle taşınmamış
 * takım yeni dizilişe geçirilir; taşınmış konumlara dokunulmaz.
 */
function upgradeV1Layout(s) {
  for (const team of ['home', 'away']) {
    const field = starters(s, team);
    const match = FORMATIONS[s.size].find(name => {
      const lines = name.split('-').map(Number);
      const old = [{ x: 50, y: 93 }, ...lines.flatMap((n, row) => Array.from({ length: n }, (_, i) => ({ x: (i + 1) * 100 / (n + 1), y: 78 - row * (58 / Math.max(1, lines.length - 1)) })))];
      return field.length === old.length && field.every((p, i) => {
        const c = team === 'away' ? mirror(old[i]) : old[i];
        return Math.abs(p.x - c.x) < .01 && Math.abs(p.y - c.y) < .01;
      });
    });
    if (match) applyFormation(s, team, match);
  }
}

/* ---------- Paylaşım linki ---------- */

const toB64 = bytes => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function pump(bytes, transform, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader(), chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error('Link çok büyük'); }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function encodePlan(plan) {
  const s = clone(plan.state), short = new Map(s.players.map((p, i) => [p.id, `p${i}`]));
  s.players.forEach(p => { p.id = short.get(p.id); });
  s.markings = s.markings.map(m => ({ home: short.get(m.home), away: short.get(m.away) }));
  s.drawings.forEach(d => delete d.id);
  s.frames.forEach(f => {
    f.positions = Object.fromEntries(Object.entries(f.positions).map(([id, p]) => [short.get(id), p]));
    f.drawings.forEach(d => delete d.id);
  });
  if (s.frames.length < 2) delete s.frames;
  const json = JSON.stringify({ name: plan.name, state: s }, (_, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'undefined') return 'j' + toB64(bytes);
  return 'z' + toB64(await pump(bytes, new CompressionStream('deflate-raw')));
}

export async function decodePlan(code) {
  let bytes = fromB64(code.slice(1));
  if (code[0] === 'z') bytes = await pump(bytes, new DecompressionStream('deflate-raw'), 2_000_000);
  else if (code[0] !== 'j') throw new Error('Geçersiz link');
  const data = JSON.parse(new TextDecoder().decode(bytes));
  return { name: text(data?.name, 40) || 'Paylaşılan taktik', state: normalizeState(data?.state) };
}

/* ---------- Çizim geometrisi ---------- */

// Saha 1000×1400 birimdir; mesafeler genişliğin yüzdesi olarak ölçülür.
export const distance = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.4);
export function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = (b.y - a.y) * 1.4, l2 = dx * dx + dy * dy;
  if (!l2) return distance(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * 1.4 * dy) / l2, 0, 1);
  return Math.hypot(p.x - a.x - t * dx, (p.y - a.y) * 1.4 - t * dy);
}
const rect = d => ({ l: Math.min(d.x1, d.x2), r: Math.max(d.x1, d.x2), t: Math.min(d.y1, d.y2), b: Math.max(d.y1, d.y2) });
export function zonesOverlap(a, b) {
  const x = rect(a), y = rect(b);
  return x.l < y.r && x.r > y.l && x.t < y.b && x.b > y.t;
}
export function validDrawing(d, others) {
  if (d.type === 'free') return d.points.length > 2 ? '' : 'short';
  if (distance({ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }) <= 3) return 'short';
  return d.type === 'zone' && others.some(o => o.type === 'zone' && o.id !== d.id && zonesOverlap(d, o)) ? 'overlap' : '';
}
function hits(d, p) {
  if (d.type === 'zone') { const r = rect(d); return p.x >= r.l && p.x <= r.r && p.y >= r.t && p.y <= r.b; }
  if (d.type === 'free') return d.points.slice(1).some((q, i) => segmentDistance(p, d.points[i], q) < 4);
  return segmentDistance(p, { x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }) < 4;
}
/** Üstteki çizimi bulur; çizgiler, altlarındaki alandan önce gelir. */
export function drawingAt(drawings, p) {
  const found = [...drawings].reverse().filter(d => hits(d, p));
  return found.find(d => d.type !== 'zone') || found[0];
}
export function handlesOf(d) {
  if (d.type === 'free') return [];
  const keys = d.type === 'arrow' ? [['x1', 'y1'], ['x2', 'y2']] : [['x1', 'y1'], ['x2', 'y1'], ['x1', 'y2'], ['x2', 'y2']];
  return keys.map(k => ({ keys: k, x: d[k[0]], y: d[k[1]] }));
}
export function shiftDrawing(d, dx, dy) {
  const pts = d.type === 'free' ? d.points : [{ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  dx = clamp(dx, Math.min(0, 2 - Math.min(...xs)), Math.max(0, 98 - Math.max(...xs)));
  dy = clamp(dy, Math.min(0, 2 - Math.min(...ys)), Math.max(0, 98 - Math.max(...ys)));
  if (d.type === 'free') return { ...d, points: d.points.map(p => ({ x: p.x + dx, y: p.y + dy })) };
  return { ...d, x1: d.x1 + dx, x2: d.x2 + dx, y1: d.y1 + dy, y2: d.y2 + dy };
}

/** Ekran ve PNG aynı çizim kodunu kullanır. */
export function drawingSvg(d, oy = 0) {
  const n = v => Math.round(v * 10) / 10, X = x => n(x * 10), Y = y => n(oy + y * 14);
  const label = (x, y) => d.label ? `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="30" font-weight="700" fill="#fff" stroke="#07110e" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${esc(d.label)}</text>` : '';
  if (d.type === 'zone') {
    const r = rect(d), c = d.color || '#d7ff56';
    return `<rect x="${X(r.l)}" y="${Y(r.t)}" width="${n((r.r - r.l) * 10)}" height="${n((r.b - r.t) * 14)}" rx="22" fill="${c}" fill-opacity=".19" stroke="${c}" stroke-width="5" stroke-dasharray="14 10"/>${label((r.l + r.r) * 5, oy + r.t * 14 + 40)}`;
  }
  if (d.type === 'free') {
    const path = d.points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x)} ${Y(p.y)}`).join(' ');
    return `<path d="${path}" fill="none" stroke="${d.color || '#fff59d'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>${label(d.points[0].x * 10, oy + d.points[0].y * 14 - 18)}`;
  }
  const k = ARROW_KINDS[d.kind] || ARROW_KINDS.run, c = d.color || k.color;
  const x1 = d.x1 * 10, y1 = oy + d.y1 * 14, x2 = d.x2 * 10, y2 = oy + d.y2 * 14;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const head = Math.min(len, 24 + k.width * 1.6), half = head * .5, bx = x2 - ux * head, by = y2 - uy * head;
  return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(bx)}" y2="${n(by)}" stroke="${c}" stroke-width="${k.width}"${k.dash ? ` stroke-dasharray="${k.dash}"` : ''}/><path d="M${n(x2)} ${n(y2)}L${n(bx - uy * half)} ${n(by + ux * half)}L${n(bx + uy * half)} ${n(by - ux * half)}Z" fill="${c}"/>${label((x1 + x2) / 2, (y1 + y2) / 2 - 16)}`;
}

/* ---------- Renk ve metin ---------- */

const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const colorDistance = (a, b) => { const y = rgb(b); return Math.hypot(...rgb(a).map((v, i) => v - y[i])); };
export const luminance = h => rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; })
  .reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
export const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const PITCH = '#176a43';
export const readableOnPitch = c => colorDistance(c, PITCH) >= 85 && contrast(c, PITCH) >= 1.45;
export function autoAway(home) {
  const score = c => colorDistance(home, c) * 1.5 + colorDistance(PITCH, c) + contrast(home, c) * 35 + contrast(PITCH, c) * 20;
  return ['#ff735f', '#55a8ff', '#ffd43b', '#f2f2f2', '#b77cff', '#ff8bd5', '#ff9d3d', '#17233d'].sort((a, b) => score(b) - score(a))[0];
}

export function wrapNotes(value, max = 92) {
  const out = [];
  String(value || '').split('\n').forEach(par => {
    let line = '';
    par.split(/\s+/).filter(Boolean).flatMap(w => w.match(new RegExp(`.{1,${max}}`, 'gu'))).forEach(word => {
      if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    });
    if (line) out.push(line);
  });
  return out;
}

export function matchLine(match) {
  const date = match.date ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(new Date(`${match.date}T00:00`)) : '';
  return [date, match.time, match.venue].filter(Boolean).join(' · ');
}
