import { useState } from 'react';

// UI choices (tabs, sorting, filters) kept for the session, so coming back to a page finds it as you left it.
const store = new Map<string, unknown>();

export function useSticky<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => (store.has(key) ? (store.get(key) as T) : initial));
  return [value, (v: T) => { store.set(key, v); setValue(v); }];
}
