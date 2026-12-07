export const ESSENCE_FORMULA_SCHEMA_VERSION = 1;

const clean = (value, limit, label, required = false) => {
  const text = String(value ?? "").trim().replace(/\s+/g, " ");
  if (required && !text) throw new Error(label + " es obligatorio.");
  if (text.length > limit) throw new Error(label + " no puede superar " + limit + " caracteres.");
  return text;
};

export function validateEssenceFormula(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("La hoja de formulación no es válida.");
  }
  if (record.schemaVersion !== ESSENCE_FORMULA_SCHEMA_VERSION) {
    throw new Error("La versión de la hoja de formulación no es compatible.");
  }
  const batchVolumeMl = Number(record.batchVolumeMl);
  const concentrationPercent = Number(record.concentrationPercent);
  if (!Number.isFinite(batchVolumeMl) || batchVolumeMl <= 0 || batchVolumeMl > 100000) {
    throw new Error("El volumen total debe ser mayor que 0 y no superar 100.000 ml.");
  }
  if (!Number.isFinite(concentrationPercent) || concentrationPercent <= 0 || concentrationPercent > 100) {
    throw new Error("La concentración introducida debe estar entre 0 y 100 %.");
  }
  if (!Array.isArray(record.components) || record.components.length < 1 || record.components.length > 30) {
    throw new Error("La hoja debe tener entre 1 y 30 materias primas.");
  }
  const seen = new Set();
  const components = record.components.map((component) => {
    const essenceId = clean(component?.essenceId, 120, "Esencia", true);
    const lotId = clean(component?.lotId, 120, "Lote", true);
    const concentrateSharePercent = Number(component?.concentrateSharePercent);
    if (!Number.isFinite(concentrateSharePercent) || concentrateSharePercent <= 0 || concentrateSharePercent > 100) {
      throw new Error("La participación de cada materia debe ser mayor que 0 y no superar 100 %.");
    }
    if (seen.has(lotId)) throw new Error("No repitas el mismo lote en dos filas de la formulación.");
    seen.add(lotId);
    return { essenceId, lotId, concentrateSharePercent };
  });
  const shareTotal = components.reduce((sum, item) => sum + item.concentrateSharePercent, 0);
  if (Math.abs(shareTotal - 100) > 0.0001) {
    throw new Error("La distribución del concentrado debe sumar exactamente 100 % (actual: " + shareTotal + " %).");
  }
  return {
    schemaVersion: ESSENCE_FORMULA_SCHEMA_VERSION,
    id: clean(record.id, 120, "Identificador", true),
    name: clean(record.name, 120, "Nombre de la hoja", true),
    batchVolumeMl, concentrationPercent,
    vehicleName: clean(record.vehicleName, 100, "Vehículo"),
    components,
    createdAt: new Date(clean(record.createdAt, 40, "Fecha de creación", true)).toISOString(),
    updatedAt: new Date(clean(record.updatedAt, 40, "Fecha de actualización", true)).toISOString()
  };
}

export function createEssenceFormula(input = {}, { id = input.id ?? ("formula-" + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36))), now = new Date().toISOString(), existing = null } = {}) {
  const current = existing ? validateEssenceFormula(existing) : null;
  return validateEssenceFormula({
    schemaVersion: ESSENCE_FORMULA_SCHEMA_VERSION,
    id: current?.id ?? id,
    name: input.name ?? current?.name ?? "",
    batchVolumeMl: input.batchVolumeMl ?? current?.batchVolumeMl,
    concentrationPercent: input.concentrationPercent ?? current?.concentrationPercent,
    vehicleName: input.vehicleName ?? current?.vehicleName ?? "",
    components: input.components ?? current?.components ?? [],
    createdAt: current?.createdAt ?? now,
    updatedAt: now
  });
}

export function calculateEssenceFormula(formula, lots = []) {
  const record = validateEssenceFormula(formula);
  const concentrateMl = record.batchVolumeMl * record.concentrationPercent / 100;
  const vehicleMl = record.batchVolumeMl - concentrateMl;
  const currencyTotals = { NIO: 0, USD: 0 };
  const components = record.components.map((component) => {
    const lot = lots.find((item) => item.id === component.lotId);
    const requiredMl = concentrateMl * component.concentrateSharePercent / 100;
    if (!lot || lot.essenceId !== component.essenceId) {
      return { ...component, requiredMl, availableMl: 0, shortageMl: requiredMl, stockStatus: "missing-lot", unitCost: null, estimatedCost: null, currency: null };
    }
    const shortageMl = Math.max(0, requiredMl - lot.remainingMl);
    const unitCost = lot.quantityMl > 0 ? lot.purchaseCost / lot.quantityMl : 0;
    const estimatedCost = requiredMl * unitCost;
    currencyTotals[lot.currency] += estimatedCost;
    return {
      ...component, requiredMl, availableMl: lot.remainingMl, shortageMl,
      stockStatus: shortageMl > 0 ? "insufficient" : "available",
      unitCost, estimatedCost, currency: lot.currency
    };
  });
  return {
    formulaId: record.id,
    batchVolumeMl: record.batchVolumeMl,
    concentrationPercent: record.concentrationPercent,
    concentrateMl,
    vehicleMl,
    components,
    currencyTotals,
    hasStockShortage: components.some((item) => item.stockStatus !== "available"),
    allLotsResolved: components.every((item) => item.stockStatus !== "missing-lot"),
    stockIsSufficient: components.every((item) => item.stockStatus === "available")
  };
}
