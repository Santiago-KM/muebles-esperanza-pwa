import { seed, validate } from './domain.js';
export const KEY = 'muebles-esperanza-pwa-v1';
export function load(storage = localStorage) {
  const saved = storage.getItem(KEY);
  return saved === null ? seed() : validate(JSON.parse(saved));
}
export function persist(db, storage = localStorage) {
  validate(db);
  storage.setItem(KEY, JSON.stringify(db));
  return db;
}
