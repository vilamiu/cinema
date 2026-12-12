// localStorage wrapper. Every read and write is guarded: private windows and full storage must not break the app.
const NS = 'ra:';

export const store = {
  get(k, d = null) {
    try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch { return false; }
  },
  del(k) { try { localStorage.removeItem(NS + k); } catch { /* ignore */ } },
  keys(prefix = '') {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(NS + prefix)) out.push(k.slice(NS.length));
      }
    } catch { /* ignore */ }
    return out;
  },
};

// ---- Verdicts: watchlist / seen / not for me, keyed "movie:123" ----
// Kept in localStorage; when the shared database is on, cloud.js mirrors every write and replaces the local copy
// with the shared one whenever it changes.
const writeHooks = new Set();
export function onVerdictWrite(fn) { writeHooks.add(fn); return () => writeHooks.delete(fn); }
export function verdicts() { return store.get('verdicts', {}); }
export function replaceVerdicts(all) { store.set('verdicts', all); }
export function setVerdict(f, patch) {
  const all = verdicts();
  const key = f.type + ':' + f.id;
  const prev = all[key] || {};
  const next = { ...prev, ...patch, title: f.title, year: f.year, imdb: f.imdb || prev.imdb || null, poster: f.poster || prev.poster || null, type: f.type, id: f.id, at: new Date().toISOString() };
  if (next.status == null) delete all[key]; else all[key] = next;
  store.set('verdicts', all);
  writeHooks.forEach(fn => fn(key, all[key] || null));
  return all;
}

// ---- Settings ----
export function settings() { return { showHidden: false, minVotes: 200, includeTv: true, ...store.get('settings', {}) }; }
export function setSettings(patch) { const s = { ...settings(), ...patch }; store.set('settings', s); return s; }
export function rulesOff() { return new Set(store.get('rulesOff', [])); }
export function setRuleOff(id, off) { const s = rulesOff(); off ? s.add(id) : s.delete(id); store.set('rulesOff', [...s]); }

// ---- Actor lists picked by hand: favourites and dislikes. Ratings can't tell whether he liked the cast or the film.
// A person is on at most one of the two lists.
export const ACTOR_LISTS = { fav: 'favActors', dislike: 'dislikedActors' };
const listHooks = new Set();
const listCache = {};
export function onActorListWrite(fn) { listHooks.add(fn); return () => listHooks.delete(fn); }   // fn(kind, list)
export function actorList(kind) { return store.get(ACTOR_LISTS[kind], []); }
export function actorIds(kind) { return listCache[kind] ||= new Set(actorList(kind).map(x => x.id)); }
export function replaceActorList(kind, list) { store.set(ACTOR_LISTS[kind], list); listCache[kind] = null; }
export function setInActorList(kind, p, on) {
  for (const k of Object.keys(ACTOR_LISTS)) {
    const before = actorList(k);
    const list = before.filter(x => x.id !== p.id);
    if (k === kind && on) list.push({ id: p.id, name: p.name, profile_path: p.profile_path || null, at: new Date().toISOString() });
    if (k !== kind && list.length === before.length) continue;
    replaceActorList(k, list);
    listHooks.forEach(fn => fn(k, list));
  }
}
export const favourites = () => actorList('fav');
export const favIds = () => actorIds('fav');
export const dislikedIds = () => actorIds('dislike');
