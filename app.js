import * as core from './js/core.js';
import { TEMPLATES, buildFromTemplate } from './js/templates.js';
import { loadLibrary, saveLibrary, makePlan, parseBackup, LIB_KEY } from './js/store.js';
import { renderPng, download, BALL_SVG } from './js/export.js';
import { initTour } from './js/tour.js';

const { esc, uid, clone, findPlayer, starters } = core;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

let lib = loadLibrary();
let plan = lib.plans.find(p => p.id === lib.activeId);
let state = plan.state;
let activeTeam = 'home', tool = 'move', arrowKind = 'run', drawColor = '';
let history = [], future = [], lastEdit = { key: '', at: 0 };
let drag = null, draft = null, edit = null, markFirst = null, selectedId = null;
let playback = null; // { time, last, raf, view }

/* ---------- Kayıt ve geri alma ---------- */

/** key verilirse, art arda gelen aynı türden değişiklikler tek geri alma adımı olur. */
function snapshot(key = '') {
  const now = Date.now(), same = key && lastEdit.key === key && now - lastEdit.at < 1200;
  lastEdit = { key, at: now };
  if (!same) pushHistory(JSON.stringify(state));
}
function pushHistory(json) {
  history.push(json);
  if (history.length > 60) history.shift();
  future = [];
  updateHistoryButtons();
}
function persist() {
  core.syncFrame(state);
  plan.state = state;
  plan.updatedAt = Date.now();
  if (!saveLibrary(lib)) toast('Kaydedilemedi: tarayıcı depolaması dolu veya kapalı');
}
function commit() { persist(); render(); }
function timeTravel(from, to) {
  stopPlayback();
  if (!from.length) return;
  to.push(JSON.stringify(state));
  state = JSON.parse(from.pop());
  lastEdit.key = '';
  selectedId = markFirst = null;
  commit();
}
const undo = () => timeTravel(history, future);
const redo = () => timeTravel(future, history);
function updateHistoryButtons() {
  $('#undoBtn').disabled = $('#boardUndoBtn').disabled = !history.length;
  $('#redoBtn').disabled = $('#boardRedoBtn').disabled = !future.length;
}

function openPlan(id) {
  stopPlayback();
  plan = lib.plans.find(p => p.id === id) || lib.plans[0];
  lib.activeId = plan.id;
  state = plan.state;
  history = []; future = []; lastEdit.key = '';
  selectedId = markFirst = null;
  activeTeam = 'home';
  saveLibrary(lib);
  render();
}
function addPlan(name, newState) {
  const p = makePlan(name, newState);
  lib.plans.push(p);
  openPlan(p.id);
}

/* ---------- Mesajlar ---------- */

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._x);
  t._x = setTimeout(() => t.classList.remove('show'), 2200);
}
function pitchMessage(msg) {
  const m = $('#pitchMessage');
  m.textContent = msg;
  m.hidden = false;
  clearTimeout(m._x);
  m._x = setTimeout(() => { m.hidden = true; }, 2400);
}
const KEEPER_MESSAGE = 'Kaleci kalede sabit. Değiştirmek için üzerine dokun.';

/* ---------- Çizim (render) ---------- */

const setValue = (el, value) => { if (el.value !== String(value)) el.value = value; };

function render() {
  const showAway = state.settings.showAway, root = document.documentElement.style;
  if (!showAway) { activeTeam = 'home'; if (tool === 'mark') tool = 'move'; }
  root.setProperty('--home', state.colors.home);
  root.setProperty('--away', state.colors.away);
  root.setProperty('--home-text', core.luminance(state.colors.home) > .35 ? '#16210d' : '#fff');
  root.setProperty('--away-text', core.luminance(state.colors.away) > .35 ? '#2a0f0a' : '#fff');
  root.setProperty('--away-opacity', state.settings.awayOpacity);
  setValue($('#homeColor'), state.colors.home);
  setValue($('#awayOpacity'), Math.round(state.settings.awayOpacity * 100));
  $('#awayOpacityValue').textContent = `${Math.round(state.settings.awayOpacity * 100)}%`;
  $('#showAwayToggle').checked = showAway;
  $('#awayVisibilitySettings').classList.toggle('is-disabled', !showAway);
  $('#awayFormationLabel').hidden = !showAway;
  for (const el of [$('.team-tab[data-team="away"]'), $('.tool[data-tool="mark"]'), $('.strategy-switch [data-strategy="man"]')]) el.disabled = !showAway;
  $$('.team-tab').forEach(b => b.classList.toggle('active', b.dataset.team === activeTeam));
  $('#planTitle').textContent = plan.name;
  $('#awayTabName').textContent = state.match.opponent || 'Rakip';
  $('#ballBtn').setAttribute('aria-pressed', state.ball.show);
  setValue($('#squadSize'), state.size);
  setValue($('#notes'), state.notes);
  setValue($('#matchOpponent'), state.match.opponent);
  setValue($('#matchVenue'), state.match.venue);
  setValue($('#matchDate'), state.match.date);
  setValue($('#matchTime'), state.match.time);
  updateHistoryButtons();
  renderTools();
  renderFormations();
  renderRoster();
  renderPlayers();
  renderDrawings();
  renderMatchups();
  renderFrames();
}

