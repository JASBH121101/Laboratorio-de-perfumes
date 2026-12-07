import { calculateEssenceFormula, validateEssenceFormula } from "./formula-model.js";

export const ESSENCE_PRODUCTION_SCHEMA_VERSION = 1;
const clean = (value, limit, label, required = false) => {
  const text = String(value ?? "").trim().replace(/\\s+/g, " ");
  if (required && !text) throw new Error(label + " es obligatorio.");
  if (text.length > limit) throw new Error(label + " no puede superar " + limit + " caracteres.");
  return text;
};
const iso = (value, label) => {
  const text = clean(value, 40, label, true);
  const time = Date.parse(text);
  if (!Number.isFinite(time)) throw new Error(label + " no es una fecha válida.");
  return new Date(time).toISOString();
};
const positive = (value, label, max = 100000) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > max) {
    throw new Error(label + " debe ser mayor que 0 y no superar " + max + ".");
  }
  return number;
};

export function validateEssenceProductionPlan(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("La orden de fabricación no es válida.");
  }
  if (record.schemaVersion !== ESSENCE_PRODUCTION_SCHEMA_VERSION) {
    throw new Error("La versión de la orden de fabricación no es compatible.");
  }
  if (!["planned", "executed"].includes(record.status)) {
    throw new Error("El estado de fabricación no es válido.");
  }
  const batchVolumeMl = positive(record.batchVolumeMl, "El volumen planificado");
  const concentrationPercent = positive(record.concentrationPercent, "La concentración introducida", 100);
  if (!Array.isArray(record.components) || record.components.length < 1 || record.components.length > 30) {
    throw new Error("La orden debe incluir entre 1 y 30 materias primas.");
  }
  const seen = new Set();
  const components = record.components.map((component) => {
    const essenceId = clean(component?.essenceId, 120, "Esencia", true);
    const lotId = clean(component?.lotId, 120, "Lote", true);
    const plannedMl = positive(component?.plannedMl, "La cantidad planificada por lote");
    const concentrateSharePercent = positive(component?.concentrateSharePercent, "La participación", 100);
    const unitCostAtPlan = Number(component?.unitCostAtPlan ?? 0);
    if (!Number.isFinite(unitCostAtPlan) || unitCostAtPlan < 0) {
      throw new Error("El costo unitario de referencia no es válido.");
    }
    if (!["NIO", "USD"].includes(component?.currency)) {
      throw new Error("La moneda de referencia debe ser NIO o USD.");
    }
    if (seen.has(lotId)) throw new Error("No repitas un lote en la orden de fabricación.");
    seen.add(lotId);
    const actualMl = component.actualMl == null ? null : Number(component.actualMl);
    if (actualMl !== null && (!Number.isFinite(actualMl) || actualMl < 0 || actualMl > 100000)) {
      throw new Error("El consumo real debe ser 0 ml o mayor y no superar 100.000 ml.");
    }
    if (record.status === "planned" && actualMl !== null) {
      throw new Error("Una orden pendiente no puede contener consumos reales.");
    }
    if (record.status === "executed" && actualMl === null) {
      throw new Error("La ejecución debe registrar el consumo real de cada lote.");
    }
    return { essenceId, lotId, plannedMl, concentrateSharePercent, unitCostAtPlan, currency: component.currency, actualMl };
  });
  const concentrateMl = positive(record.concentrateMl, "El concentrado calculado");
  const plannedTotal = components.reduce((sum, item) => sum + item.plannedMl, 0);
  if (Math.abs(plannedTotal - concentrateMl) > 0.001) {
    throw new Error("Las cantidades planificadas deben coincidir con el volumen de concentrado.");
  }
  const vehicleMl = Number(record.vehicleMl);
  if (!Number.isFinite(vehicleMl) || vehicleMl < 0 || vehicleMl > 100000) throw new Error("El volumen de vehículo no es válido.");
  const actualOutputMl = record.status === "executed" ? positive(record.actualOutputMl, "El volumen real producido") : null;
  const executedAt = record.status === "executed" ? iso(record.executedAt, "La fecha de ejecución") : null;
  return {
    schemaVersion: ESSENCE_PRODUCTION_SCHEMA_VERSION,
    id: clean(record.id, 120, "Identificador", true),
    formulaId: clean(record.formulaId, 120, "Hoja de formulación", true),
    formulaName: clean(record.formulaName, 120, "Nombre de la fórmula", true),
    productName: clean(record.productName, 120, "Nombre de la producción", true),
    batchCode: clean(record.batchCode, 80, "Código de producción", true),
    batchVolumeMl, concentrationPercent, concentrateMl, vehicleMl,
    components,
    status: record.status,
    actualOutputMl,
    executedAt,
    notes: clean(record.notes, 700, "Observaciones"),
    createdAt: iso(record.createdAt, "La fecha de creación"),
    updatedAt: iso(record.updatedAt, "La fecha de actualización")
  };
}

