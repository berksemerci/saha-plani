import { clone, syncFrame, addFrame, goFrame, outfield, lockKeepers, uid } from './core.js';

const run = (x1, y1, x2, y2) => ({ type: 'arrow', kind: 'run', x1, y1, x2, y2 });
const pass = (x1, y1, x2, y2) => ({ type: 'arrow', kind: 'pass', x1, y1, x2, y2 });
const shot = (x1, y1, x2, y2) => ({ type: 'arrow', kind: 'shot', x1, y1, x2, y2 });
const zone = (x1, y1, x2, y2, label) => ({ type: 'zone', x1, y1, x2, y2, label });

/*
 * Koordinatlar önem sırasındadır: 5v5'te ilk 4, 11v11'de 10 nokta kullanılır.
 * Bu yüzden oklar ve sonraki kareler yalnızca ilk 4 oyuncuya bağlıdır.
 */
export const TEMPLATES = [
  {
    id: 'corner', name: 'Hücum korneri', desc: 'Ön direk, penaltı noktası ve arka direk koşuları.',
    notes: 'Kullanan oyuncu ön direğe keser.\nÜç koşu aynı anda başlar.\nGeride kalanlar kontraya karşı bekler.',
    ball: [96, 5],
    home: [[92, 9], [66, 24], [50, 27], [32, 22], [50, 55], [78, 24], [28, 52], [72, 52], [18, 30], [50, 40]],
    away: [[60, 11], [40, 11], [50, 17], [68, 15], [32, 14], [58, 32], [42, 34], [76, 14], [24, 22], [50, 47]],
    drawings: [pass(92, 4, 70, 5), run(66, 21, 67, 10), run(50, 24, 50, 12), run(32, 19, 42, 8)],
    next: [{ ball: [64, 5], home: { 1: [67, 6], 2: [48, 25], 3: [33, 7] }, drawings: [shot(63, 5, 54, 3)] }],
  },
  {
    id: 'corner-def', name: 'Korner savunması', desc: 'Kale önünde alan, ön ve arka direkte birer oyuncu.',
    notes: 'Ön direk ve arka direk boş kalmaz.\nTop uzaklaşınca hep birlikte öne çıkılır.',
    ball: [96, 95],
    home: [[60, 90], [40, 90], [50, 83], [66, 82], [34, 82], [50, 72], [76, 86], [62, 71], [38, 71], [50, 56]],
    away: [[92, 91], [58, 76], [42, 76], [28, 86], [50, 65], [74, 76], [26, 74], [66, 62], [34, 62], [50, 46]],
    drawings: [zone(30, 78, 70, 96, 'Kale önü')], next: [],
  },
  {
    id: 'freekick', name: 'Serbest vuruş', desc: 'Kısa pas ve ikinci oyuncunun şutu.',
    notes: 'Birinci oyuncu topa dokunur, ikinci oyuncu vurur.\nİki oyuncu dönen top için ceza sahasına girer.',
    ball: [42, 30],
    home: [[38, 35], [54, 36], [70, 26], [26, 24], [50, 54], [80, 36], [30, 50], [70, 50], [16, 34], [50, 66]],
    away: [[40, 20], [48, 20], [70, 18], [27, 16], [56, 20], [62, 28], [34, 14], [80, 28], [18, 26], [50, 45]],
    drawings: [pass(43, 30, 54, 31), shot(54, 30, 57, 4), run(70, 23, 62, 11), run(26, 21, 38, 9)],
    next: [{ ball: [54, 31], home: { 2: [64, 12], 3: [41, 10] }, drawings: [shot(54, 30, 57, 4)] }],
  },
  {
    id: 'press', name: 'Yüksek pres', desc: 'Rakibi kanada sıkıştırma ve pas yollarını kapatma.',
    notes: 'Top kanada gidince pres başlar.\nEn yakın oyuncu topa, diğerleri pas yollarına çıkar.\nSavunma hattı orta sahaya kadar yükselir.',
    ball: [24, 19],
    home: [[36, 28], [54, 24], [22, 38], [50, 56], [48, 40], [76, 34], [30, 58], [70, 58], [66, 44], [50, 70]],
    away: [[20, 18], [74, 17], [38, 38], [62, 34], [12, 32], [48, 14], [88, 30], [34, 50], [60, 50], [80, 46]],
    drawings: [run(34, 26, 25, 20), run(52, 22, 40, 12), run(21, 35, 17, 25), zone(6, 10, 44, 34, 'Pres bölgesi')],
    next: [{ ball: [24, 19], home: { 0: [27, 23], 1: [40, 14], 2: [17, 27], 3: [44, 46] }, drawings: [] }],
  },
  {
    id: 'buildup', name: 'Geriden oyun kurma', desc: 'Kaleciden başlayıp kanatta biten pas zinciri.',
    notes: 'Stoperler açılır, orta saha topu almaya gelir.\nBaskı gelirse kaleciye dönülür.',
    ball: [50, 89],
    home: [[26, 80], [74, 80], [50, 65], [50, 32], [14, 56], [86, 56], [34, 46], [66, 46], [22, 32], [78, 32]],
    away: [[42, 73], [60, 56], [40, 26], [60, 24], [58, 74], [26, 42], [74, 40], [50, 45], [22, 22], [78, 22]],
    drawings: [pass(47, 88, 29, 81), pass(29, 78, 46, 67), run(50, 30, 50, 17)],
    next: [
      { ball: [29, 81], home: { 2: [46, 63] }, drawings: [pass(29, 78, 44, 66)] },
      { ball: [46, 59], home: { 0: [30, 74], 2: [46, 63], 3: [50, 18] }, drawings: [pass(46, 57, 50, 22)] },
    ],
  },
  {
    id: 'counter', name: 'Kontra atak', desc: 'Top kazanıldıktan sonra üç adımda hücuma çıkış.',
    notes: 'İlk pas ileri oynanır.\nKanat oyuncuları çizgiye açılıp derine koşar.\nHücum birkaç pasta bitirilir.',
    ball: [50, 65],
    home: [[50, 70], [20, 58], [80, 58], [50, 44], [36, 80], [64, 80], [34, 66], [66, 66], [20, 78], [80, 78]],
    away: [[36, 58], [64, 58], [38, 26], [62, 26], [50, 56], [26, 46], [74, 46], [50, 34], [22, 32], [78, 32]],
    drawings: [pass(50, 63, 50, 48), run(20, 55, 14, 37), run(80, 55, 86, 37)],
    next: [
      { ball: [50, 40], home: { 0: [50, 63], 1: [13, 34], 2: [87, 34] }, drawings: [pass(52, 39, 84, 32), run(14, 31, 38, 14)] },
      { ball: [77, 24], home: { 0: [50, 42], 1: [40, 14], 2: [80, 22], 3: [54, 24] }, drawings: [pass(76, 22, 44, 12), shot(41, 11, 48, 4)] },
    ],
  },
];

