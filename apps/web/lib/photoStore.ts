const DB_NAME = "TEMUBALIK_IMG_DB";
const DB_VERSION = 1;
const STORE_NAME = "photos";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("IndexedDB tidak tersedia di lingkungan ini."));
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      dbPromise = null;
      reject(new Error("Gagal membuka IndexedDB."));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
  });

  return dbPromise;
}

export interface PhotoItem {
  id: string;
  blob: Blob;
  mimeType: string;
  size: number;
  createdAt: string;
}

export async function save(photo: PhotoItem): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      store.put(photo);

      let settled = false;

      const fulfill = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const rejectWith = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      transaction.oncomplete = fulfill;
      transaction.onerror = () =>
        rejectWith(
          transaction.error
            ? new Error(transaction.error.message)
            : new Error("Gagal menyimpan foto ke IndexedDB.")
        );
      transaction.onabort = () =>
        rejectWith(new Error("Transaksi penyimpanan foto dibatalkan."));
    });
  } catch {
    throw new Error("IndexedDB tidak tersedia atau operasi gagal.");
  }
}

export async function get(id: string): Promise<PhotoItem | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readonly");
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        resolve(request.result ?? null);
      };
      request.onerror = () => {
        reject(new Error("Gagal membaca foto dari IndexedDB."));
      };
    });
  } catch {
    return null;
  }
}

export async function deletePhoto(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME], "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      store.delete(id);

      let settled = false;

      const fulfill = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const rejectWith = (error: Error) => {
        if (settled) return;
        settled = true;
        reject(error);
      };

      transaction.oncomplete = fulfill;
      transaction.onerror = () =>
        rejectWith(
          transaction.error
            ? new Error(transaction.error.message)
            : new Error("Gagal menghapus foto dari IndexedDB.")
        );
      transaction.onabort = () =>
        rejectWith(new Error("Transaksi penghapusan foto dibatalkan."));
    });
  } catch {
    throw new Error("IndexedDB tidak tersedia atau operasi gagal.");
  }
}

export { deletePhoto as delete };
