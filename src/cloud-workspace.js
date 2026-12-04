import { seed, validate } from './domain.js';

export const workspaceKey = userId => `muebles-workspace-v1:${userId}`;

// Escrituras optimistas por revisión: nunca se reemplaza una edición remota silenciosamente.
export function createWorkspace(client, userId, { storage = localStorage, online = () => navigator.onLine } = {}) {
  const key = workspaceKey(userId);
  const saved = storage.getItem(key);
  let lastSaved = saved;
  let cache = saved ? JSON.parse(saved) : { owner: userId, db: seed(), revision: null, dirty: false };
  if (cache.owner !== userId || typeof cache.dirty !== 'boolean' || (cache.revision !== null && (!Number.isInteger(cache.revision) || cache.revision < 1))) throw new Error('Caché de cuenta inválida. Conserva una copia antes de restaurar un respaldo.');
  validate(cache.db);
  let state = { db: cache.db, status: 'loading', pending: cache.dirty, error: '' };
  let running = false, stopped = false, timer;
  const listeners = new Set();
  const emit = patch => { state = { ...state, ...patch }; if (!stopped) listeners.forEach(fn => fn()); };
  const write = next => {
    if (storage.getItem(key) !== lastSaved) throw new Error('Otra pestaña cambió los datos de esta cuenta. Recarga antes de continuar para conservar esos cambios');
    const serialized = JSON.stringify(next);
    storage.setItem(key, serialized); lastSaved = serialized; cache = next;
  };
  const reportError = error => emit({ status: online() ? 'error' : 'offline', pending: cache.dirty, error: `No se pudo sincronizar: ${error.message ?? 'comprueba la conexión'}. Los cambios locales se conservan.` });
  const conflict = () => emit({ status: 'conflict', pending: cache.dirty, error: 'Hay una versión diferente en Supabase. Descarga un respaldo local antes de cargar los datos de la nube.' });
  const fetchRemote = async () => {
    const { data, error } = await client.from('user_workspaces').select('data,revision').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (data) { validate(data.data); if (!Number.isInteger(data.revision) || data.revision < 1) throw new Error('Revisión remota inválida'); }
    return data;
  };
  const schedule = () => { clearTimeout(timer); if (!stopped) timer = setTimeout(() => sync(), 600); };
  async function sync() {
    if (running || stopped || state.status === 'conflict') return;
    if (!online()) { emit({ status: 'offline', pending: cache.dirty, error: '' }); return; }
    running = true; let again = false;
    emit({ status: 'syncing', error: '' });
    try {
      const remote = await fetchRemote();
      if (stopped) return;
      if (!cache.dirty && remote) {
        write({ owner: userId, db: remote.data, revision: remote.revision, dirty: false });
        emit({ db: cache.db, status: 'synced', pending: false }); return;
      }
      if ((remote && remote.revision !== cache.revision) || (!remote && cache.revision !== null)) { conflict(); return; }
      const uploading = structuredClone(cache.db);
      const query = remote
        ? client.from('user_workspaces').update({ data: uploading, revision: remote.revision + 1 }).eq('user_id', userId).eq('revision', remote.revision)
        : client.from('user_workspaces').insert({ user_id: userId, data: uploading, revision: 1 });
      const { data, error } = await query.select('revision').maybeSingle();
      if (stopped) return;
      if (error?.code === '23505' || error?.code === '40001' || (!error && !data)) { conflict(); return; }
      if (error) throw error;
      if (!Number.isInteger(data.revision) || data.revision < 1) throw new Error('Respuesta de guardado inválida');
      const changed = JSON.stringify(cache.db) !== JSON.stringify(uploading);
      write({ ...cache, revision: data.revision, dirty: changed });
      emit({ status: changed ? 'pending' : 'synced', pending: changed });
      again = changed;
    } catch (e) { if (!stopped) reportError(e); }
    finally { running = false; if (again && !stopped) schedule(); }
  }
  return {
    key,
    getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    start: () => { stopped = false; sync(); },
    stop: () => { stopped = true; clearTimeout(timer); },
    save(db) {
      if (stopped) throw new Error('La cuenta ya está cerrada.');
      validate(db);
      const copy = structuredClone(db);
      write({ ...cache, db: copy, dirty: true });
      emit({ db: copy, status: state.status === 'conflict' ? 'conflict' : online() ? 'pending' : 'offline', pending: true });
      schedule();
      return copy;
    },
    sync,
    async useCloud() {
      if (running) throw new Error('Espera a que termine la sincronización actual.');
      if (!online()) throw new Error('Conéctate para cargar los datos de Supabase.');
      running = true;
      try {
        const remote = await fetchRemote();
        if (stopped) return;
        if (!remote) throw new Error('No existe una copia en Supabase. Se conserva tu copia local.');
        write({ owner: userId, db: remote.data, revision: remote.revision, dirty: false });
        emit({ db: cache.db, pending: false, status: 'synced', error: '' });
      } finally { running = false; }
    },
  };
}