function renderTools() {
  $$('.tool[data-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.tool === tool);
    b.setAttribute('aria-pressed', b.dataset.tool === tool);
  });
  $('#pitch').dataset.tool = tool;
  renderContext();
}

const customsForSize = () => lib.customs.filter(c => c.size === state.size);
function renderFormations() {
  for (const [team, sel] of [['home', $('#formationSelect')], ['away', $('#awayFormationSelect')]]) {
    const current = state.formations[team];
    const names = [...new Set([...core.FORMATIONS[state.size], ...customsForSize().map(c => c.name), current])];
    sel.innerHTML = names.map(n => `<option ${n === current ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
}

function renderRoster() {
  const ps = state.players.filter(p => p.team === activeTeam), on = ps.filter(p => p.onField).length;
  $('#starterCount').textContent = `${on} sahada`;
  $('#benchCount').textContent = `${ps.length - on} yedek`;
  $('#rosterList').innerHTML = ps.map(p => {
    const name = esc(p.name);
    return `<div class="player-card ${p.team} ${p.onField ? '' : 'bench'}" data-id="${p.id}"><div class="mini-shirt">${p.number}</div><div class="player-meta player-edit-trigger" role="button" tabindex="0" aria-label="${name} oyuncusunu düzenle"><strong>${name}</strong><small>${p.role}</small></div><div class="card-actions"><button class="toggle-field ${p.onField ? 'on-field' : ''}" title="${p.onField ? 'Yedeğe çek' : 'Sahaya al'}" aria-label="${name}: ${p.onField ? 'yedeğe çek' : 'sahaya al'}">⌖</button><button class="edit-player" title="Düzenle" aria-label="${name}: düzenle">✎</button><button class="delete-player" title="Sil" aria-label="${name}: sil">×</button></div></div>`;
  }).join('');
}

const at = p => playback?.view?.players[p.id] || p;
const ballAt = () => playback?.view?.ball || state.ball;

function renderPlayers() {
  const layer = $('#playersLayer'), focused = layer.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  layer.innerHTML = state.players.filter(p => p.onField && (state.settings.showAway || p.team === 'home')).map(p => {
    const c = at(p), team = p.team === 'home' ? 'Bizim takım' : 'Rakip';
    return `<div class="player-token ${p.team} ${p.gk ? 'keeper' : ''} ${markFirst === p.id ? 'selected' : ''}" data-id="${p.id}" role="button" tabindex="0" aria-label="${team}, ${p.number} ${esc(p.name)}, ${p.gk ? 'kalede sabit' : 'ok tuşlarıyla taşı'}, Enter ile değiştir" style="left:${c.x}%;top:${c.y}%"><div class="shirt">${p.number}</div><span class="player-label">${esc(p.name)}</span></div>`;
  }).join('') + (state.ball.show ? `<div class="ball-token" data-id="ball" role="button" tabindex="0" aria-label="Top, ok tuşlarıyla taşı" style="left:${ballAt().x}%;top:${ballAt().y}%"><svg viewBox="-20 -20 40 40" aria-hidden="true">${BALL_SVG}</svg></div>` : '');
  if (focused) layer.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function renderDrawings() {
  const drawings = playback?.view?.drawings || state.drawings;
  $('#zones').innerHTML = drawings.filter(d => d.type === 'zone').map(d => core.drawingSvg(d)).join('');
  $('#arrows').innerHTML = drawings.filter(d => d.type !== 'zone').map(d => core.drawingSvg(d)).join('');
  $('#markings').innerHTML = state.settings.showAway ? state.markings.map(m => {
    const a = findPlayer(state, m.home), b = findPlayer(state, m.away);
    if (!a?.onField || !b?.onField) return '';
    const p = at(a), q = at(b);
    return `<line class="draw-mark" x1="${p.x * 10}" y1="${p.y * 14}" x2="${q.x * 10}" y2="${q.y * 14}"/>`;
  }).join('') : '';
  const d = !playback && selected();
  let marks = '';
  if (d) {
    const pts = d.type === 'free' ? d.points : [{ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }];
    const xs = pts.map(p => p.x * 10), ys = pts.map(p => p.y * 14), x = Math.min(...xs) - 14, y = Math.min(...ys) - 14;
    marks = `<rect class="selection-box" x="${x}" y="${y}" width="${Math.max(...xs) - x + 14}" height="${Math.max(...ys) - y + 14}" rx="10"/>`
      + core.handlesOf(d).map(h => `<circle class="handle" cx="${h.x * 10}" cy="${h.y * 14}" r="17"/>`).join('');
  }
  $('#handles').innerHTML = marks;
}

function renderMatchups() {
  const box = $('#matchupList'), showAway = state.settings.showAway;
  box.closest('.tactic-card').classList.toggle('is-disabled', !showAway);
  $('#markCount').textContent = showAway ? state.markings.length : '—';
  box.innerHTML = !showAway ? '<p class="empty">Rakip görünümü kapalı.</p>'
    : state.markings.map(m => `<div class="matchup-row"><span>${esc(findPlayer(state, m.home)?.name || '?')}</span><b>→</b><span>${esc(findPlayer(state, m.away)?.name || '?')}</span><button data-id="${m.id}" aria-label="Eşleşmeyi kaldır">×</button></div>`).join('')
    || '<p class="empty">Henüz eşleşme yok.</p>';
}

function renderFrames() {
  const many = state.frames.length > 1, current = playback?.view ? playback.view.index : state.frame;
  $('#frameList').innerHTML = state.frames.map((_, i) => `<button data-frame="${i}" class="${i === current ? 'active' : ''}" aria-label="Kare ${i + 1}" ${i === current ? 'aria-current="true"' : ''}>${i + 1}</button>`).join('');
  $('#playBtn').disabled = $('#removeFrameBtn').disabled = !many;
  $('#playBtn').textContent = playback ? '■ Durdur' : '▶ Oynat';
  $('#addFrameBtn').disabled = state.frames.length >= core.MAX_FRAMES;
}

/* ---------- Araç seçenekleri ---------- */

const selected = () => state.drawings.find(d => d.id === selectedId);

function renderContext() {
  const bar = $('#contextBar'), d = tool === 'select' ? selected() : null;
  bar.hidden = !['arrow', 'zone', 'free', 'select'].includes(tool);
  if (bar.hidden) return;
  if (tool === 'select' && !d) { bar.innerHTML = '<span class="context-hint">Düzenlemek için bir oka, alana veya çizime dokun.</span>'; return; }
  const kind = d ? d.kind : arrowKind, color = d ? d.color || '' : drawColor;
  const kinds = (d?.type || tool) === 'arrow' ? Object.entries(core.ARROW_KINDS).map(([k, v]) => `<button data-kind="${k}" class="chip ${k === kind ? 'active' : ''}" aria-pressed="${k === kind}">${v.label}</button>`).join('') : '';
  const colors = ['', ...core.PALETTE].map((c, i) => `<button data-color="${c}" class="swatch ${c === color ? 'active' : ''}" aria-pressed="${c === color}" aria-label="${c ? `Renk ${i}` : 'Varsayılan renk'}" ${c ? `style="background:${c}"` : ''}>${c ? '' : 'A'}</button>`).join('');
  bar.innerHTML = kinds + colors + (d ? `<input id="drawLabel" maxlength="24" placeholder="Etiket" aria-label="Çizim etiketi" value="${esc(d.label || '')}" /><button data-delete class="chip danger-chip">Sil</button>` : '');
}
$('#contextBar').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = tool === 'select' ? selected() : null;
  if (d) snapshot();
  if ('delete' in b.dataset) { state.drawings = state.drawings.filter(x => x !== d); selectedId = null; }
  else if (b.dataset.kind) { if (d) d.kind = b.dataset.kind; else arrowKind = b.dataset.kind; }
  else if (d) { if (b.dataset.color) d.color = b.dataset.color; else delete d.color; }
  else drawColor = b.dataset.color;
  if (d) commit(); else renderContext();
};
$('#contextBar').oninput = e => {
  const d = selected();
  if (e.target.id !== 'drawLabel' || !d) return;
  snapshot(`label-${d.id}`);
  if (e.target.value) d.label = e.target.value; else delete d.label;
  persist();
  renderDrawings();
};

function setTool(next) {
  stopPlayback();
  tool = next;
  markFirst = null;
  if (tool !== 'select') selectedId = null;
  renderTools();
  renderPlayers();
  renderDrawings();
  if (tool === 'mark') pitchMessage('Önce kendi oyuncunu, sonra rakibi seç.');
}
$('#toolGroup').addEventListener('click', e => {
  const b = e.target.closest('.tool[data-tool]');
  if (b && !b.disabled) setTool(b.dataset.tool);
});

/* ---------- Saha etkileşimi ---------- */

function pos(e) {
  const r = $('#pitch').getBoundingClientRect(), lim = v => Math.max(2, Math.min(98, v));
  return { x: lim((e.clientX - r.left) / r.width * 100), y: lim((e.clientY - r.top) / r.height * 100) };
}

function pickMark(p) {
  if (!markFirst) {
    if (p.team !== 'home') return pitchMessage('Önce kendi takımından bir oyuncu seç.');
    markFirst = p.id;
    renderPlayers();
    return pitchMessage('Şimdi takip edilecek rakibi seç.');
  }
  if (p.team !== 'away') return pitchMessage('Rakip oyuncuyu seç.');
  snapshot();
  state.markings = state.markings.filter(m => m.home !== markFirst);
  state.markings.push({ id: uid(), home: markFirst, away: p.id });
  markFirst = null;
  commit();
}

const players = $('#playersLayer');
players.addEventListener('pointerdown', e => {
  const el = e.target.closest('[data-id]');
  if (!el || playback || drag) return;
  const p = findPlayer(state, el.dataset.id);
  if (tool === 'mark') { if (p) pickMark(p); return; }
  if (tool !== 'move') return;
  drag = { id: el.dataset.id, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, locked: !!p?.gk, onLabel: !!e.target.closest('.player-label'), el, before: JSON.stringify(state) };
  el.setPointerCapture(e.pointerId);
});
players.addEventListener('pointermove', e => {
  if (!drag || drag.pointer !== e.pointerId) return;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 6) return;
    drag.moved = true;
    if (drag.locked) pitchMessage(KEEPER_MESSAGE);
  }
  if (drag.locked) return;
  const c = pos(e);
  if (drag.id === 'ball') Object.assign(state.ball, c); else core.movePlayer(state, drag.id, c.x, c.y);
  drag.el.style.left = `${c.x}%`;
  drag.el.style.top = `${c.y}%`;
  renderDrawings();
});
players.addEventListener('pointerup', e => {
  if (!drag || drag.pointer !== e.pointerId) return;
  const d = drag, p = findPlayer(state, d.id);
  drag = null;
  if (d.moved) { if (!d.locked) { lastEdit.key = ''; pushHistory(d.before); commit(); } } else if (p) (d.onLabel ? openPlayer : openSubstitution)(p);
});
players.addEventListener('pointercancel', e => {
  if (!drag || drag.pointer !== e.pointerId) return;
  if (drag.moved) state = JSON.parse(drag.before);
  drag = null;
  render();
});
players.addEventListener('keydown', e => {
  const el = e.target.closest('[data-id]');
  if (!el || playback || e.ctrlKey || e.metaKey) return;
  const id = el.dataset.id, p = findPlayer(state, id);
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    if (p) { if (tool === 'mark') pickMark(p); else openSubstitution(p); }
    return;
  }
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!dir) return;
  e.preventDefault();
  if (p?.gk) return pitchMessage(KEEPER_MESSAGE);
  const step = e.shiftKey ? 5 : 1, c = p || state.ball, lim = v => Math.max(2, Math.min(98, v));
  snapshot(`key-${id}`);
  Object.assign(c, { x: lim(c.x + dir[0] * step), y: lim(c.y + dir[1] * step) });
  persist();
  renderPlayers();
  renderDrawings();
});

const pitch = $('#pitch');
pitch.addEventListener('pointerdown', e => {
  if (playback) return stopPlayback();
  if (draft || edit || !['arrow', 'zone', 'free', 'erase', 'select'].includes(tool)) return;
  const p = pos(e);
  if (tool === 'erase') return eraseAt(p);
  if (tool === 'select') {
    const cur = selected();
    const near = cur ? core.handlesOf(cur).map(h => ({ h, d: core.distance(h, p) })).sort((a, b) => a.d - b.d)[0] : null;
    const handle = near?.d < 6 ? near.h : null;
    const d = handle ? cur : core.drawingAt(state.drawings, p);
    selectedId = d?.id || null;
    renderContext();
    renderDrawings();
    if (d) edit = { pointer: e.pointerId, start: p, orig: clone(d), handle, before: JSON.stringify(state), moved: false };
  } else {
    draft = { type: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, points: [p], pointer: e.pointerId };
  }
  if (edit || draft) pitch.setPointerCapture(e.pointerId);
});
pitch.addEventListener('pointermove', e => {
  const p = pos(e);
  if (draft?.pointer === e.pointerId) {
    draft.x2 = p.x; draft.y2 = p.y;
    if (draft.type === 'free' && core.distance(p, draft.points.at(-1)) > .5) draft.points.push(p);
    $('#draft').innerHTML = core.drawingSvg(finishDraft());
  } else if (edit?.pointer === e.pointerId) {
    if (!edit.moved && core.distance(p, edit.start) < 1) return;
    edit.moved = true;
    const next = edit.handle ? { ...edit.orig, [edit.handle.keys[0]]: p.x, [edit.handle.keys[1]]: p.y }
      : core.shiftDrawing(edit.orig, p.x - edit.start.x, p.y - edit.start.y);
    Object.assign(selected(), next);
    renderDrawings();
  }
});
pitch.addEventListener('pointerup', e => {
  if (draft?.pointer === e.pointerId) {
    const d = finishDraft(), problem = core.validDrawing(d, state.drawings);
    draft = null;
    $('#draft').innerHTML = '';
    if (problem === 'overlap') pitchMessage('Alan savunması bölgeleri kesişemez.');
    if (problem) return;
    snapshot();
    state.drawings.push(d);
    commit();
  } else if (edit?.pointer === e.pointerId) {
    const { moved, orig, before } = edit, d = selected(), problem = moved && core.validDrawing(d, state.drawings);
    edit = null;
    if (!moved) return;
    if (problem) {
      Object.assign(d, orig);
      pitchMessage(problem === 'overlap' ? 'Alan savunması bölgeleri kesişemez.' : 'Çizim çok küçük.');
      return renderDrawings();
    }
    lastEdit.key = '';
    pushHistory(before);
    commit();
  }
});
pitch.addEventListener('pointercancel', () => {
  if (edit) Object.assign(selected(), edit.orig);
  draft = edit = null;
  $('#draft').innerHTML = '';
  renderDrawings();
});

function finishDraft() {
  const base = { id: uid(), type: draft.type, ...(drawColor && { color: drawColor }) };
  if (draft.type === 'free') return { ...base, points: draft.points };
  const { x1, y1, x2, y2 } = draft;
  return { ...base, x1, y1, x2, y2, ...(draft.type === 'arrow' && { kind: arrowKind }) };
}
function eraseAt(p) {
  const mark = state.settings.showAway && [...state.markings].reverse().find(m => {
    const a = findPlayer(state, m.home), b = findPlayer(state, m.away);
    return a?.onField && b?.onField && core.segmentDistance(p, a, b) < 4;
  });
  const hit = core.drawingAt(state.drawings, p);
  if (!mark && !hit) return pitchMessage('Bu noktada silinecek çizim yok.');
  snapshot();
  if (mark) state.markings = state.markings.filter(m => m !== mark); else state.drawings = state.drawings.filter(d => d !== hit);
  commit();
}

/* ---------- Kareler ve oynatma ---------- */

function stopPlayback() {
  if (!playback) return;
  cancelAnimationFrame(playback.raf);
  playback = null;
  render();
}
function startPlayback() {
  if (state.frames.length < 2) return;
  core.syncFrame(state);
  selectedId = markFirst = null;
  playback = { time: 0, last: null, raf: 0, view: core.positionsAt(state, 0) };
  render();
  const end = state.frames.length - 1;
  const tick = now => {
    if (!playback) return;
    playback.last ??= now;
    playback.time += (now - playback.last) / 1400 * Number($('#speedSelect').value);
    playback.last = now;
    if (playback.time >= end + .5) return stopPlayback();
    const before = playback.view.index;
    playback.view = core.positionsAt(state, Math.min(playback.time, end));
    for (const el of players.children) {
      const c = el.dataset.id === 'ball' ? playback.view.ball : playback.view.players[el.dataset.id];
      if (c) { el.style.left = `${c.x}%`; el.style.top = `${c.y}%`; }
    }
    renderDrawings();
    if (before !== playback.view.index) renderFrames();
    playback.raf = requestAnimationFrame(tick);
  };
  playback.raf = requestAnimationFrame(tick);
}
$('#playBtn').onclick = () => playback ? stopPlayback() : startPlayback();
$('#frameList').onclick = e => {
  const b = e.target.closest('[data-frame]');
  if (!b) return;
  stopPlayback();
  selectedId = null;
  core.goFrame(state, +b.dataset.frame);
  commit();
};
$('#addFrameBtn').onclick = () => {
  stopPlayback();
  snapshot();
  core.addFrame(state);
  selectedId = null;
  commit();
  pitchMessage(`Kare ${state.frame + 1}: oyuncuları yeni yerlerine taşı.`);
};
$('#removeFrameBtn').onclick = () => {
  stopPlayback();
  snapshot();
  core.removeFrame(state);
  selectedId = null;
  commit();
};

/* ---------- Kadro ---------- */

$$('.team-tab').forEach(b => { b.onclick = () => { activeTeam = b.dataset.team; $$('.team-tab').forEach(x => x.classList.toggle('active', x === b)); renderRoster(); }; });
$('#squadSize').onchange = e => { const size = +e.target.value; stopPlayback(); snapshot(); core.resizeSquad(state, size); commit(); };
for (const [team, sel] of [['home', '#formationSelect'], ['away', '#awayFormationSelect']]) {
  $(sel).onchange = e => {
    const name = e.target.value;
    stopPlayback();
    snapshot();
    core.applyFormation(state, team, name, lib.customs);
    commit();
  };
}
$('#rosterList').onclick = e => {
  const p = findPlayer(state, e.target.closest('.player-card')?.dataset.id);
  if (!p) return;
  stopPlayback();
  if (e.target.closest('.edit-player,.player-edit-trigger')) return openPlayer(p);
  if (e.target.closest('.delete-player')) {
    if (!confirm(`${p.name} silinsin mi?`)) return;
    snapshot();
    core.removePlayer(state, p.id);
    markFirst = null;
    commit();
  } else if (e.target.closest('.toggle-field')) {
    if (!p.onField && starters(state, p.team).length >= state.size) return toast(`${state.size} kişilik saha kadrosu dolu`);
    snapshot();
    core.toggleField(state, p.id);
    markFirst = null;
    commit();
  }
};
$('#rosterList').onkeydown = e => {
  const trigger = e.target.closest('.player-edit-trigger');
  if (!trigger || !['Enter', ' '].includes(e.key)) return;
  e.preventDefault();
  openPlayer(findPlayer(state, trigger.closest('.player-card').dataset.id));
};

let editingTeam = 'home';
function openPlayer(p) {
  editingTeam = p?.team || activeTeam;
  $('#editingId').value = p?.id || '';
  $('#playerName').value = p?.name || '';
  $('#playerNumber').value = p?.number ?? '';
  $('#playerNumber').setCustomValidity('');
  $('#playerRole').value = p?.role || 'Ortasaha';
  $('#dialogTitle').textContent = p ? 'Oyuncuyu düzenle' : 'Oyuncu ekle';
  $('#playerDialog').showModal();
}
$('#addPlayerBtn').onclick = () => { stopPlayback(); openPlayer(); };
$('#closePlayerDialog').onclick = $('#cancelPlayerBtn').onclick = () => $('#playerDialog').close();
$('#playerNumber').oninput = () => $('#playerNumber').setCustomValidity('');
$('#playerName').oninput = () => $('#playerName').setCustomValidity('');
$('#playerForm').onsubmit = e => e.preventDefault();
$('#confirmPlayerBtn').onclick = e => {
  e.preventDefault();
  const id = $('#editingId').value, number = +$('#playerNumber').value, name = $('#playerName').value.trim(), role = $('#playerRole').value;
  const taken = state.players.some(p => p.team === editingTeam && p.id !== id && p.number === number);
  $('#playerNumber').setCustomValidity(taken ? 'Bu forma numarası aynı takımda başka bir oyuncu tarafından kullanılıyor.' : '');
  $('#playerName').setCustomValidity(name ? '' : 'Oyuncu adını yaz.');
  if (!$('#playerForm').reportValidity()) return;
  snapshot();
  if (id) {
    const p = findPlayer(state, id);
    if (p.role === 'Kaleci' && role !== 'Kaleci') p.gk = false;
    Object.assign(p, { name, number, role });
    core.lockKeepers(state);
  } else state.players.push({ id: uid(), team: editingTeam, name, number, role, onField: false, gk: false, x: 50, y: 50 });
  $('#playerDialog').close();
  commit();
};

function openSubstitution(p) {
  const bench = state.players.filter(x => x.team === p.team && !x.onField);
  $('#substitutionDialog').dataset.playerId = p.id;
  const current = $('#substitutionCurrent');
  current.className = `substitution-current ${p.team}`;
  current.innerHTML = `<div class="mini-shirt">${p.number}</div><div><strong>${esc(p.name)}</strong><small>${p.role} · ${p.gk ? 'Kalede' : 'Sahadaki oyuncu'}</small></div>`;
  $('#substitutionList').innerHTML = bench.map(x => `<button type="button" class="substitute-option ${x.team}" data-id="${x.id}"><span class="mini-shirt">${x.number}</span><span><strong>${esc(x.name)}</strong><small>${x.role} · Yedek</small></span><b>Oyuna al →</b></button>`).join('')
    || '<div class="substitution-empty">Bu takımda seçilebilecek yedek oyuncu bulunmuyor.</div>';
  $('#substitutionDialog').showModal();
}
$('#substitutionList').onclick = e => {
  const inId = e.target.closest('.substitute-option')?.dataset.id, outId = $('#substitutionDialog').dataset.playerId;
  if (!inId) return;
  const before = JSON.stringify(state);
  if (!core.substitute(state, outId, inId)) return;
  lastEdit.key = '';
  pushHistory(before);
  commit();
  $('#substitutionDialog').close();
  toast(`${findPlayer(state, inId).name}, ${findPlayer(state, outId).name} yerine oyuna alındı`);
};

/* ---------- Özel dizilişler ---------- */

function renderCustoms() {
  $('#customList').innerHTML = customsForSize().map(c => `<div class="plan-row"><span class="plan-open">${esc(c.name)}</span><button type="button" data-name="${esc(c.name)}" aria-label="${esc(c.name)} dizilişini sil">×</button></div>`).join('');
}
$('#saveFormationBtn').onclick = () => {
  stopPlayback();
  $('#formationName').value = '';
  $('#formationName').setCustomValidity('');
  renderCustoms();
  $('#formationDialog').showModal();
};
$('#closeFormationDialog').onclick = () => $('#formationDialog').close();
$('#formationName').oninput = e => e.target.setCustomValidity('');
$('#customList').onclick = e => {
  const name = e.target.closest('button')?.dataset.name;
  if (name === undefined || !confirm(`${name} dizilişi silinsin mi?`)) return;
  lib.customs = lib.customs.filter(c => c.size !== state.size || c.name !== name);
  saveLibrary(lib);
  renderCustoms();
  renderFormations();
};
$('#formationForm').onsubmit = e => {
  e.preventDefault();
  const input = $('#formationName'), name = input.value.trim();
  const problem = !name ? 'Bir ad yaz.' : core.FORMATIONS[state.size].includes(name) ? 'Bu ad hazır bir dizilişe ait.'
    : starters(state, 'home').length < state.size ? 'Önce ilk kadroyu tamamla.' : '';
  input.setCustomValidity(problem);
  if (!input.reportValidity()) return;
  snapshot();
  lib.customs = lib.customs.filter(c => c.size !== state.size || c.name !== name);
  lib.customs.push(core.captureFormation(state, 'home', name));
  state.formations.home = name;
  commit();
  $('#formationDialog').close();
  toast(`${name} dizilişi kaydedildi`);
};

/* ---------- Taktiklerim ve şablonlar ---------- */

function renderPlans() {
  setValue($('#planName'), plan.name);
  const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
  $('#planList').innerHTML = [...lib.plans].sort((a, b) => b.updatedAt - a.updatedAt).map(p => `<div class="plan-row ${p === plan ? 'active' : ''}" data-id="${esc(p.id)}"><button type="button" class="plan-open" ${p === plan ? 'aria-current="true"' : ''}><strong>${esc(p.name)}</strong><small>${p.state.size}v${p.state.size} · ${date.format(p.updatedAt)}</small></button><button type="button" data-act="copy" title="Kopyala" aria-label="${esc(p.name)}: kopyala">⧉</button><button type="button" data-act="delete" title="Sil" aria-label="${esc(p.name)}: sil">×</button></div>`).join('');
}
$('#templateList').innerHTML = TEMPLATES.map(t => `<button type="button" data-id="${t.id}"><strong>${t.name}</strong><small>${t.desc}</small></button>`).join('');
$('#plansBtn').onclick = () => { stopPlayback(); renderPlans(); $('#plansDialog').showModal(); };
$('#plansDialog form').onsubmit = e => { if (e.submitter?.value !== 'cancel') e.preventDefault(); };
$('#planName').oninput = e => {
  plan.name = e.target.value.trim() || 'Adsız taktik';
  $('#planTitle').textContent = plan.name;
  const row = $('#planList .active strong');
  if (row) row.textContent = plan.name;
  saveLibrary(lib);
};
$('#planName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#plansDialog').close(); } };
$('#planList').onclick = e => {
  const row = e.target.closest('.plan-row'), b = e.target.closest('button');
  if (!row || !b) return;
  const p = lib.plans.find(x => x.id === row.dataset.id);
  if (b.dataset.act === 'copy') { addPlan(`${p.name.slice(0, 32)} kopyası`, clone(p.state)); renderPlans(); return toast('Taktik kopyalandı'); }
  if (b.dataset.act === 'delete') {
    if (!confirm(`“${p.name}” taktiği silinsin mi? Bu işlem geri alınamaz.`)) return;
    lib.plans = lib.plans.filter(x => x !== p);
    if (!lib.plans.length) lib.plans.push(makePlan('Maç planı', core.defaultState()));
    if (p === plan) openPlan(lib.plans[0].id); else saveLibrary(lib);
    return renderPlans();
  }
  openPlan(p.id);
  $('#plansDialog').close();
};
$('#newPlanBtn').onclick = () => {
  // Kadro ve forma renkleri yeni taktiğe taşınır.
  const s = clone(state);
  Object.assign(s, { drawings: [], markings: [], notes: '', frames: [], frame: 0, ball: { x: 58, y: 50, show: true }, match: { opponent: '', date: '', time: '', venue: '' } });
  for (const team of ['home', 'away']) core.applyFormation(s, team, core.FORMATIONS[s.size][0]);
  core.syncFrame(s);
  addPlan(`Taktik ${lib.plans.length + 1}`, s);
  renderPlans();
  $('#planName').select();
};
$('#templateList').onclick = e => {
  const id = e.target.closest('button')?.dataset.id;
  if (!id) return;
  const t = buildFromTemplate(state, id);
  addPlan(t.name, t.state);
  $('#plansDialog').close();
  toast(t.state.frames.length > 1 ? `${t.name} eklendi. Oynat ile izle.` : `${t.name} eklendi`);
};

/* ---------- Paylaşım ---------- */

async function busy(btn, job, failure) {
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Hazırlanıyor…';
  try { await job(); } catch (err) {
    if (err?.name !== 'AbortError') { console.error(err); toast(failure); }
  } finally { btn.disabled = false; btn.textContent = old; }
}
$('#exportBtn').onclick = () => { stopPlayback(); $('#shareLinkText').hidden = true; $('#shareDialog').showModal(); };
$('#shareImageBtn').onclick = e => busy(e.currentTarget, async () => {
  const blob = await renderPng(plan), file = new File([blob], `saha-plani-${state.size}v${state.size}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ title: 'Saha Planı', text: plan.name, files: [file] });
  else { download(blob, file.name); toast('Taktik görseli indirildi'); }
  $('#shareDialog').close();
}, 'Görsel hazırlanamadı, tekrar deneyin');
$('#shareLinkBtn').onclick = e => busy(e.currentTarget, async () => {
  core.syncFrame(state);
  const url = `${location.origin}${location.pathname}#plan=${await core.encodePlan(plan)}`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: plan.name, url }); return $('#shareDialog').close(); }
  try { await navigator.clipboard.writeText(url); toast('Link kopyalandı'); $('#shareDialog').close(); } catch {
    const box = $('#shareLinkText');
    box.value = url;
    box.hidden = false;
    box.select();
    toast('Linki kutudan kopyala');
  }
}, 'Link hazırlanamadı, tekrar deneyin');

