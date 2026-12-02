// Pure-browser persistence: IndexedDB primary storage + localStorage hot backup + Base64/JSON export & import.

const DB_NAME = 'koma_sakuga_fishing_db';
const DB_VERSION = 1;
const STORE = 'saves';
const SAVE_KEY = 'primary_v1';
const LS_BACKUP_KEY = 'koma_sakuga_fishing_backup_v1';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveGameState(snapshot) {
  const payload = { ...snapshot, lastSavedAt: Date.now() };
  try {
    localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors on backup
  }
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(payload, SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already written to localStorage
  }
  return payload.lastSavedAt;
}

export async function loadGameState() {
  let idbData = null;
  let lsData = null;

  try {
    const raw = localStorage.getItem(LS_BACKUP_KEY);
    if (raw) lsData = JSON.parse(raw);
  } catch {
    lsData = null;
  }

  try {
    const db = await openDB();
    idbData = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    idbData = null;
  }

  if (idbData && lsData) {
    return (idbData.lastSavedAt || 0) >= (lsData.lastSavedAt || 0) ? idbData : lsData;
  }
  return idbData || lsData || null;
}

export async function clearGameState() {
  try { localStorage.removeItem(LS_BACKUP_KEY); } catch {}
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(SAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {}
}

export function encodeSaveCode(snapshot) {
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return 'KOMA1:' + btoa(bin);
}

export function decodeSaveCode(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed) throw new Error('存档码为空');
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const raw = trimmed.startsWith('KOMA1:') ? trimmed.slice(6) : trimmed;
  const bin = atob(raw);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
