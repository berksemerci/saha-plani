import { defaultState, normalizeState, uid, SIZES } from './core.js';

export const LIB_KEY = 'saha-plani-library-v2';
const V1_KEY = 'saha-plani-v1', BROKEN_KEY = 'saha-plani-bozuk';

export const makePlan = (name, state) => ({ id: uid(), name: String(name).trim().slice(0, 40) || 'Adsız taktik', updatedAt: Date.now(), state });

export function cleanPlan(raw) {
  return { ...makePlan(typeof raw?.name === 'string' ? raw.name : 'Taktik', normalizeState(raw?.state)), updatedAt: Number(raw?.updatedAt) || Date.now() };
}

export function cleanCustoms(value) {
  return (Array.isArray(value) ? value : []).filter(c => typeof c?.name === 'string' && c.name.trim() && SIZES.includes(c.size)
    && Array.isArray(c.coords) && c.coords.length < 11 && c.coords.every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)))
    .map(c => ({ name: c.name.trim().slice(0, 24), size: c.size, coords: c.coords.map(p => ({ x: p.x, y: p.y })) }));
}

/** Kitaplığı okur. Okunamayan veri silinmez, ayrı bir anahtarda saklanır. */
export function loadLibrary(storage = localStorage) {
  const keepBroken = raw => { try { storage.setItem(BROKEN_KEY, raw); } catch { /* depolama dolu */ } };
  const raw = storage.getItem(LIB_KEY);
  if (raw) {
    try {
      const data = JSON.parse(raw), plans = [];
      let broken = false;
      for (const p of data.plans) {
        try { plans.push({ ...cleanPlan(p), id: typeof p.id === 'string' ? p.id : uid() }); } catch { broken = true; }
      }
      if (broken) keepBroken(raw);
      if (plans.length) return { plans, customs: cleanCustoms(data.customs), activeId: plans.some(p => p.id === data.activeId) ? data.activeId : plans[0].id };
    } catch { keepBroken(raw); }
  }
  let state;
  const old = storage.getItem(V1_KEY);
  try { state = old ? normalizeState(JSON.parse(old)) : defaultState(); } catch { keepBroken(old); state = defaultState(); }
  const plan = makePlan('Maç planı', state);
  return { plans: [plan], customs: [], activeId: plan.id };
}

export function saveLibrary(lib, storage = localStorage) {
  try { storage.setItem(LIB_KEY, JSON.stringify(lib)); return true; } catch { return false; }
}

/** Yedek dosyası: tek taktik, tüm kitaplık veya eski sürüm yedeği. */
export function parseBackup(data) {
  if (Array.isArray(data?.plans)) {
    if (!data.plans.length) throw new Error('Boş yedek');
    return { plans: data.plans.map(cleanPlan), customs: cleanCustoms(data.customs) };
  }
  return { plans: [data?.state ? cleanPlan(data) : makePlan('Yedekten yüklenen', normalizeState(data))], customs: [] };
}
