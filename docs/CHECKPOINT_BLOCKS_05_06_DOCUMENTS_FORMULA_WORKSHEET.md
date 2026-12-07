# Checkpoint — JB Perfume Lab · Bloques 05–06

Estado: implementación terminada y certificada por GitHub Actions en la rama independiente.

Repositorio: JASBH121101/Laboratorio-de-perfumes
Rama: feature/new-blocks-01-02-essence-catalog
PR de trabajo: #86 (abierto y sin fusionar)
Commit certificado de implementación: b6d9376027c152967a33335c996f1b6e0854b12a

## Bloque 05 — Archivo técnico y evidencias

- Registros locales por esencia y, opcionalmente, por lote.
- Tipos: ficha técnica, SDS/hoja de seguridad, documento IFRA, certificado, comprobante de compra y otro.
- Datos: título, emisor, referencia, fecha de emisión, vencimiento, enlace de origen, notas y estado de revisión manual.
- Adjuntos PDF/JPG/PNG/WEBP de hasta 8 MB guardados como Blob en IndexedDB.
- Respaldo localStorage permite guardar metadatos y enlaces; los adjuntos requieren IndexedDB.
- Un documento puede eliminarse sin afectar el original del proveedor.
- La revisión local no afirma autenticidad, cumplimiento IFRA ni seguridad.

## Bloque 06 — Hoja de formulación en ml

- Hoja independiente del constructor conceptual de 100 puntos.
- El usuario introduce volumen final, concentración y participación de cada materia prima dentro del concentrado.
- Conversión aritmética a ml de concentrado, vehículo y materias primas por lote.
- Validación de sumatoria de materias primas al 100 %.
- Consulta de saldos por lote, señalización de faltantes y estimación de costo de materias primas.
- Costos separados por NIO/USD; no se usa tipo de cambio externo ni se convierten monedas.
- Se pueden guardar, editar y eliminar hojas de cálculo localmente.
- Guardar o calcular una hoja no descuenta inventario ni fabrica un lote.

## Límites de seguridad y contabilidad

- El cálculo usa solo los datos que introduce el usuario; no recomienda una concentración ni una dosificación.
- No interpreta documentos IFRA/SDS ni determina seguridad, alergenicidad o conformidad regulatoria.
- El costo calculado cubre solo las materias primas seleccionadas; excluye vehículo, envase, mano de obra, merma e impuestos.
- No se convierte el constructor de 100 puntos creativos a porcentajes químicos.
- No se modifica Neon, Supabase ni ningún servicio remoto.

## Pruebas nuevas

- Validación de tipos de documento, URL, fechas y estado de revisión.
- Restricción de MIME y tamaño de adjuntos.
- Cálculos de volúmenes, costos por moneda, sumatorias y faltantes.
- Persistencia local, referencias esencia/lote y protección contra eliminación de registros relacionados.
- Integración de módulos y versión PWA shell-v55.
- GitHub Actions push — run #1252 (ID 47741773034): SUCCESS.
- GitHub Actions pull request — run #1253 (ID 47741777057): SUCCESS.
- Resultado en cada corrida: 333/333 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Sintaxis de módulos del navegador: SUCCESS.
- Validación de estructura y shell PWA: SUCCESS.

## Certificación aprobada

La CI cubre pruebas unitarias, sintaxis de módulos y validador de estructura/PWA. No sustituye la revisión visual física en Chrome Android/PWA instalada, que permanece pendiente para el cierre visual final.

## Siguiente paso

Bloques 07–08 después de validar CI y completar la revisión visual cuando corresponda.