export function createEssenceProductionPlan(input = {}, {
  id = input.id ?? ("production-" + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36))),
  now = new Date().toISOString()
} = {}) {
  const formula = validateEssenceFormula(input.formula);
  const lots = Array.isArray(input.lots) ? input.lots : [];
  const calculation = calculateEssenceFormula(formula, lots);
  if (!calculation.allLotsResolved) throw new Error("Todos los lotes de la fórmula deben estar disponibles.");
  if (!calculation.stockIsSufficient) throw new Error("No hay saldo suficiente para preparar esta orden. Revisá las cantidades antes de continuar.");
  return validateEssenceProductionPlan({
    schemaVersion: ESSENCE_PRODUCTION_SCHEMA_VERSION,
    id, formulaId: formula.id, formulaName: formula.name,
    productName: input.productName, batchCode: input.batchCode,
    batchVolumeMl: calculation.batchVolumeMl,
    concentrationPercent: calculation.concentrationPercent,
    concentrateMl: calculation.concentrateMl,
    vehicleMl: calculation.vehicleMl,
    components: calculation.components.map((item) => ({
      essenceId: item.essenceId, lotId: item.lotId,
      plannedMl: item.requiredMl,
      concentrateSharePercent: item.concentrateSharePercent,
      unitCostAtPlan: item.unitCost ?? 0,
      currency: item.currency ?? lots.find((lot) => lot.id === item.lotId)?.currency ?? "NIO",
      actualMl: null
    })),
    status: "planned", actualOutputMl: null, executedAt: null,
    notes: input.notes ?? "", createdAt: now, updatedAt: now
  });
}

export function executeEssenceProductionPlan(plan, {
  actualOutputMl, actualConsumptions, executedAt = new Date().toISOString()
} = {}) {
  const current = validateEssenceProductionPlan(plan);
  if (current.status !== "planned") throw new Error("Esta orden ya fue ejecutada y no puede descontarse dos veces.");
  if (!Array.isArray(actualConsumptions) || actualConsumptions.length !== current.components.length) {
    throw new Error("Registrá el consumo real de cada lote de la orden.");
  }
  const byLot = new Map();
  for (const entry of actualConsumptions) {
    const lotId = clean(entry?.lotId, 120, "Lote", true);
    const consumedMl = Number(entry?.consumedMl);
    if (!Number.isFinite(consumedMl) || consumedMl < 0 || consumedMl > 100000) {
      throw new Error("Cada consumo real debe ser 0 ml o mayor y no superar 100.000 ml.");
    }
    if (byLot.has(lotId)) throw new Error("No repitas un lote en los consumos reales.");
    byLot.set(lotId, consumedMl);
  }
  const components = current.components.map((component) => {
    if (!byLot.has(component.lotId)) throw new Error("Falta el consumo real del lote " + component.lotId + ".");
    return { ...component, actualMl: byLot.get(component.lotId) };
  });
  if (byLot.size !== current.components.length) throw new Error("La ejecución contiene lotes que no pertenecen a esta orden.");
  return validateEssenceProductionPlan({
    ...current, components, status: "executed",
    actualOutputMl: positive(actualOutputMl, "El volumen real producido"),
    executedAt, updatedAt: executedAt
  });
}