async function openSharedLink() {
  const code = location.hash.match(/^#plan=(.+)$/)?.[1];
  if (!code) return;
  window.history.replaceState(null, '', location.pathname + location.search);
  try {
    const shared = await core.decodePlan(code);
    addPlan(shared.name, shared.state);
    toast(`“${shared.name}” taktiklerine eklendi`);
  } catch (err) { console.error(err); toast('Bu taktik linki geçersiz veya eksik'); }
}
window.addEventListener('hashchange', openSharedLink);

/* ---------- Diğer kontroller ---------- */

$('#homeColor').oninput = e => {
  const chosen = e.target.value.toLowerCase(), warning = $('#colorWarning'), ok = core.readableOnPitch(chosen);
  warning.hidden = ok;
  if (!ok) { warning.textContent = 'Bu renk saha zeminine çok yakın. Oyuncuların görünür kalması için daha farklı bir ton seçin.'; return; }
  snapshot('color');
  state.colors = { home: chosen, away: core.autoAway(chosen) };
  commit();
};
$('#homeColor').onchange = e => { e.target.value = state.colors.home; lastEdit.key = ''; };
$('#ballBtn').onclick = () => { stopPlayback(); snapshot(); state.ball.show = !state.ball.show; commit(); };
$('#matchupList').onclick = e => {
  const id = e.target.closest('button')?.dataset.id;
  if (!id) return;
  snapshot();
  state.markings = state.markings.filter(m => m.id !== id);
  commit();
};
$('#notes').oninput = e => { snapshot('notes'); state.notes = e.target.value; persist(); };
for (const [id, key] of [['#matchOpponent', 'opponent'], ['#matchVenue', 'venue'], ['#matchDate', 'date'], ['#matchTime', 'time']]) {
  $(id).oninput = e => { snapshot(`match-${key}`); state.match[key] = e.target.value; persist(); $('#awayTabName').textContent = state.match.opponent || 'Rakip'; };
}
$('#clearDrawingsBtn').onclick = () => {
  stopPlayback();
  if (!state.drawings.length && !state.markings.length) return toast('Temizlenecek çizim yok');
  snapshot();
  state.drawings = [];
  state.markings = [];
  selectedId = null;
  commit();
  toast('Çizimler temizlendi. Geri al ile dönebilirsin.');
};
$('#undoBtn').onclick = $('#boardUndoBtn').onclick = undo;
$('#redoBtn').onclick = $('#boardRedoBtn').onclick = redo;
$('#settingsBtn').onclick = () => { stopPlayback(); $('#settingsDialog').showModal(); };
$('#showAwayToggle').onchange = e => {
  snapshot();
  state.settings.showAway = e.target.checked;
  markFirst = null;
  commit();
  toast(e.target.checked ? 'Rakip görünümü açıldı' : 'Rakip görünümü kapatıldı');
};
$('#awayOpacity').oninput = e => { snapshot('opacity'); state.settings.awayOpacity = +e.target.value / 100; commit(); };
$('#resetBtn').onclick = () => {
  if (!confirm('Bu taktikteki oyuncular, çizimler, kareler ve notlar sıfırlansın mı?')) return;
  snapshot();
  state = core.defaultState(state.size);
  selectedId = markFirst = null;
  commit();
  $('#settingsDialog').close();
  toast('Tahta sıfırlandı');
};

function backup(data, label) {
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `saha-plani-${label}-${new Date().toISOString().slice(0, 10)}.json`);
  toast('Yedek indirildi');
}
$('#backupBtn').onclick = () => { persist(); backup({ name: plan.name, state }, 'yedek'); };
$('#backupAllBtn').onclick = () => { persist(); backup({ plans: lib.plans, customs: lib.customs }, 'tum-taktikler'); };
$('#restoreBtn').onclick = () => $('#restoreInput').click();
$('#restoreInput').onchange = async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = parseBackup(JSON.parse(await file.text()));
    lib.plans.push(...data.plans);
    for (const c of data.customs) if (!lib.customs.some(x => x.size === c.size && x.name === c.name)) lib.customs.push(c);
    openPlan(data.plans[0].id);
    $('#settingsDialog').close();
    toast(data.plans.length > 1 ? `${data.plans.length} taktik eklendi` : `“${data.plans[0].name}” eklendi`);
  } catch (err) { console.error(err); toast('Bu dosya geçerli bir Saha Planı yedeği değil'); } finally { e.target.value = ''; }
};

