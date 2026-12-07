import test from "node:test";
import assert from "node:assert/strict";
import {
  createMacerationBatch, evaluateMacerationBatch, extendMacerationBatch,
  recommendMacerationWindow, validateMacerationBatch
} from "../src/js/features/essences/maceration-model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceFormula } from "../src/js/features/essences/formula-model.js";
import { createEssenceProductionPlan } from "../src/js/features/essences/production-model.js";
import { createEssenceBackup, parseEssenceBackup } from "../src/js/features/essences/backup.js";
import { auditEssenceLab } from "../src/js/features/essences/audit.js";

const now = "2026-12-07T05:00:00.000Z";
function memoryStorage() {
  const data = new Map();
  return { getItem:key=>data.has(key)?data.get(key):null, setItem:(key,value)=>data.set(key,String(value)), removeItem:key=>data.delete(key) };
}
function executedProduction(id = "production-a") {
  return {
    id, status: "executed", formulaId: "formula-a", formulaName: "Club de Nuit EDP",
    productName: "Club de Nuit Intense", batchCode: "JB-CDN-001",
    concentrationPercent: 20, batchVolumeMl: 100, actualOutputMl: 96,
    executedAt: now, components: [{ essenceId: "essence-a", lotId: "lot-a", actualMl: 20 }]
  };
}
function makeRecord(id = "maceration-a", production = executedProduction(), history = []) {
  return createMacerationBatch(production, {
    families: ["Amaderada", "Cítrica"], intensity: "medium", complexity: "simple", unitsProduced: 10
  }, history, { id, now });
}
function profile(id, name) { return createEssenceProfile({ name, family: "Amaderada" }, { id, now }); }
function lot(id, essenceId) {
  return createEssenceLot({
    essenceId, lotCode: id, purchasedAt: "2026-12-06", quantityMl: 100,
    remainingMl: 100, purchaseCost: 400, currency: "NIO"
  }, { id, now });
}

test("Blocks 1–2: the maceration window responds to family, intensity and composition complexity", () => {
  const fresh = recommendMacerationWindow({
    concentrationPercent: 15, families: ["Cítrica"], intensity: "soft", complexity: "simple"
  });
  const deep = recommendMacerationWindow({
    concentrationPercent: 15, families: ["Amaderada", "Ambarada"], intensity: "intense", complexity: "complex"
  });
  assert.ok(deep.minimumDays > fresh.minimumDays);
  assert.ok(deep.maximumDays > fresh.maximumDays);
  assert.equal(fresh.source, "heuristic");
  assert.equal(fresh.confidence, "low");
});

test("Blocks 1–2: concentration widens uncertainty without automatically increasing the minimum", () => {
  const standard = recommendMacerationWindow({
    concentrationPercent: 15, families: ["Floral"], intensity: "medium", complexity: "moderate"
  });
  const high = recommendMacerationWindow({
    concentrationPercent: 35, families: ["Floral"], intensity: "medium", complexity: "moderate"
  });
  assert.equal(high.minimumDays, standard.minimumDays);
  assert.ok(high.maximumDays >= standard.maximumDays);
  assert.notEqual(high.concentrationBand, standard.concentrationBand);
});

test("Blocks 2 and 6: approved historical batches calibrate later recommendations", () => {
  const prior = evaluateMacerationBatch(makeRecord("prior"), {
    decision: "approved", notes: "Integración sensorial aceptable", evaluatedAt: "2026-12-27T05:00:00.000Z"
  });
  const suggestion = recommendMacerationWindow({
    concentrationPercent: 20, families: ["Amaderada"], intensity: "medium", complexity: "simple", history: [prior]
  });
  assert.equal(suggestion.source, "historical");
  assert.equal(suggestion.historySampleSize, 1);
  assert.ok(suggestion.minimumDays >= 18 && suggestion.minimumDays <= 22);
});

test("Blocks 3–4: one production run creates one independent maceration lot", () => {
  const first = makeRecord("batch-one", executedProduction());
  const anotherRun = makeRecord("batch-two", executedProduction("production-b"));
  assert.equal(first.unitsProduced, 10);
  assert.equal(first.productionId, "production-a");
  assert.notEqual(first.id, anotherRun.id);
  assert.notEqual(first.productionId, anotherRun.productionId);
  assert.equal(validateMacerationBatch(first).status, "resting");
});

