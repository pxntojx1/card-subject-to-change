import type { World } from '../engine';
import { formatDate, formatMoney } from '../engine';

// IndexedDB: one store of worlds keyed by save slot, one of small summaries for the menu.
const DB = 'cstc';
const STORE = 'saves';
const META = 'meta';

export interface SaveMeta {
  slot: string;
  promotion: string;
  abbr: string;
  date: string;
  day: number;
  money: string;
  savedAt: number;
  /** An older copy of this save, kept in case something goes wrong. */
  backup?: { day: number; date: string };
}

/** Days of play between one spare copy and the next. */
const BACKUP_DAYS = 7;
const backupKey = (slot: string) => `${slot}~backup`;
const isBackup = (key: IDBValidKey) => String(key).endsWith('~backup');

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function metaFor(world: World, slot: string): SaveMeta {
  const p = world.promotions[world.playerPromotionId];
  return {
    slot, promotion: p?.name ?? 'Unknown', abbr: p?.abbr ?? '?', date: formatDate(world.startDate, world.day),
    day: world.day, money: formatMoney(p?.money ?? 0), savedAt: Date.now(),
  };
}

export function newSlot() {
  return `save-${Date.now().toString(36)}`;
}

/** What is stored under each slot, so a save can tell at once whether a spare copy is due. */
const stored = new Map<string, SaveMeta>();

/**
 * Save a world. Once a week of play it first puts aside the copy it is about to replace.
 * False when the browser won't store it (private mode, a sandbox, no space left): the game goes on, unsaved.
 */
export async function saveWorld(world: World, slot: string): Promise<boolean> {
  const old = stored.get(slot);
  const due = Boolean(old && old.day < world.day && world.day - (old.backup?.day ?? -BACKUP_DAYS) >= BACKUP_DAYS);
  // Without room for the spare copy, the save itself matters more.
  return (await put(world, slot, old, due)) || (due && (await put(world, slot, old, false)));
}

async function put(world: World, slot: string, old: SaveMeta | undefined, spare: boolean): Promise<boolean> {
  const backup = spare && old ? { day: old.day, date: old.date } : old?.backup;
  try {
    const db = await open();
    const tx = db.transaction([STORE, META], 'readwrite');
    const saves = tx.objectStore(STORE);
    const meta: SaveMeta = { ...metaFor(world, slot), ...(backup ? { backup } : {}) };
    if (spare) {
      // Requests run in order: this reads the old copy before the line below replaces it.
      const before = saves.get(slot);
      before.onsuccess = () => { if (before.result) saves.put(before.result, backupKey(slot)); };
    }
    saves.put(world, slot);
    tx.objectStore(META).put(meta, slot);
    await done(tx);
    stored.set(slot, meta);
    return true;
  } catch {
    return false;
  }
}

/** Bring back a save's spare copy as a save of its own, next to the one it came from. */
export async function restoreBackup(slot: string): Promise<string | undefined> {
  const w = await loadWorld(backupKey(slot));
  if (!w) return undefined;
  const to = newSlot();
  return (await saveWorld(w, to)) ? to : undefined;
}

/** Ask the browser not to clear saves when it is short of space. Some never do; others only for sites that ask. */
export function keepStorage() {
  void navigator.storage?.persist?.().catch(() => false);
}

export async function loadWorld(slot: string): Promise<World | undefined> {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(slot);
      req.onsuccess = () => resolve(req.result as World | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

/** Every save, newest first. Saves from before the menu existed get a summary built on the fly. */
export async function listSaves(): Promise<SaveMeta[]> {
  try {
    const db = await open();
    const [keys, metas] = await Promise.all([
      new Promise<IDBValidKey[]>((resolve, reject) => {
        const req = db.transaction(STORE).objectStore(STORE).getAllKeys();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
      new Promise<SaveMeta[]>((resolve, reject) => {
        const req = db.transaction(META).objectStore(META).getAll();
        req.onsuccess = () => resolve(req.result as SaveMeta[]);
        req.onerror = () => reject(req.error);
      }),
    ]);
    const known = new Set(metas.map((m) => m.slot));
    for (const k of keys) {
      if (known.has(String(k)) || isBackup(k)) continue;
      const w = await loadWorld(String(k));
      if (w) {
        const m = { ...metaFor(w, String(k)), savedAt: 0 };
        metas.push(m);
        const tx = db.transaction(META, 'readwrite');
        tx.objectStore(META).put(m, m.slot);
        await done(tx);
      }
    }
    for (const m of metas) stored.set(m.slot, m);
    return metas.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function deleteSave(slot: string) {
  stored.delete(slot);
  try {
    const db = await open();
    const tx = db.transaction([STORE, META], 'readwrite');
    tx.objectStore(STORE).delete(slot);
    tx.objectStore(STORE).delete(backupKey(slot));
    tx.objectStore(META).delete(slot);
    await done(tx);
  } catch {
    /* ignore */
  }
}

type Downloads = { save: (f: { filename: string; data: string | Blob }) => Promise<unknown> };
type ClaudeHost = { use: (name: string) => Promise<unknown> };

/** Offers a file. Inside the Claude artifact viewer this goes through its downloads capability. */
export async function download(filename: string, text: string | Uint8Array) {
  const data = typeof text === 'string' ? text : new Blob([text as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (host?.use) {
    const downloads = (await host.use('downloads')) as Downloads | null;
    if (downloads) {
      try { await downloads.save({ filename, data }); } catch { /* declined */ }
      return;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: 'application/json' }) : data);
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // Some browsers start the download after the click returns.
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** A save as a file the player keeps, to move it to another browser or site. */
export async function exportSave(slot: string) {
  const w = await loadWorld(slot);
  if (w) await exportWorld(w);
}

/** The same from a world in memory, for when the browser won't store it. */
export async function exportWorld(w: World) {
  const p = w.promotions[w.playerPromotionId];
  const date = formatDate(w.startDate, w.day).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  await download(`${p?.abbr ?? 'save'}-${date}.cstc-save.json`, JSON.stringify({ format: 'cstc-save', version: 1, world: w }));
}

/** Read a save file into a new slot. Returns an error message, or '' on success. */
export async function importSave(file: File): Promise<string> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return 'That file is not a save. Save files end in .cstc-save.json.';
  }
  const w = (json as { format?: string; world?: World }).format === 'cstc-save' ? (json as { world: World }).world : (json as World);
  if (!w || typeof w !== 'object' || !w.promotions || !w.wrestlers || !w.playerPromotionId || typeof w.day !== 'number') {
    return 'That file is not a save. To start from a database (.xlsx, .json or .mdb), use New save instead.';
  }
  return (await saveWorld(w, newSlot())) ? '' : 'This browser has no room for that save. Delete one you no longer play, or allow storage for this site.';
}