const STRATEGY = {
  man: ['mark', 'Adam adama eşleştirme', '“Eşleştir” aracı açık. Önce kendi oyuncuna, sonra takip edeceği rakibe dokun.'],
  zone: ['zone', 'Alan savunması', '“Alan” aracı açık. Sahada basılı tutup sürükleyerek sorumluluk bölgelerini işaretle.'],
};
$$('.strategy-switch button').forEach(b => {
  b.onclick = () => {
    const [next, title, body] = STRATEGY[b.dataset.strategy];
    $$('.strategy-switch button').forEach(x => x.classList.toggle('active', x === b));
    $('#strategyHelp').innerHTML = `<strong>${title}</strong><p>${body}</p>`;
    setTool(next);
  };
});

document.addEventListener('keydown', e => {
  // Pencere açıkken veya bir kutuya yazarken tarayıcının kendi geri alması çalışır.
  const typing = e.target.matches?.('input,textarea') && e.target.id !== 'notes';
  if (typing || $('dialog[open]') || !$('#tourOverlay').hidden) return;
  if (e.ctrlKey || e.metaKey) {
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { undo(); e.preventDefault(); } else if (key === 'y' || key === 'z') { redo(); e.preventDefault(); }
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && e.target.id !== 'notes' && selected()) {
    snapshot();
    state.drawings = state.drawings.filter(d => d.id !== selectedId);
    selectedId = null;
    commit();
    e.preventDefault();
  }
});

// Başka sekmede yapılan değişikliğin üzerine yazmamak için kitaplığı yenile.
window.addEventListener('storage', e => {
  if (e.key !== LIB_KEY || !e.newValue) return;
  const id = plan.id;
  lib = loadLibrary();
  drag = draft = edit = null;
  plan = lib.plans.find(p => p.id === id) || lib.plans.find(p => p.id === lib.activeId);
  state = plan.state;
  history = []; future = [];
  selectedId = markFirst = null;
  stopPlayback();
  render();
});

render();
initTour();
openSharedLink();
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(err => console.warn('Çevrimdışı kullanım açılamadı', err));
