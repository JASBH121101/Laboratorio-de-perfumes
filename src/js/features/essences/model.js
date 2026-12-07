
// Versioned contracts for essence profiles and separate purchase lots.
// Missing source data remains missing; this model never invents olfactory or safety facts.
export const ESSENCE_SCHEMA_VERSION = 1;
export const ESSENCE_LOT_SCHEMA_VERSION = 1;
export const ESSENCE_AUDIENCES = Object.freeze(["men", "women", "unisex", "unspecified"]);
export const ESSENCE_PROFILE_STATUSES = Object.freeze(["pending", "researched", "supplier-verified"]);
export const ESSENCE_LOT_CURRENCIES = Object.freeze(["NIO", "USD"]);

const cleanText = (value, limit, label, required = false) => {
  const text = String(value ?? "").trim().replace(/\s+/g, " ");
  if (required && !text) throw new Error(label + " es obligatorio.");
  if (text.length > limit) throw new Error(label + " no puede superar " + limit + " caracteres.");
  return text;
};
const normalizeTerms = (value, label) => {
  const list = Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]+/);
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const text = cleanText(item, 64, label);
    const key = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    if (!text || seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length > 24) throw new Error(label + " admite hasta 24 elementos.");
  }
  return result;
};
const makeId = (prefix) => prefix + "-" + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12));
const isoDate = (value, label) => {
  const text = cleanText(value, 40, label, true);
  if (!Number.isFinite(Date.parse(text))) throw new Error(label + " no es una fecha válida.");
  return new Date(text).toISOString();
};

export function validateEssenceProfile(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("El registro de esencia no es válido.");
  if (record.schemaVersion !== ESSENCE_SCHEMA_VERSION) throw new Error("La versión del perfil de esencia no es compatible.");
  const identity = record.identity ?? {};
  const olfactory = record.olfactory ?? {};
  const notes = olfactory.notes ?? {};
  const provenance = record.provenance ?? {};
  if (!ESSENCE_AUDIENCES.includes(identity.audience)) throw new Error("Seleccioná un público válido para la esencia.");
  if (!ESSENCE_PROFILE_STATUSES.includes(olfactory.status)) throw new Error("El estado del perfil olfativo no es válido.");
  if (!["manual", "supplier", "research"].includes(provenance.sourceType)) throw new Error("El origen de la información no es válido.");
  if (!["pending", "researched", "supplier-verified"].includes(provenance.status)) throw new Error("El estado de verificación no es válido.");
  return {
    schemaVersion: ESSENCE_SCHEMA_VERSION,
    id: cleanText(record.id, 120, "Identificador", true),
    identity: {
      name: cleanText(identity.name, 90, "Nombre de la esencia", true),
      supplierName: cleanText(identity.supplierName, 100, "Proveedor"),
      referencePerfume: cleanText(identity.referencePerfume, 120, "Perfume de referencia"),
      audience: identity.audience
    },
    olfactory: {
      status: olfactory.status,
      family: cleanText(olfactory.family, 80, "Familia olfativa"),
      subfamilies: normalizeTerms(olfactory.subfamilies, "Subfamilias"),
      accords: normalizeTerms(olfactory.accords, "Acordes"),
      notes: {
        top: normalizeTerms(notes.top, "Notas de salida"),
        heart: normalizeTerms(notes.heart, "Notas de corazón"),
        base: normalizeTerms(notes.base, "Notas de fondo")
      },
      description: cleanText(olfactory.description, 1200, "Descripción olfativa")
    },
    provenance: {
      status: provenance.status,
      sourceType: provenance.sourceType,
      sourceName: cleanText(provenance.sourceName, 120, "Nombre de la fuente"),
      sourceUrl: cleanText(provenance.sourceUrl, 500, "URL de la fuente"),
      verifiedAt: provenance.verifiedAt ? isoDate(provenance.verifiedAt, "Fecha de verificación") : null
    },
    createdAt: isoDate(record.createdAt, "Fecha de creación"),
    updatedAt: isoDate(record.updatedAt, "Fecha de actualización")
  };
}

