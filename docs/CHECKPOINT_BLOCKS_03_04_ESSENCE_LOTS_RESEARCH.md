# Checkpoint — JB Perfume Lab · Bloques 03–04

Estado: implementado y certificado por GitHub Actions en la rama independiente.

Repositorio: JASBH121101/Laboratorio-de-perfumes
Rama: feature/new-blocks-01-02-essence-catalog
PR de seguimiento: #86 (abierto, sin fusionar)
Base heredada: 8f78d70a41f2ffb009fff9a34f749ff558a4bbf3

## Bloque 03 — Compras y lotes individuales

- Gestión de compras en la sección de esencias.
- Cada compra se guarda como lote independiente vinculado a una esencia existente.
- Campos: código/referencia, fecha, proveedor, cantidad comprada, saldo en ml, costo de compra, moneda NIO/USD y notas.
- Se conservan decimales; el saldo no puede exceder la cantidad comprada ni ser negativo.
- Costo por ml calculado como costo total dividido entre cantidad; no se duplica como dato manual.
- IndexedDB sube a versión 2 y agrega el almacén lots sin borrar essences.
- El respaldo localStorage utiliza una clave independiente para los lotes.
- No se permite borrar una esencia con lotes asociados.

## Bloque 04 — Investigación gratuita y actualización manual

- Búsqueda voluntaria de fuentes públicas mediante API gratuita de Wikipedia, sin clave ni servicio facturable.
- Hasta cinco resultados con título, extracto limpiado y enlace a la página de origen.
- La consulta requiere conexión; el catálogo y los lotes permanecen locales.
- El usuario selecciona una fuente y guarda su nombre, URL y estado de revisión manualmente.
- Los resultados no modifican automáticamente notas, familias, acordes o datos de formulación.
- Se advierte expresamente que una referencia pública no representa una ficha IFRA ni certifica proveedor, identidad, seguridad o dosificación.

## Límites

- No se integra todavía el descuento de consumo desde el formulador.
- No hay conexión con Neon, Supabase ni sincronización remota.
- La búsqueda Wikipedia es una ayuda de descubrimiento, no una fuente técnica garantizada.
- No se afirma aceptación visual física en Android.

## Pruebas añadidas

- CRUD de lotes, integridad de relación, saldos decimales, monedas y protección contra borrado del perfil padre.
- Búsqueda gratuita: límites, saneamiento de extractos y fallos de red/respuesta.
- Guardado explícito de procedencia sin completar datos olfativos faltantes.
- Integración y validación del shell PWA actualizado a shell-v54.

## Certificación aprobada

- GitHub Actions: Foundation quality — run #1241 (ID 47739955671), SUCCESS.
- Commit certificado de implementación: 3c3fb8afa248f624d43d4f83697088725f55fcbe.
- Resultado: 327/327 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Sintaxis de módulos: aprobada.
- Validación de estructura y shell PWA: aprobada.
- La rama permanece separada de main; sin despliegue ni integración final.

## Siguiente paso

Bloques 05–06, después de comprobar la CI de este checkpoint.
