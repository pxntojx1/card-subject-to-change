import { useSyncExternalStore } from 'react';
import { COMPARE_MAX } from '../engine';

// The wrestlers picked for side-by-side comparison. Lives outside the save:
// it is a reading aid, not part of the game.
let picked: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toggleCompare(id: string) {
  picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-COMPARE_MAX);
  emit();
}
export function setCompare(ids: string[]) { picked = ids.slice(0, COMPARE_MAX); emit(); }
export function useCompare(): string[] {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => picked);
}
