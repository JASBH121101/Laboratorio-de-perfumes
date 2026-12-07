\
import test from "node:test";
import assert from "node:assert/strict";
import { ESSENCE_SCHEMA_VERSION, createEssenceProfile, validateEssenceProfile, createEssenceLot, validateEssenceLot } from "../src/js/features/essences/model.js";

test("essence profiles normalize identity, audience and olfactory descriptors", () => {
  const record = createEssenceProfile({
    name: "  Santal 33  ", supplierName: "Aromáticos Nicaragua", referencePerfume: "Le Labo Santal 33",
    audience: "unisex", family: "Amaderada", accords: "Amaderado, cremoso, amaderado",
    topNotes: "Cardamomo, violeta", heartNotes: ["Sándalo", "Cedro"], baseNotes: "Cuero"
  }, { id: "essence-santal", now: "2026-12-07T00:00:00.000Z" });
  assert.equal(record.schemaVersion, ESSENCE_SCHEMA_VERSION);
  assert.equal(record.identity.name, "Santal 33");
  assert.equal(record.identity.audience, "unisex");
  assert.deepEqual(record.olfactory.accords, ["Amaderado", "cremoso"]);
  assert.deepEqual(record.olfactory.notes.top, ["Cardamomo", "violeta"]);
  assert.deepEqual(record.olfactory.notes.heart, ["Sándalo", "Cedro"]);
  assert.equal(record.provenance.status, "pending");
  assert.equal(record.olfactory.status, "pending");
});

test("missing descriptors stay empty rather than being inferred", () => {
  const record = createEssenceProfile({ name: "Esencia sin ficha" }, { id: "essence-empty", now: "2026-12-07T00:00:00.000Z" });
  assert.equal(record.olfactory.family, "");
  assert.deepEqual(record.olfactory.notes, { top: [], heart: [], base: [] });
  assert.deepEqual(record.olfactory.accords, []);
  assert.equal(record.identity.audience, "unspecified");
});

test("profile validation rejects missing names, invalid audience and unsupported schema", () => {
  assert.throws(() => createEssenceProfile({ name: " " }), /Nombre de la esencia es obligatorio/);
  const record = createEssenceProfile({ name: "Prueba" }, { now: "2026-12-07T00:00:00.000Z" });
  assert.throws(() => validateEssenceProfile({ ...record, schemaVersion: 99 }), /no es compatible/);
  assert.throws(() => validateEssenceProfile({ ...record, identity: { ...record.identity, audience: "everyone" } }), /público válido/);
  assert.throws(() => createEssenceProfile({ name: "x".repeat(91) }), /90 caracteres/);
});

test("editing preserves identifier and creation date but updates modified time", () => {
  const original = createEssenceProfile({ name: "Inicial" }, { id: "essence-edit", now: "2026-12-01T00:00:00.000Z" });
  const updated = createEssenceProfile({ name: "Actualizada", family: "Floral" }, { existing: original, now: "2026-12-07T00:00:00.000Z" });
  assert.equal(updated.id, original.id);
  assert.equal(updated.createdAt, original.createdAt);
  assert.equal(updated.updatedAt, "2026-12-07T00:00:00.000Z");
});

test("lot model preserves exact ml decimals and rejects invalid amounts", () => {
  const lot = createEssenceLot({
    essenceId: "essence-santal", lotCode: "AR-2026-01", quantityMl: 100.25, remainingMl: 87.75,
    purchaseCost: 550, currency: "NIO", purchasedAt: "2026-12-07"
  }, { id: "lot-1", now: "2026-12-07T00:00:00.000Z" });
  assert.equal(lot.quantityMl, 100.25);
  assert.equal(lot.remainingMl, 87.75);
  assert.equal(lot.currency, "NIO");
  assert.throws(() => validateEssenceLot({ ...lot, remainingMl: 101 }), /entre 0 y la cantidad comprada/);
  assert.throws(() => createEssenceLot({ essenceId: "essence-santal", quantityMl: 0 }), /mayor que 0 ml/);
  assert.throws(() => validateEssenceLot({ ...lot, currency: "EUR" }), /NIO o USD/);
});
