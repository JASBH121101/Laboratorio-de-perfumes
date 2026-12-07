import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile } from "../src/js/features/essences/model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";

function memoryStorage() {
  const data = new Map();
  return { getItem(key) { return data.has(key) ? data.get(key) : null; }, setItem(key, value) { data.set(key, String(value)); }, removeItem(key) { data.delete(key); } };
}
const sample = (id, name = id) => createEssenceProfile({ name }, { id, now: "2026-12-07T00:00:00.000Z" });

test("localStorage fallback supports create, list, get, update and remove", async () => {
  const repository = createEssenceRepository({ indexedDBApi: null, storage: memoryStorage() });
  assert.equal(repository.getStorageMode(), "localStorage");
  await repository.put(sample("essence-a", "Santal 33"));
  assert.equal((await repository.list()).length, 1);
  assert.equal((await repository.get("essence-a")).identity.name, "Santal 33");
  await repository.put(sample("essence-a", "Santal 33 revisada"));
  assert.equal((await repository.list())[0].identity.name, "Santal 33 revisada");
  await repository.remove("essence-a");
  assert.deepEqual(await repository.list(), []);
});

test("essence records use a storage key separate from the existing archive", async () => {
  const storage = memoryStorage();
  const repository = createEssenceRepository({ indexedDBApi: null, storage });
  await repository.put(sample("essence-a"));
  assert.ok(storage.getItem("jb-perfume-lab-essences-v1"));
  assert.equal(storage.getItem("jb-vpl-archive-v1"), null);
});

test("repository validates records before writing and supports clear", async () => {
  const repository = createEssenceRepository({ indexedDBApi: null, storage: memoryStorage() });
  await assert.rejects(repository.put(null), /registro de esencia no es válido/);
  await repository.put(sample("essence-a"));
  await repository.put(sample("essence-b"));
  await repository.clear();
  assert.deepEqual(await repository.list(), []);
});

test("catalog uses an independent IndexedDB database and object store", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/js/features/essences/repository.js", import.meta.url), "utf8");
  assert.match(source, /jb-perfume-lab-essence-catalog/);
  assert.match(source, /createObjectStore\(STORE,\s*\{keyPath:"id"\}\)/);
  assert.match(source, /createObjectStore\(DOCUMENTS,\s*\{keyPath:"id"\}\)/);
  assert.match(source, /createObjectStore\(FORMULAS,\s*\{keyPath:"id"\}\)/);
  assert.match(source, /DB_VERSION=7/);
  assert.equal(source.includes("jb-virtual-perfume-lab"), false);
});