test("Blocks 4–5: sensory evaluations preserve history and require explicit human approval", () => {
  const first = makeRecord();
  const evaluating = evaluateMacerationBatch(first, {
    decision: "continue", notes: "Se percibe una salida todavía áspera.",
    sensoryChanges: "La nota cítrica está más integrada.", evaluatedAt: "2026-12-14T05:00:00.000Z"
  });
  assert.equal(evaluating.status, "evaluating");
  assert.equal(evaluating.evaluations.length, 1);
  assert.equal(evaluating.nextEvaluationAt, "2026-12-21T05:00:00.000Z");
  const approved = evaluateMacerationBatch(evaluating, {
    decision: "approved", notes: "Evaluación sensorial humana satisfactoria.",
    evaluatedAt: "2026-12-21T05:00:00.000Z"
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.nextEvaluationAt, approved.approvedAt);
  assert.ok(approved.approvedAt);
  assert.throws(() => evaluateMacerationBatch(approved, {
    decision: "continue", notes: "No debe aceptarse", evaluatedAt: "2026-12-22T05:00:00.000Z"
  }), /aprobado/);
});

test("Blocks 4–5: manual extension appends history and moves the next evaluation date", () => {
  const first = makeRecord();
  const extended = extendMacerationBatch(first, {
    addedDays: 7, reason: "Persisten notas ásperas en la evaluación.",
    at: "2026-12-14T05:00:00.000Z"
  });
  assert.equal(extended.status, "needs-more-time");
  assert.equal(extended.recommendation.maximumDays, first.recommendation.maximumDays + 7);
  assert.equal(extended.extensions.length, 1);
  assert.equal(extended.extensions[0].reason, "Persisten notas ásperas en la evaluación.");
  assert.equal(extended.nextEvaluationAt, "2026-12-21T05:00:00.000Z");
});

test("Blocks 3 and 5: repository links one maceration record to an executed production", async () => {
  const repo = createEssenceRepository({ indexedDBApi: null, storage: memoryStorage() });
  const essence = profile("essence-a", "Base amaderada");
  const rawLot = lot("lot-a", essence.id);
  const formula = createEssenceFormula({
    name: "Prueba EDP", batchVolumeMl: 100, concentrationPercent: 20,
    components: [{ essenceId: essence.id, lotId: rawLot.id, concentrateSharePercent: 100 }]
  }, { id: "formula-a", now });
  await repo.put(essence);
  await repo.putLot(rawLot);
  await repo.putFormula(formula);
  const plan = createEssenceProductionPlan({
    formula, lots: [rawLot], productName: "Club de Nuit Intense", batchCode: "JB-CDN-001"
  }, { id: "production-a", now });
  await repo.putProductionPlan(plan);
  const executed = await repo.executeProductionPlan("production-a", {
    actualOutputMl: 96, actualConsumptions: [{ lotId: rawLot.id, consumedMl: 20 }], executedAt: now
  });
  const record = makeRecord("maceration-a", executed);
  await repo.putMacerationBatch(record);
  assert.equal((await repo.listMacerationBatches()).length, 1);
  await assert.rejects(repo.putMacerationBatch({ ...record, id: "duplicate-id" }), /un solo registro/);
  assert.equal((await repo.getMacerationBatch(record.id)).productionId, executed.id);
  const evaluated=evaluateMacerationBatch(record,{decision:"continue",notes:"Se requiere otra revisión.",evaluatedAt:"2026-12-14T05:00:00.000Z"});
  await repo.putMacerationBatch(evaluated);
  await assert.rejects(repo.putMacerationBatch({...evaluated,evaluations:[]}),/no se puede eliminar ni modificar/);
  assert.equal((await repo.getMacerationBatch(record.id)).evaluations.length,1);
});

test("Block 5: backups include maceration and accept legacy backups without maceration", async () => {
  const legacy = {
    schemaVersion: 1, essences: [], lots: [], documents: [], formulas: [],
    productions: [], finishedStock: [], costSheets: [], stocktakes: []
  };
  const oldBackup = await createEssenceBackup(legacy, { now });
  const restoredOld = parseEssenceBackup(JSON.stringify(oldBackup));
  assert.deepEqual(restoredOld.macerations, []);
  const currentBackup = await createEssenceBackup({ ...legacy, macerations: [makeRecord()] }, { now });
  assert.equal(parseEssenceBackup(JSON.stringify(currentBackup)).macerations.length, 1);
});

test("Block 5: audit detects maceration records without a matching executed production", () => {
  const report = auditEssenceLab({
    essences: [], lots: [], documents: [], formulas: [], productions: [],
    finishedStock: [], costSheets: [], stocktakes: [], macerations: [makeRecord()]
  });
  assert.equal(report.status, "needs-review");
  assert.ok(report.issues.some(issue => issue.includes("no corresponde a una fabricación ejecutada")));
});

test("Block 6: invalid concentration, extension and empty sensory evaluation are rejected", () => {
  const record = makeRecord();
  assert.throws(() => validateMacerationBatch({ ...record, concentrationPercent: 0 }), /concentración/);
  assert.throws(() => extendMacerationBatch(record, { addedDays: 0, reason: "Sin motivo" }), /entero entre 1 y 60/);
  assert.throws(() => evaluateMacerationBatch(record, { decision: "approved", notes: "" }), /Notas de evaluación es obligatorio/);
});
