import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/core.js';
import { TEMPLATES, buildFromTemplate } from '../js/templates.js';
import { loadLibrary, saveLibrary, parseBackup } from '../js/store.js';
import { exportSvg } from '../js/export.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const keeperOk = s => ['home', 'away'].forEach(t => { const k = c.keeperOf(s, t); assert.deepEqual({ x: k.x, y: k.y }, c.GOAL[t]); });

test('her diziliş kadro sayısına uyar ve oyuncular çakışmaz', () => {
  for (const size of c.SIZES) for (const h of c.FORMATIONS[size]) for (const a of c.FORMATIONS[size]) {
    assert.equal(h.split('-').reduce((x, y) => x + +y, 0), size - 1, h);
    const s = c.defaultState(size);
    c.applyFormation(s, 'home', h); c.applyFormation(s, 'away', a);
    const ps = s.players.filter(p => p.onField);
    assert.equal(ps.length, size * 2);
    ps.forEach((p, i) => ps.slice(i + 1).forEach(q => assert.ok(c.distance(p, q) >= 11, `${size} ${h}/${a}: ${p.name}-${q.name} ${c.distance(p, q)}`)));
    keeperOk(s);
  }
});

test('kaleci taşınamaz; değişen kaleci kalede kalır', () => {
  const s = c.defaultState(7), k = c.keeperOf(s, 'home'), sub = s.players.find(p => p.team === 'home' && !p.onField);
  assert.equal(c.movePlayer(s, k.id, 20, 20), false);
  assert.ok(c.substitute(s, k.id, sub.id));
  assert.equal(c.keeperOf(s, 'home').id, sub.id);
  c.applyFormation(s, 'home', '3-2-1');
  assert.equal(c.keeperOf(s, 'home').id, sub.id);
  keeperOk(s);
  k.onField = false; s.players.find(p => p.id === sub.id).x = 10;
  keeperOk(c.normalizeState(c.clone(s)));
});

test('format değişince kaleci korunur ve kadro tamamlanır', () => {
  const s = c.defaultState(11);
  for (const n of [5, 11, 6, 9]) { c.resizeSquad(s, n); assert.equal(c.starters(s, 'home').length, n); assert.equal(c.keeperOf(s, 'home').role, 'Kaleci'); keeperOk(s); }
});

test('kaleci yedeğe çekilince yerine sessizce başka mevki geçmez', () => {
  const s = c.defaultState(7);
  c.toggleField(s, c.keeperOf(s, 'home').id);
  c.applyFormation(s, 'home', '3-2-1');
  assert.equal(c.keeperOf(s, 'home'), undefined);
  assert.ok(c.toggleField(s, s.players[0].id));
  keeperOk(s);
});

test('bozuk veri reddedilir, zararlı alanlar temizlenir', () => {
  for (const bad of [null, {}, { players: [] }, { size: 7, players: [{ id: 'a' }] }]) assert.throws(() => c.normalizeState(bad));
  const s = c.defaultState();
  s.colors.home = '"><script>'; s.drawings = [{ id: '"x', type: 'arrow', x1: 1, y1: 1, x2: 9, y2: 9, color: 'red"', kind: 'constructor' }];
  const n = c.normalizeState(s);
  assert.equal(n.colors.home, '#d8ff52');
  assert.equal(n.drawings[0].kind, 'run'); assert.equal(n.drawings[0].color, undefined); assert.match(n.drawings[0].id, /^[\w-]+$/);
  s.players[0].id = 'a"b';
  assert.throws(() => c.normalizeState(s));
});

test('v1 kaydı kayıpsız yükseltilir', () => {
  const s = c.defaultState(7);
  const v1 = { size: 7, players: s.players.map(({ gk, ...p }) => p), drawings: [{ id: 'd', type: 'arrow', x1: 5, y1: 5, x2: 30, y2: 30 }], markings: [], notes: 'eski not', formation: '3-2-1', colors: s.colors, settings: s.settings };
  const lib = loadLibrary(memory({ 'saha-plani-v1': JSON.stringify(v1) })), n = lib.plans[0].state;
  assert.equal(n.notes, 'eski not'); assert.equal(n.formations.home, '3-2-1'); assert.equal(n.drawings.length, 1); assert.equal(n.ball.show, false);
  assert.equal(n.players[3].x, s.players[3].x);
  assert.equal(parseBackup(v1).plans.length, 1);
});

test('v1: dokunulmamış diziliş ayrılır, elle taşınmış takım korunur', () => {
  const s = c.defaultState(7), y = [93, 78, 78, 49, 49, 49, 20], X = [50, 100 / 3, 200 / 3, 25, 50, 75, 50];
  for (const t of ['home', 'away']) c.starters(s, t).forEach((p, i) => Object.assign(p, t === 'home' ? { x: X[i], y: y[i] } : { x: 100 - X[i], y: 100 - y[i] }));
  delete s.formations; delete s.frames;
  const n = c.normalizeState(c.clone(s));
  assert.ok(c.starters(n, 'home').every(p => p.y > 50) && c.starters(n, 'away').every(p => p.y < 50));
  s.players[5].x = 40;
  assert.equal(c.normalizeState(s).players[5].y, 49);
});

