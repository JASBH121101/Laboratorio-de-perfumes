export const ESSENCE_DOCUMENT_SCHEMA_VERSION = 1;
export const ESSENCE_DOCUMENT_KINDS = Object.freeze([
  "technical-sheet", "sds", "ifra", "certificate", "purchase-proof", "other"
]);
export const ESSENCE_DOCUMENT_STATUSES = Object.freeze(["pending", "reviewed"]);
export const ESSENCE_DOCUMENT_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const ESSENCE_DOCUMENT_MIME_TYPES = Object.freeze([
  "application/pdf", "image/jpeg", "image/png", "image/webp"
]);

const clean = (value, limit, label, required = false) => {
  const text = String(value ?? "").trim().replace(/\s+/g, " ");
  if (required && !text) throw new Error(label + " es obligatorio.");
  if (text.length > limit) throw new Error(label + " no puede superar " + limit + " caracteres.");
  return text;
};

function dateOnly(value, label) {
  if (value == null || value === "") return null;
  const text = clean(value, 20, label, true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(label + " debe usar el formato AAAA-MM-DD.");
  const date = new Date(text + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw new Error(label + " no es una fecha válida.");
  }
  return text;
}

function safeHttpUrl(value) {
  const text = clean(value, 500, "URL de origen");
  if (!text) return "";
  let parsed;
  try { parsed = new URL(text); } catch { throw new Error("La URL de origen no es válida."); }
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("La URL debe usar HTTP o HTTPS.");
  return parsed.href;
}

export function validateDocumentAttachment(file) {
  if (!file || typeof file !== "object" || typeof file.size !== "number") {
    throw new Error("Seleccioná un archivo PDF o una imagen válida.");
  }
  const fileType = String(file.type ?? "").toLowerCase();
  const fileSize = Number(file.size);
  if (!ESSENCE_DOCUMENT_MIME_TYPES.includes(fileType)) {
    throw new Error("El archivo debe ser PDF, JPG, PNG o WEBP.");
  }
  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > ESSENCE_DOCUMENT_MAX_FILE_BYTES) {
    throw new Error("El archivo debe pesar entre 1 byte y 8 MB.");
  }
  const fileName = clean(file.name, 180, "Nombre del archivo", true)
    .replace(/[\\/\u0000-\u001f]/g, "_");
  return { fileName, fileType, fileSize };
}

export function validateEssenceDocument(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("El documento de esencia no es válido.");
  }
  if (record.schemaVersion !== ESSENCE_DOCUMENT_SCHEMA_VERSION) {
    throw new Error("La versión del documento no es compatible.");
  }
  if (!ESSENCE_DOCUMENT_KINDS.includes(record.kind)) throw new Error("Seleccioná un tipo de documento válido.");
  if (!ESSENCE_DOCUMENT_STATUSES.includes(record.status)) throw new Error("El estado de revisión no es válido.");

  const fileName = clean(record.fileName, 180, "Nombre del archivo");
  const fileType = clean(record.fileType, 100, "Tipo de archivo");
  const fileSize = Number(record.fileSize ?? 0);
  if (fileName) {
    if (!ESSENCE_DOCUMENT_MIME_TYPES.includes(fileType)) throw new Error("El formato del adjunto no está permitido.");
    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > ESSENCE_DOCUMENT_MAX_FILE_BYTES) {
      throw new Error("El tamaño del adjunto no es válido.");
    }
  } else if (fileType || fileSize !== 0) {
    throw new Error("Los metadatos del archivo están incompletos.");
  }

  const issueDate = dateOnly(record.issueDate, "Fecha de emisión");
  const expiryDate = dateOnly(record.expiryDate, "Fecha de vencimiento");
  if (issueDate && expiryDate && expiryDate < issueDate) {
    throw new Error("La fecha de vencimiento no puede ser anterior a la fecha de emisión.");
  }
  const sourceUrl = safeHttpUrl(record.sourceUrl);
  if (!fileName && !sourceUrl) throw new Error("Adjuntá un archivo o registrá la URL de origen.");

  return {
    schemaVersion: ESSENCE_DOCUMENT_SCHEMA_VERSION,
    id: clean(record.id, 120, "Identificador del documento", true),
    essenceId: clean(record.essenceId, 120, "Esencia vinculada", true),
    lotId: clean(record.lotId, 120, "Lote vinculado"),
    kind: record.kind,
    title: clean(record.title, 140, "Título del documento", true),
    issuer: clean(record.issuer, 120, "Emisor"),
    referenceCode: clean(record.referenceCode, 80, "Código de referencia"),
    issueDate, expiryDate, sourceUrl,
    fileName, fileType, fileSize,
    status: record.status,
    notes: clean(record.notes, 700, "Notas"),
    createdAt: new Date(clean(record.createdAt, 40, "Fecha de creación", true)).toISOString(),
    updatedAt: new Date(clean(record.updatedAt, 40, "Fecha de actualización", true)).toISOString()
  };
}

export function createEssenceDocument(input = {}, { id = input.id ?? ("doc-" + (globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36))), now = new Date().toISOString() } = {}) {
  const file = input.attachment ? validateDocumentAttachment(input.attachment) : {};
  return validateEssenceDocument({
    schemaVersion: ESSENCE_DOCUMENT_SCHEMA_VERSION,
    id, essenceId: input.essenceId, lotId: input.lotId ?? "",
    kind: input.kind ?? "technical-sheet", title: input.title ?? "",
    issuer: input.issuer ?? "", referenceCode: input.referenceCode ?? "",
    issueDate: input.issueDate ?? "", expiryDate: input.expiryDate ?? "",
    sourceUrl: input.sourceUrl ?? "", fileName: input.fileName ?? file.fileName ?? "",
    fileType: input.fileType ?? file.fileType ?? "", fileSize: input.fileSize ?? file.fileSize ?? 0,
    status: input.status ?? "pending", notes: input.notes ?? "",
    createdAt: input.createdAt ?? now, updatedAt: now
  });
}
