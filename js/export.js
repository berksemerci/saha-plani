import { esc, luminance, wrapNotes, drawingSvg, findPlayer, matchLine } from './core.js';

export const BALL_SVG = '<circle r="17" fill="#fff" stroke="#111" stroke-width="2.5"/><path d="M0 -7L6.7 -2.2L4.1 5.7H-4.1L-6.7 -2.2Z" fill="#111"/><path d="M0 -7V-16M6.7 -2.2L15 -5M4.1 5.7L9.5 13M-4.1 5.7L-9.5 13M-6.7 -2.2L-15 -5" stroke="#111" stroke-width="2.5"/>';
const cut = (s, n) => s.length > n ? `${s.slice(0, n - 1)}…` : s;

export function exportSvg(plan) {
  const s = plan.state, OY = 130, line = '#edf5e9cc', { home, away } = s.colors, showAway = s.settings.showAway;
  const T = (x, y, size, fill, body, extra = '') => `<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" fill="${fill}" ${extra}>${body}</text>`;
  const notes = wrapNotes(s.notes), noteLines = notes.length ? notes : ['Taktik notu eklenmedi.'];
  const notesY = OY + 1415, notesH = 78 + noteLines.length * 24, H = notesY + notesH + 50;
  const stripes = Array.from({ length: 10 }, (_, i) => `<rect x="0" y="${OY + i * 140}" width="1000" height="140" fill="${i % 2 ? '#196f47' : '#176a43'}"/>`).join('');
  const zones = s.drawings.filter(d => d.type === 'zone'), lines = s.drawings.filter(d => d.type !== 'zone');
  const markings = showAway ? s.markings.map(m => {
    const a = findPlayer(s, m.home), b = findPlayer(s, m.away);
    return a?.onField && b?.onField ? `<line x1="${a.x * 10}" y1="${OY + a.y * 14}" x2="${b.x * 10}" y2="${OY + b.y * 14}" stroke="#ffe2dc" stroke-width="6" stroke-dasharray="14 12" opacity=".85"/>` : '';
  }).join('') : '';
  const players = s.players.filter(p => p.onField && (showAway || p.team === 'home')).map(p => {
    const c = p.team === 'home' ? home : away, name = cut(p.name, 16), w = Math.max(70, name.length * 9.5 + 16);
    return `<g transform="translate(${p.x * 10} ${OY + p.y * 14})" opacity="${p.team === 'away' ? s.settings.awayOpacity : 1}"><circle r="31" cy="5" fill="#07110e" opacity=".45"/><circle r="29" fill="${c}" stroke="#fff" stroke-width="3"/>${T(0, 9, 25, luminance(c) > .45 ? '#102014' : '#fff', p.number, 'text-anchor="middle" font-weight="900"')}<rect x="${-w / 2}" y="36" width="${w}" height="28" rx="8" fill="#07110e" fill-opacity=".91"/>${T(0, 56, 16, '#fff', esc(name), 'text-anchor="middle" font-weight="700"')}</g>`;
  }).join('');
  const ball = s.ball.show ? `<g transform="translate(${s.ball.x * 10} ${OY + s.ball.y * 14})">${BALL_SVG}</g>` : '';
  const stamp = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
  const shape = showAway ? `${s.formations.home} / ${s.formations.away}` : s.formations.home;
  const step = s.frames.length > 1 ? ` · Kare ${s.frame + 1}/${s.frames.length}` : '';
  const legend = `<circle cx="752" cy="46" r="11" fill="${home}"/>${T(774, 52, 17, '#eaf0ed', 'Bizim takım')}${showAway ? `<circle cx="752" cy="80" r="11" fill="${away}"/>${T(774, 86, 17, '#eaf0ed', esc(cut(s.match.opponent || 'Rakip', 20)))}` : ''}`;
  const tspans = noteLines.map((t, i) => `<tspan x="58" dy="${i ? 24 : 0}">${esc(t)}</tspan>`).join('');
  const goals = [10, 1358].map(y => `<rect x="420" y="${OY + y}" width="160" height="32" fill="url(#net)"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${H}" viewBox="0 0 1000 ${H}"><defs><pattern id="net" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 0H18M0 0V18" fill="none" stroke="#e8f3e466" stroke-width="2"/></pattern></defs><rect width="1000" height="${H}" fill="#08140f"/>${T(40, 48, 31, '#f3f7f2', 'SAHA PLANI', 'font-weight="900"')}${T(40, 78, 18, '#c6d4cd', `${esc(plan.name)} · ${s.size}v${s.size} · ${esc(shape)}${step}`)}${T(40, 105, 17, '#91a69c', esc(matchLine(s.match)))}${legend}${stripes}${goals}<g fill="none" stroke="${line}" stroke-width="4" transform="translate(0 ${OY})"><rect x="30" y="42" width="940" height="1316"/><line x1="30" y1="700" x2="970" y2="700"/><circle cx="500" cy="700" r="100"/><rect x="250" y="42" width="500" height="224"/><rect x="370" y="42" width="260" height="98"/><rect x="420" y="10" width="160" height="32"/><path d="M408 266A135 135 0 0 0 592 266"/><rect x="250" y="1134" width="500" height="224"/><rect x="370" y="1260" width="260" height="98"/><rect x="420" y="1358" width="160" height="32"/><path d="M408 1134A135 135 0 0 1 592 1134"/><path d="M30 60A18 18 0 0 0 48 42M952 42A18 18 0 0 0 970 60M30 1340A18 18 0 0 1 48 1358M952 1358A18 18 0 0 1 970 1340"/></g><g fill="${line}" transform="translate(0 ${OY})"><circle cx="500" cy="700" r="5"/><circle cx="500" cy="168" r="5"/><circle cx="500" cy="1232" r="5"/></g>${[...zones, ...lines].map(d => drawingSvg(d, OY)).join('')}${markings}${players}${ball}<rect x="30" y="${notesY}" width="940" height="${notesH}" rx="16" fill="#10211b" stroke="#2b493d" stroke-width="2"/>${T(58, notesY + 34, 14, '#b9f34a', 'TAKTİK NOTLARI', 'font-weight="800" letter-spacing="2"')}${T(58, notesY + 64, 17, '#e1e9e5', tspans)}${T(40, H - 18, 14, '#72877e', `${stamp} · sahaplani.online`)}</svg>`;
  return { svg, width: 1000, height: H };
}

export async function renderPng(plan) {
  const { svg, width, height } = exportSvg(plan);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = url; });
    // iOS Safari yaklaşık 16,7 milyon pikselden büyük tuvalleri çizemez.
    const scale = Math.min(2, Math.sqrt(16e6 / (width * height))), canvas = document.createElement('canvas');
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('PNG oluşturulamadı');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
