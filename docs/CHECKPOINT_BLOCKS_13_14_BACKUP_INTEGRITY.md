# Checkpoint — JB Perfume Lab · Bloques 13–14

Estado: implementación funcional en rama de trabajo; certificación automatizada final pendiente de la ejecución posterior a este checkpoint.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
PR: #86 (abierto, sin fusionar)  
Alcance: cierre de la nueva secuencia operativa de 14 bloques.

## Bloque 13 — Respaldo completo y recuperación local

- Exporta las ocho colecciones del módulo: esencias, lotes, documentos, formulaciones, órdenes/fabricaciones, producto terminado, fichas de costos y conteos físicos.
- Incluye los adjuntos binarios de documentos PDF/JPG/PNG/WEBP en Base64 dentro del JSON versionado.
- El backup identifica la aplicación, la versión del esquema y la fecha de exportación.
- Valida el formato JSON, la versión, las colecciones obligatorias, el tamaño del archivo, el tamaño acumulado de adjuntos y la coincidencia entre metadatos/bytes.
- La restauración valida registros e integridad de referencias antes de escribir.
- En IndexedDB, reemplaza las ocho colecciones dentro de una única transacción de escritura.
- En fallback localStorage, restaura las claves anteriores si una escritura falla.
- En modo localStorage rechaza restauraciones que contengan adjuntos binarios, para evitar perder documentos.
- La interfaz informa claramente que restaurar reemplaza todos los registros actuales del módulo y solicita confirmación explícita.
- El respaldo se crea en el dispositivo; no se envían datos a servicios remotos.

## Bloque 14 — Auditoría transversal e integración final

- Audita las ocho colecciones a partir de los datos locales cargados.
- Verifica identificadores repetidos, perfiles/lotes, documentos, hojas, órdenes, producción, inventario terminado, costeo y conteos físicos.
- Diferencia incidencias de integridad de observaciones operativas, como fabricaciones sin ingreso a producto terminado o lotes sin ficha de costos.
- Muestra contadores por colección, estado general y lista de incidencias/advertencias.
- No corrige silenciosamente datos ni inventa valores; la auditoría es de solo lectura.
- Explica sus límites: no certifica seguridad química, autenticidad documental ni rendimiento olfativo.

## Archivos principales

- `src/js/features/essences/backup.js`
- `src/js/features/essences/audit.js`
- `src/js/features/essences/repository.js`
- `src/js/features/essences/advanced.js`
- `src/css/essences.css`
- `tests/essence-backup.test.mjs`
- `tests/essence-audit.test.mjs`

## PWA y validación

- Service worker avanzado a `shell-v59`.
- Los módulos de respaldo y auditoría están incluidos en el shell offline.
- Workflow de GitHub Actions incorpora `node --check` para ambos módulos.
- El validador estructural exige la integración de exportación/restauración, auditoría, pruebas y checkpoint.
- Pruebas específicas: serialización/restauración de adjuntos, rechazo de esquemas incompletos, restauración completa, referencias rotas, rollback localStorage y auditoría transversal.

## Límites y aceptación pendiente

- La restauración reemplaza los datos del módulo de esencias; no es una fusión automática entre dos archivos.
- El backup debe guardarse en un lugar seguro porque puede contener documentos de proveedores.
- No se integra sincronización remota ni se modifica Neon/Supabase.
- No se fusiona PR #86 ni se despliega a producción.
- La revisión visual física en Chrome Android / PWA instalada sigue pendiente de aceptación del usuario.
- El cierre global solo se considera completo después de CI verde sobre el commit final y aceptación visual.

