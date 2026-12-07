export const MACERATION_SCHEMA_VERSION = 1;
const DAY_MS = 86400000;
const INTENSITIES = ["soft", "medium", "intense", "unknown"];
const COMPLEXITIES = ["simple", "moderate", "complex"];
const STATUSES = ["resting", "evaluating", "needs-more-time", "approved"];
const DECISIONS = ["continue", "needs-more-time", "approved"];
const clean = (value, limit, label, required = false) => {
  const text = String(value ?? "").trim().replace(/\s+/g, " ");
  if (required && !text) throw new Error(label + " es obligatorio.");
  if (text.length > limit) throw new Error(label + " no puede superar " + limit + " caracteres.");
  return text;
};
const dateTime = (value, label) => {
  const text = clean(value, 40, label, true);
  const time = Date.parse(text);
  if (!Number.isFinite(time)) throw new Error(label + " no es una fecha válida.");
  return new Date(time).toISOString();
};
const boundedInteger = (value, label, min, max) => {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(label + " debe ser un entero entre " + min + " y " + max + ".");
  }
  return number;
};
const makeId = (prefix) => prefix + "-" + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10));
const addDays = (date, days) => new Date(Date.parse(date) + days * DAY_MS).toISOString();
const elapsedDays = (start, end) => Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / DAY_MS));
const familyClass = (families) => {
  const values = families.map(value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es"));
  const hasFresh = values.some(value => /citr|fresh|fresco|aquatic|acuatic|aromatic|aromatico|verde/.test(value));
  const hasDeep = values.some(value => /wood|mader|amber|ambar|resin|resin|gourmand|dulce|oriental|cuero|leather|especiad/.test(value));
  const hasFloral = values.some(value => /floral|flor|frut|fruit/.test(value));
  if (hasFresh && hasDeep) return "mixed";
  if (hasDeep) return "deep";
  if (hasFresh) return "fresh";
  if (hasFloral) return "floral";
  return "mixed";
};
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

export function recommendMacerationWindow({
  concentrationPercent,
  families = [],
  intensity = "unknown",
  complexity = "moderate",
  history = []
} = {}) {
  const concentration = Number(concentrationPercent);
  if (!Number.isFinite(concentration) || concentration <= 0 || concentration > 100) {
    throw new Error("La concentración debe ser mayor que 0 y no superar 100 %.");
  }
  if (!INTENSITIES.includes(intensity)) throw new Error("La intensidad seleccionada no es válida.");
  if (!COMPLEXITIES.includes(complexity)) throw new Error("La complejidad seleccionada no es válida.");
  const normalizedFamilies = [...new Set(families.map(value => clean(value, 80, "Familia olfativa")).filter(Boolean))].slice(0, 12);
  const kind = familyClass(normalizedFamilies);
  const base = {
    fresh: [7, 13],
    floral: [10, 18],
    deep: [14, 24],
    mixed: [10, 20]
  }[kind];
  const intensityShift = intensity === "soft" ? -1 : intensity === "intense" ? 2 : 0;
  const complexityShift = complexity === "simple" ? 0 : complexity === "moderate" ? 1 : 3;
  let minDays = Math.max(7, base[0] + intensityShift + complexityShift);
  let maxDays = Math.min(42, base[1] + intensityShift + complexityShift);
  const concentrationBand = concentration <= 12 ? "light" : concentration <= 25 ? "standard" : concentration <= 35 ? "concentrated" : "very-concentrated";
  const widthAdjustment = concentration <= 12 ? 4 : concentration <= 25 ? 6 : concentration <= 35 ? 8 : 9;
  maxDays = Math.min(42, Math.max(maxDays, minDays + widthAdjustment));
  const approvedHistory = history
    .filter(item => item?.status === "approved" && Array.isArray(item.evaluations))
    .map(item => item.evaluations.slice().reverse().find(entry => entry.decision === "approved")?.elapsedDays)
    .filter(value => Number.isInteger(value) && value >= 0 && value <= 365);
  const reasons = [
    "La familia olfativa orienta la ventana inicial; se usa una clasificación amplia y editable.",
    "La intensidad y la complejidad ajustan la ventana de evaluación.",
    "La concentración amplía o acota la incertidumbre del rango; no se convierte automáticamente en más días de reposo."
  ];
  let source = "heuristic";
  if (approvedHistory.length) {
    const historicalMedian = Math.round(median(approvedHistory));
    minDays = Math.max(7, historicalMedian - 2);
    maxDays = Math.min(42, Math.max(minDays + 2, historicalMedian + Math.ceil(widthAdjustment / 2)));
    source = "historical";
    reasons.unshift("Se priorizó la mediana de " + approvedHistory.length + " lote(s) aprobado(s) anteriormente: " + historicalMedian + " días.");
  } else {
    reasons.unshift("No hay historial aprobado comparable; esta es una ventana inicial heurística para programar evaluaciones, no una garantía de madurez.");
  }
  if (!normalizedFamilies.length) reasons.push("No hay familias olfativas documentadas; completá el perfil para mejorar futuras recomendaciones.");
  if (intensity === "unknown") reasons.push("La intensidad no fue especificada; la recomendación tiene menor confianza.");
  return {
    minimumDays: minDays,
    maximumDays: maxDays,
    firstCheckDays: minDays,
    concentrationBand,
    familyClass: kind,
    source,
    confidence: approvedHistory.length >= 3 ? "high" : approvedHistory.length ? "medium" : "low",
    historySampleSize: approvedHistory.length,
    reasons
  };
}

export function validateMacerationBatch(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("El registro de maceración no es válido.");
  if (record.schemaVersion !== MACERATION_SCHEMA_VERSION) throw new Error("La versión del registro de maceración no es compatible.");
  if (!STATUSES.includes(record.status)) throw new Error("El estado de maceración no es válido.");
  if (!INTENSITIES.includes(record.intensity) || !COMPLEXITIES.includes(record.complexity)) throw new Error("El perfil de intensidad o complejidad no es válido.");
  const concentrationPercent = Number(record.concentrationPercent);
  const batchVolumeMl = Number(record.batchVolumeMl);
  const actualOutputMl = Number(record.actualOutputMl);
  const unitsProduced = boundedInteger(record.unitsProduced ?? 0, "Las unidades producidas", 0, 1000000);
  if (!Number.isFinite(concentrationPercent) || concentrationPercent <= 0 || concentrationPercent > 100) throw new Error("La concentración del lote no es válida.");
  if (!Number.isFinite(batchVolumeMl) || batchVolumeMl <= 0 || !Number.isFinite(actualOutputMl) || actualOutputMl <= 0) throw new Error("El volumen del lote no es válido.");
  const recommendation = record.recommendation ?? {};
  const minimumDays = boundedInteger(recommendation.minimumDays, "El mínimo recomendado", 1, 90);
  const maximumDays = boundedInteger(recommendation.maximumDays, "El máximo recomendado", minimumDays, 120);
  const firstCheckDays = boundedInteger(recommendation.firstCheckDays, "La primera evaluación", 1, 90);
  if (!["low", "medium", "high"].includes(recommendation.confidence)) throw new Error("El nivel de confianza de la recomendación no es válido.");
  if (!["heuristic", "historical"].includes(recommendation.source)) throw new Error("La fuente de recomendación no es válida.");
  if (!Array.isArray(recommendation.reasons) || recommendation.reasons.length > 12) throw new Error("Las razones de recomendación no son válidas.");
  const reasons = recommendation.reasons.map(value => clean(value, 240, "Motivo de recomendación", true));
  const families = Array.isArray(record.families) ? [...new Set(record.families.map(value => clean(value, 80, "Familia olfativa")).filter(Boolean))].slice(0, 12) : [];
  if (!Array.isArray(record.evaluations) || record.evaluations.length > 200) throw new Error("El historial de evaluaciones no es válido.");
  const evaluations = record.evaluations.map(item => {
    if (!DECISIONS.includes(item?.decision)) throw new Error("La decisión de evaluación no es válida.");
    return {
      id: clean(item.id, 120, "Identificador de evaluación", true),
      evaluatedAt: dateTime(item.evaluatedAt, "Fecha de evaluación"),
      elapsedDays: boundedInteger(item.elapsedDays, "Días transcurridos", 0, 3650),
      decision: item.decision,
      nextReviewDays: boundedInteger(item.nextReviewDays ?? (item.decision === "approved" ? 0 : 7), "Días hasta la próxima revisión", 0, 60),
      sensoryChanges: clean(item.sensoryChanges, 600, "Cambios sensoriales"),
      notes: clean(item.notes, 1200, "Notas de evaluación", true)
    };
  });
  if (!Array.isArray(record.extensions) || record.extensions.length > 100) throw new Error("El historial de extensiones no es válido.");
  const extensions = record.extensions.map(item => ({
    id: clean(item.id, 120, "Identificador de extensión", true),
    at: dateTime(item.at, "Fecha de extensión"),
    addedDays: boundedInteger(item.addedDays, "Días añadidos", 1, 60),
    previousMaximumDays: boundedInteger(item.previousMaximumDays, "Máximo anterior", 1, 120),
    newMaximumDays: boundedInteger(item.newMaximumDays, "Nuevo máximo", 1, 180),
    reason: clean(item.reason, 600, "Motivo de extensión", true)
  }));
  const approvedAt = record.approvedAt ? dateTime(record.approvedAt, "Fecha de aprobación") : null;
  if ((record.status === "approved") !== Boolean(approvedAt)) throw new Error("El estado aprobado debe conservar su fecha de aprobación.");
  return {
    schemaVersion: MACERATION_SCHEMA_VERSION,
    id: clean(record.id, 120, "Identificador", true),
    productionId: clean(record.productionId, 120, "Fabricación asociada", true),
    batchCode: clean(record.batchCode, 80, "Código de lote", true),
    productName: clean(record.productName, 120, "Producto", true),
    formulaId: clean(record.formulaId, 120, "Fórmula", true),
    formulaName: clean(record.formulaName, 120, "Nombre de fórmula", true),
    concentrationPercent,
    batchVolumeMl,
    actualOutputMl,
    unitsProduced,
    startDate: dateTime(record.startDate, "Fecha de inicio"),
    nextEvaluationAt: dateTime(record.nextEvaluationAt, "Próxima evaluación"),
    families,
    intensity: record.intensity,
    complexity: record.complexity,
    recommendation: { minimumDays, maximumDays, firstCheckDays, concentrationBand: clean(recommendation.concentrationBand, 30, "Banda de concentración", true), familyClass: clean(recommendation.familyClass, 30, "Clasificación olfativa", true), source: recommendation.source, confidence: recommendation.confidence, historySampleSize: boundedInteger(recommendation.historySampleSize ?? 0, "Muestras históricas", 0, 20000), reasons },
    evaluations,
    extensions,
    status: record.status,
    approvedAt,
    createdAt: dateTime(record.createdAt, "Fecha de creación"),
    updatedAt: dateTime(record.updatedAt, "Fecha de actualización")
  };
}

export function createMacerationBatch(production, {
  families = [],
  intensity = "unknown",
  complexity = "moderate",
  unitsProduced = 0
} = {}, history = [], { id = makeId("maceration"), now = production?.executedAt ?? new Date().toISOString() } = {}) {
  if (!production || production.status !== "executed") throw new Error("El seguimiento solo puede comenzar desde una fabricación ejecutada.");
  const startDate = dateTime(production.executedAt, "Fecha de fabricación");
  const recommendation = recommendMacerationWindow({
    concentrationPercent: production.concentrationPercent,
    families, intensity, complexity, history
  });
  return validateMacerationBatch({
    schemaVersion: MACERATION_SCHEMA_VERSION,
    id,
    productionId: production.id,
    batchCode: production.batchCode,
    productName: production.productName,
    formulaId: production.formulaId,
    formulaName: production.formulaName,
    concentrationPercent: production.concentrationPercent,
    batchVolumeMl: production.batchVolumeMl,
    actualOutputMl: production.actualOutputMl,
    unitsProduced,
    startDate,
    nextEvaluationAt: addDays(startDate, recommendation.firstCheckDays),
    families, intensity, complexity,
    recommendation,
    evaluations: [],
    extensions: [],
    status: "resting",
    approvedAt: null,
    createdAt: now,
    updatedAt: now
  });
}

export function evaluateMacerationBatch(record, {
  decision,
  notes,
  sensoryChanges = "",
  nextReviewDays = 7,
  evaluatedAt = new Date().toISOString()
} = {}) {
  const current = validateMacerationBatch(record);
  if (current.status === "approved") throw new Error("Un lote aprobado no puede recibir nuevas evaluaciones.");
  if (!DECISIONS.includes(decision)) throw new Error("Seleccioná una decisión de evaluación válida.");
  const at = dateTime(evaluatedAt, "Fecha de evaluación");
  const reviewDays = decision === "approved" ? 0 : boundedInteger(nextReviewDays, "Días hasta la próxima revisión", 1, 60);
  const entry = {
    id: makeId("evaluation"),
    evaluatedAt: at,
    elapsedDays: elapsedDays(current.startDate, at),
    decision,
    nextReviewDays: reviewDays,
    sensoryChanges: clean(sensoryChanges, 600, "Cambios sensoriales"),
    notes: clean(notes, 1200, "Notas de evaluación", true)
  };
  return validateMacerationBatch({
    ...current,
    evaluations: [...current.evaluations, entry],
    nextEvaluationAt: decision === "approved" ? at : addDays(at, reviewDays),
    status: decision === "approved" ? "approved" : decision === "needs-more-time" ? "needs-more-time" : "evaluating",
    approvedAt: decision === "approved" ? at : null,
    updatedAt: at
  });
}

export function extendMacerationBatch(record, {
  addedDays,
  reason,
  at = new Date().toISOString()
} = {}) {
  const current = validateMacerationBatch(record);
  if (current.status === "approved") throw new Error("No se puede ampliar el tiempo de un lote ya aprobado.");
  const days = boundedInteger(addedDays, "Días añadidos", 1, 60);
  const timestamp = dateTime(at, "Fecha de extensión");
  const previousMaximumDays = current.recommendation.maximumDays;
  const recommendation = {
    ...current.recommendation,
    minimumDays: current.recommendation.minimumDays + days,
    maximumDays: current.recommendation.maximumDays + days,
    firstCheckDays: current.recommendation.firstCheckDays + days,
    reasons: [...current.recommendation.reasons, "Extensión manual de " + days + " días: " + clean(reason, 600, "Motivo de extensión", true)].slice(-12)
  };
  return validateMacerationBatch({
    ...current,
    recommendation,
    nextEvaluationAt: addDays(timestamp, days),
    extensions: [...current.extensions, {
      id: makeId("extension"), at: timestamp, addedDays: days,
      previousMaximumDays, newMaximumDays: previousMaximumDays + days,
      reason: clean(reason, 600, "Motivo de extensión", true)
    }],
    status: "needs-more-time",
    updatedAt: timestamp
  });
}