test('kitaplık kaydı ve bozuk plan', () => {
  const st = memory(), lib = loadLibrary(st);
  lib.plans.push({ ...lib.plans[0], id: 'iki', name: 'İki' });
  assert.ok(saveLibrary(lib, st));
  assert.equal(loadLibrary(st).plans.length, 2);
  lib.plans[1] = { id: 'x', name: 'bozuk', state: {} };
  saveLibrary(lib, st);
  assert.equal(loadLibrary(st).plans.length, 1);
  assert.ok(st.m.has('saha-plani-bozuk'));
});

test('kareler: ekleme, geçiş, ara konum, değişiklik', () => {
  const s = c.defaultState(7), p = c.outfield(s, 'home')[0], x0 = p.x;
  c.addFrame(s); c.movePlayer(s, p.id, 90, 60); c.syncFrame(s);
  c.goFrame(s, 0); assert.equal(p.x, x0);
  assert.equal(c.positionsAt(s, .5).players[p.id].x, (x0 + 90) / 2);
  assert.equal(c.positionsAt(s, -.01).index, 0);
  const sub = s.players.find(q => q.team === 'home' && !q.onField);
  c.substitute(s, p.id, sub.id); c.syncFrame(s); c.goFrame(s, 1);
  assert.equal(sub.x, 90);
  keeperOk(s);
  assert.ok(c.removeFrame(s)); assert.equal(s.frames.length, 1); assert.equal(c.removeFrame(s), false);
});

test('link gidiş dönüşü', async () => {
  const { state } = buildFromTemplate(c.defaultState(11), 'counter');
  state.match.opponent = 'Çınarspor';
  const h = state.players.find(p => p.team === 'home').id, a = state.players.find(p => p.team === 'away').id;
  state.markings = [{ id: 'm', home: h, away: a }];
  const code = await c.encodePlan({ name: 'Şampiyonluk', state }), back = await c.decodePlan(code);
  assert.ok(code.length < 4000, `${code.length}`);
  assert.equal(back.name, 'Şampiyonluk'); assert.equal(back.state.match.opponent, 'Çınarspor');
  assert.equal(back.state.frames.length, state.frames.length);
  assert.equal(back.state.settings.awayOpacity, .55);
  assert.equal(back.state.markings[0].home, back.state.players.find(p => p.team === 'home').id);
  await assert.rejects(c.decodePlan(code.slice(0, 60)));
});

test('şablonlar her formatta geçerli ve oyuncular ayrı', () => {
  for (const size of c.SIZES) for (const t of TEMPLATES) {
    const src = c.defaultState(size), before = JSON.stringify(src), { state: s } = buildFromTemplate(src, t.id);
    assert.equal(JSON.stringify(src), before);
    keeperOk(c.normalizeState(c.clone(s)));
    s.frames.forEach((f, i) => {
      const ps = Object.values(f.positions);
      ps.forEach((p, a) => ps.slice(a + 1).forEach(q => assert.ok(c.distance(p, q) > 7, `${t.id} ${size} kare ${i + 1}: ${JSON.stringify([p, q])}`)));
    });
  }
});

test('özel diziliş aynı konumları geri getirir', () => {
  const s = c.defaultState(7), p = c.outfield(s, 'home')[2];
  c.movePlayer(s, p.id, 11, 66);
  const custom = c.captureFormation(s, 'home', 'Dar');
  c.applyFormation(s, 'home', '3-2-1');
  assert.ok(c.applyFormation(s, 'home', 'Dar', [custom]));
  assert.deepEqual([p.x, p.y], [11, 66]);
});

test('uzun notlar görselde kesilmez', () => {
  const state = c.defaultState();
  state.notes = Array.from({ length: 40 }, (_, i) => `satır-${i}`).join('\n');
  const { svg, height } = exportSvg({ name: 'A & B', state });
  assert.ok(svg.includes('satır-39') && svg.includes('A &amp; B') && height > 2400);
  assert.deepEqual(c.wrapNotes('a'.repeat(200)).map(l => l.length), [92, 92, 16]);
});

test('çizim taşıma ve alan kesişmesi', () => {
  const z = { id: 'z', type: 'zone', x1: 10, y1: 10, x2: 30, y2: 30 };
  assert.deepEqual(c.shiftDrawing(z, -50, 0), { ...z, x1: 2, x2: 22 });
  assert.equal(c.validDrawing({ ...z, id: 'y', x1: 20 }, [z]), 'overlap');
  assert.equal(c.validDrawing(z, [z]), '');
});
