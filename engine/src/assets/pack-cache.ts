const DB_NAME = 'cardtogame-asset-cache-v1';
const META_STORE = 'pack-meta';
const FILE_STORE = 'pack-files';

export interface CachedPackMeta {
  slug: string;
  version: string;
  sha256: string;
  totalBytes: number;
  fileCount: number;
  cachedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('无法打开 IndexedDB'));
  });
}

export async function getCachedPackMeta(slug: string): Promise<CachedPackMeta | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, 'readonly');
    const req = tx.objectStore(META_STORE).get(slug);
    req.onsuccess = () => resolve((req.result as CachedPackMeta) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUnpackedPack(
  meta: CachedPackMeta,
  files: Array<{ path: string; blob: Blob }>
): Promise<void> {
  await clearCachedPack(meta.slug);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, FILE_STORE], 'readwrite');
    const fileStore = tx.objectStore(FILE_STORE);
    const metaStore = tx.objectStore(META_STORE);

    for (const f of files) {
      const cleanPath = f.path.replace(/\\/g, '/').replace(/^\/+/, '');
      fileStore.put({ key: `${meta.slug}::${cleanPath}`, slug: meta.slug, path: cleanPath, blob: f.blob });
    }
    metaStore.put(meta);

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('写入 IndexedDB 失败'));
  });
}

export async function loadCachedAssetUrls(slug: string): Promise<Record<string, string>> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FILE_STORE, 'readonly');
    const req = tx.objectStore(FILE_STORE).openCursor();
    const map: Record<string, string> = {};
    const prefix = `${slug}::`;
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const val = cursor.value as { key: string; path: string; blob: Blob };
        if (val.key.startsWith(prefix) && val.blob) {
          map[val.path] = URL.createObjectURL(val.blob);
        }
        cursor.continue();
      } else {
        resolve(map);
      }
    };
    req.onerror = () => reject(req.error);
  });
}

export async function clearCachedPack(slug: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, FILE_STORE], 'readwrite');
    tx.objectStore(META_STORE).delete(slug);
    const fileStore = tx.objectStore(FILE_STORE);
    const prefix = `${slug}::`;
    const req = fileStore.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        if (String(cursor.key).startsWith(prefix)) cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
