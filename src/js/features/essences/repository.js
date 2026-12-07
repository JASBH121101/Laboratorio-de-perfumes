\
import { validateEssenceProfile } from "./model.js";

const DB_NAME = "jb-perfume-lab-essence-catalog";
const DB_VERSION = 1;
const STORE_NAME = "essences";
const FALLBACK_KEY = "jb-perfume-lab-essences-v1";

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Falló una operación del catálogo de esencias."));
  });
}
function transactionFinished(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error("La operación del catálogo fue cancelada."));
    transaction.onerror = () => reject(transaction.error || new Error("Falló la transacción del catálogo."));
  });
}
function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}
function readFallback(storage) {
  if (!storage) throw new Error("El almacenamiento local no está disponible en este navegador.");
  const raw = storage.getItem(FALLBACK_KEY);
  if (!raw) return [];
  const value = JSON.parse(raw);
  return Array.isArray(value) ? value.map(validateEssenceProfile) : [];
}
function writeFallback(storage, records) {
  if (!storage) throw new Error("El almacenamiento local no está disponible en este navegador.");
  storage.setItem(FALLBACK_KEY, JSON.stringify(records.map(validateEssenceProfile)));
}

export function createEssenceRepository({ indexedDBApi = globalThis.indexedDB, storage = defaultStorage() } = {}) {
  let databasePromise = null;
  let fallbackRequired = !indexedDBApi;
  async function openDatabase() {
    if (fallbackRequired) return null;
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDBApi.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
        };
        request.onsuccess = () => {
          request.result.onversionchange = () => request.result.close();
          resolve(request.result);
        };
        request.onerror = () => reject(request.error || new Error("No se pudo abrir el catálogo local."));
        request.onblocked = () => reject(new Error("Cerrá otras pestañas de JB Perfume Lab para actualizar el catálogo."));
      }).catch(() => {
        fallbackRequired = true;
        databasePromise = Promise.resolve(null);
        return null;
      });
    }
    return databasePromise;
  }
  async function list() {
    const database = await openDatabase();
    let records;
    if (!database) records = readFallback(storage);
    else {
      const tx = database.transaction(STORE_NAME, "readonly");
      const finished = transactionFinished(tx);
      records = await requestResult(tx.objectStore(STORE_NAME).getAll());
      await finished;
    }
    return records.map(validateEssenceProfile).sort((a, b) => a.identity.name.localeCompare(b.identity.name, "es", { sensitivity: "base" }));
  }
  async function get(id) {
    const database = await openDatabase();
    let record;
    if (!database) record = readFallback(storage).find((item) => item.id === id);
    else {
      const tx = database.transaction(STORE_NAME, "readonly");
      const finished = transactionFinished(tx);
      record = await requestResult(tx.objectStore(STORE_NAME).get(id));
      await finished;
    }
    return record ? validateEssenceProfile(record) : null;
  }
  async function put(profile) {
    const record = validateEssenceProfile(profile);
    const database = await openDatabase();
    if (!database) {
      const records = readFallback(storage);
      const index = records.findIndex((item) => item.id === record.id);
      if (index >= 0) records[index] = record; else records.push(record);
      writeFallback(storage, records);
    } else {
      const tx = database.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      await transactionFinished(tx);
    }
    return record;
  }
  async function remove(id) {
    const database = await openDatabase();
    if (!database) writeFallback(storage, readFallback(storage).filter((item) => item.id !== id));
    else {
      const tx = database.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      await transactionFinished(tx);
    }
  }
  async function clear() {
    const database = await openDatabase();
    if (!database) {
      if (!storage) throw new Error("El almacenamiento local no está disponible en este navegador.");
      storage.removeItem(FALLBACK_KEY);
    } else {
      const tx = database.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      await transactionFinished(tx);
    }
  }
  return { list, get, put, remove, clear, getStorageMode: () => fallbackRequired ? "localStorage" : "IndexedDB" };
}