/** Kadroyu koruyup şablonu uygular; kaynak durumu değiştirmez. */
export function buildFromTemplate(source, id) {
  const t = TEMPLATES.find(x => x.id === id), s = clone(source);
  const stamp = ds => ds.map(d => ({ id: uid(), ...d }));
  s.settings.showAway = true;
  s.markings = [];
  s.frames = [];
  s.frame = 0;
  lockKeepers(s, true);
  let slots = [];
  for (const team of ['home', 'away']) {
    // Geride kalan noktalar savunmacılara, öndekiler forvetlere düşer.
    const own = team === 'home' ? 1 : -1, players = outfield(s, team);
    const spots = t[team].slice(0, players.length).map(([x, y], slot) => ({ x, y, slot })).sort((a, b) => (b.y - a.y) * own);
    players.forEach((p, i) => { const c = spots[i]; if (c) { p.x = c.x; p.y = c.y; if (team === 'home') slots[c.slot] = p; } });
  }
  s.ball = { x: t.ball[0], y: t.ball[1], show: true };
  s.drawings = stamp(t.drawings);
  s.notes = t.notes;
  syncFrame(s);
  for (const step of t.next) {
    addFrame(s);
    s.ball.x = step.ball[0]; s.ball.y = step.ball[1];
    for (const [slot, [x, y]] of Object.entries(step.home)) if (slots[slot]) Object.assign(slots[slot], { x, y });
    s.drawings = [...s.drawings, ...stamp(step.drawings)];
    syncFrame(s);
  }
  goFrame(s, 0);
  return { name: t.name, state: s };
}
