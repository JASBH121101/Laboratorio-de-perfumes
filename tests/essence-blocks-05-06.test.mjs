import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceDocument, validateEssenceDocument, validateDocumentAttachment } from "../src/js/features/essences/evidence-model.js";
import { createEssenceFormula, calculateEssenceFormula } from "../src/js/features/essences/formula-model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";

function memoryStorage() {
  const data = new Map();
  return { getItem: (key) => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const stamp = "2026-12-07T00:00:00.000Z";
const essence = (id, name = id) => createEssenceProfile({ name }, { id, now: stamp });
const lot = (id, essenceId, quantityMl, remainingMl, purchaseCost, currency = "NIO") => createEssenceLot({
  essenceId, lotCode: id, purchasedAt: "2026-12-06", quantityMl, remainingMl, purchaseCost, currency
}, { id, now: stamp });

test("Block 05: evidence records validate type, source, dates and manual review state", () => {
  const record = createEssenceDocument({
    essenceId: "essence-1", kind: "ifra", title: "Documento IFRA proveedor", issuer: "Proveedor",
    referenceCode: "IFRA-2026", issueDate: "2026-01-01", expiryDate: "2027-01-01",
    sourceUrl: "https://example.com/ifra.pdf", status: "reviewed"
  }, { id: "doc-1", now: stamp });
  assert.equal(record.kind, "ifra");
  assert.equal(record.status, "reviewed");
  assert.equal(record.expiryDate, "2027-01-01");
  assert.throws(() => validateEssenceDocument({ ...record, sourceUrl: "javascript:alert(1)" }), /HTTP o HTTPS/);
  assert.throws(() => validateEssenceDocument({ ...record, expiryDate: "2025-01-01" }), /anterior a la fecha de emisión/);
  assert.throws(() => createEssenceDocument({ essenceId: "essence-1", kind: "sds", title: "Sin fuente" }), /Adjuntá un archivo o registrá la URL/);
});

test("Block 05: attachment type and size are restricted and file names are sanitized", () => {
  const pdf = validateDocumentAttachment({ name: "../../hoja.pdf", type: "application/pdf", size: 1024 });
  assert.equal(pdf.fileName, ".._.._hoja.pdf");
  assert.equal(pdf.fileSize, 1024);
  assert.throws(() => validateDocumentAttachment({ name: "script.js", type: "text/javascript", size: 100 }), /PDF, JPG, PNG o WEBP/);
  assert.throws(() => validateDocumentAttachment({ name: "large.pdf", type: "application/pdf", size: 9 * 1024 * 1024 }), /8 MB/);
});

test("Block 06: user-entered concentration and concentrate shares convert to exact ml", () => {
  const first = lot("lot-a", "essence-a", 100, 40, 500, "NIO");
  const second = lot("lot-b", "essence-b", 100, 50, 20, "USD");
  const formula = createEssenceFormula({
    name: "Prueba 100 ml", batchVolumeMl: 100, concentrationPercent: 20, vehicleName: "Vehículo manual",
    components: [
      { essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 60 },
      { essenceId: "essence-b", lotId: "lot-b", concentrateSharePercent: 40 }
    ]
  }, { id: "formula-1", now: stamp });
  const result = calculateEssenceFormula(formula, [first, second]);
  assert.equal(result.concentrateMl, 20);
  assert.equal(result.vehicleMl, 80);
  assert.equal(result.components[0].requiredMl, 12);
  assert.equal(result.components[1].requiredMl, 8);
  assert.equal(result.currencyTotals.NIO, 60);
  assert.equal(result.currencyTotals.USD, 1.6);
  assert.equal(result.stockIsSufficient, true);
  assert.equal(first.remainingMl, 40);
  assert.equal(second.remainingMl, 50);
});

test("Block 06: invalid distributions, repeated lots and stock shortages are rejected or surfaced", () => {
  const first = lot("lot-a", "essence-a", 100, 2, 500);
  const second = lot("lot-b", "essence-b", 100, 50, 200);
  assert.throws(() => createEssenceFormula({
    name: "Total incorrect", batchVolumeMl: 100, concentrationPercent: 20,
    components: [{ essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 60 }]
  }, { id: "formula-invalid", now: stamp }), /sumar exactamente 100/);
  assert.throws(() => createEssenceFormula({
    name: "Lote repetido", batchVolumeMl: 100, concentrationPercent: 20,
    components: [
      { essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 50 },
      { essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 50 }
    ]
  }, { id: "formula-duplicate", now: stamp }), /No repitas el mismo lote/);
  const formula = createEssenceFormula({
    name: "Sin stock suficiente", batchVolumeMl: 100, concentrationPercent: 20,
    components: [
      { essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 60 },
      { essenceId: "essence-b", lotId: "lot-b", concentrateSharePercent: 40 }
    ]
  }, { id: "formula-short", now: stamp });
  const result = calculateEssenceFormula(formula, [first, second]);
  assert.equal(result.stockIsSufficient, false);
  assert.equal(result.components[0].shortageMl, 10);
});

test("documents and formulation sheets persist locally and protect linked essence and lots", async () => {
  const storage = memoryStorage();
  const repository = createEssenceRepository({ indexedDBApi: null, storage });
  await repository.put(essence("essence-a", "Santal"));
  await repository.put(essence("essence-b", "Cedro"));
  await repository.putLot(lot("lot-a", "essence-a", 100, 80, 500));
  await repository.putLot(lot("lot-b", "essence-b", 100, 70, 200));
  const doc = createEssenceDocument({
    essenceId: "essence-a", lotId: "lot-a", kind: "technical-sheet", title: "Ficha técnica",
    sourceUrl: "https://example.com/technical-sheet.pdf"
  }, { id: "doc-a", now: stamp });
  await repository.putDocument(doc);
  assert.equal((await repository.listDocuments()).length, 1);
  const formula = createEssenceFormula({
    name: "Hoja guardada", batchVolumeMl: 50, concentrationPercent: 20,
    components: [
      { essenceId: "essence-a", lotId: "lot-a", concentrateSharePercent: 75 },
      { essenceId: "essence-b", lotId: "lot-b", concentrateSharePercent: 25 }
    ]
  }, { id: "formula-a", now: stamp });
  await repository.putFormula(formula);
  assert.equal((await repository.listFormulas()).length, 1);
  await assert.rejects(repository.removeLot("lot-a"), /documentos vinculados/);
  await assert.rejects(repository.remove("essence-a"), /lotes asociados/);
  await repository.removeFormula("formula-a");
  await repository.removeDocument("doc-a");
  await repository.removeLot("lot-a");
  await repository.removeLot("lot-b");
  await repository.remove("essence-a");
  await repository.remove("essence-b");
});

test("file attachments require IndexedDB while localStorage keeps document links", async () => {
  const repository = createEssenceRepository({ indexedDBApi: null, storage: memoryStorage() });
  await repository.put(essence("essence-a"));
  const attachment = { name: "sds.pdf", type: "application/pdf", size: 1024 };
  const doc = createEssenceDocument({
    essenceId: "essence-a", kind: "sds", title: "SDS local", attachment
  }, { id: "doc-file", now: stamp });
  await assert.rejects(repository.putDocument(doc, { attachment }), /requieren IndexedDB/);
  const linkOnly = createEssenceDocument({
    essenceId: "essence-a", kind: "sds", title: "SDS por enlace", sourceUrl: "https://example.com/sds.pdf"
  }, { id: "doc-link", now: stamp });
  await repository.putDocument(linkOnly);
  assert.equal((await repository.listDocuments()).length, 1);
});