export function createEssenceProfile(input = {}, { id = input.id ?? makeId("essence"), now = new Date().toISOString(), existing = null } = {}) {
  const current = existing ? validateEssenceProfile(existing) : null;
  return validateEssenceProfile({
    schemaVersion: ESSENCE_SCHEMA_VERSION,
    id: current?.id ?? cleanText(id, 120, "Identificador", true),
    identity: {
      name: input.name ?? current?.identity.name ?? "",
      supplierName: input.supplierName ?? current?.identity.supplierName ?? "",
      referencePerfume: input.referencePerfume ?? current?.identity.referencePerfume ?? "",
      audience: input.audience ?? current?.identity.audience ?? "unspecified"
    },
    olfactory: {
      status: current?.olfactory.status ?? "pending",
      family: input.family ?? current?.olfactory.family ?? "",
      subfamilies: input.subfamilies ?? current?.olfactory.subfamilies ?? [],
      accords: input.accords ?? current?.olfactory.accords ?? [],
      notes: {
        top: input.topNotes ?? current?.olfactory.notes.top ?? [],
        heart: input.heartNotes ?? current?.olfactory.notes.heart ?? [],
        base: input.baseNotes ?? current?.olfactory.notes.base ?? []
      },
      description: input.description ?? current?.olfactory.description ?? ""
    },
    provenance: current?.provenance ?? { status: "pending", sourceType: "manual", sourceName: "", sourceUrl: "", verifiedAt: null },
    createdAt: current?.createdAt ?? isoDate(now, "Fecha de creación"),
    updatedAt: isoDate(now, "Fecha de actualización")
  });
}

export function validateEssenceLot(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) throw new Error("El lote de esencia no es válido.");
  if (record.schemaVersion !== ESSENCE_LOT_SCHEMA_VERSION) throw new Error("La versión del lote no es compatible.");
  const quantityMl = Number(record.quantityMl);
  const remainingMl = Number(record.remainingMl);
  const purchaseCost = Number(record.purchaseCost);
  if (!Number.isFinite(quantityMl) || quantityMl <= 0) throw new Error("La cantidad comprada debe ser mayor que 0 ml.");
  if (!Number.isFinite(remainingMl) || remainingMl < 0 || remainingMl > quantityMl) throw new Error("La cantidad restante debe estar entre 0 y la cantidad comprada.");
  if (!Number.isFinite(purchaseCost) || purchaseCost < 0) throw new Error("El costo de compra debe ser 0 o mayor.");
  if (!ESSENCE_LOT_CURRENCIES.includes(record.currency)) throw new Error("La moneda del lote debe ser NIO o USD.");
  return {
    schemaVersion: ESSENCE_LOT_SCHEMA_VERSION,
    id: cleanText(record.id, 120, "Identificador del lote", true),
    essenceId: cleanText(record.essenceId, 120, "Esencia vinculada", true),
    lotCode: cleanText(record.lotCode, 60, "Código de lote"),
    purchasedAt: isoDate(record.purchasedAt, "Fecha de compra"),
    quantityMl, remainingMl, purchaseCost, currency: record.currency,
    supplierName: cleanText(record.supplierName, 100, "Proveedor del lote"),
    notes: cleanText(record.notes, 600, "Notas del lote"),
    createdAt: isoDate(record.createdAt, "Fecha de creación"),
    updatedAt: isoDate(record.updatedAt, "Fecha de actualización")
  };
}

export function createEssenceLot(input = {}, { id = input.id ?? makeId("lot"), now = new Date().toISOString(), existing = null } = {}) {
  const current = existing ? validateEssenceLot(existing) : null;
  const quantityMl = input.quantityMl ?? current?.quantityMl;
  return validateEssenceLot({
    schemaVersion: ESSENCE_LOT_SCHEMA_VERSION,
    id: current?.id ?? id,
    essenceId: input.essenceId ?? current?.essenceId,
    lotCode: input.lotCode ?? current?.lotCode ?? "",
    purchasedAt: input.purchasedAt ?? current?.purchasedAt ?? now,
    quantityMl,
    remainingMl: input.remainingMl ?? current?.remainingMl ?? quantityMl,
    purchaseCost: input.purchaseCost ?? current?.purchaseCost ?? 0,
    currency: input.currency ?? current?.currency ?? "NIO",
    supplierName: input.supplierName ?? current?.supplierName ?? "",
    notes: input.notes ?? current?.notes ?? "",
    createdAt: current?.createdAt ?? now,
    updatedAt: now
  });
}
