# Checkpoint — JB Perfume Lab · Bloques 11–12

Estado: implementado y certificado por GitHub Actions en la rama de funcionalidad. La integración en main y el despliegue quedan reservados para el cierre conjunto del proyecto.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
PR: #86 (abierto, sin fusionar)  
Commit de implementación y reparación certificado: 866c595f9670f8cbee0d2683188676c0f027c2a1

## Bloque 11 — Conteo físico y conciliación

- Recuento físico por cada presentación de un lote de producto terminado.
- Comparación entre unidades esperadas en el sistema y unidades contadas.
- Diferencias positivas y negativas se guardan como movimientos independientes: ajuste de entrada o ajuste de salida.
- Los movimientos anteriores no se borran ni se reescriben.
- Cada conteo conserva lote, fecha, unidades esperadas, unidades físicas, variación, observaciones y referencias de los movimientos de ajuste.
- Rechaza identificadores/presentaciones duplicados, cantidades fraccionarias, unidades negativas y movimientos de ajuste sin justificación.
- Detecta inventario desactualizado: el conteo solo se aplica si el lote conserva la versión que se contó.
- El guardado de conteo y saldo ajustado ocurre en una sola transacción IndexedDB; el respaldo localStorage restaura ambas claves si falla una escritura.

## Bloque 12 — Tablero, valoración y exportación

- Resumen local de lotes, presentaciones, unidades producidas/disponibles, ventas, muestras, regalos, pérdidas, devoluciones, ajustes, granel y merma declarada.
- Valoración del inventario disponible con el costo unitario por presentación de la ficha del Bloque 10.
- NIO y USD se presentan por separado, sin conversión.
- Los lotes sin ficha de costos siguen apareciendo en existencias, pero no se les atribuye un valor estimado.
- Exportación CSV tabular y JSON con resumen, movimientos y detalle por presentación.
- Protección frente a celdas CSV que comiencen con caracteres interpretables como fórmulas.

## Reparación de CI

Se corrigieron únicamente expectativas obsoletas de pruebas existentes:
- Referencias de versión PWA actualizadas de shell-v57 a shell-v58, que es la versión declarada por el service worker de esta rama.
- Expectativas de IndexedDB actualizadas de DB_VERSION=6 a DB_VERSION=7, que es la versión definida por el repositorio y contiene el almacén stocktakes.

No se redujeron ni omitieron pruebas, ni se alteró la lógica funcional de los bloques para ocultar fallos.

## Validación final

- GitHub Actions Push — run #1292 (ID 47750459587): SUCCESS.
- GitHub Actions Pull Request — run #1293 (ID 47750463574): SUCCESS.
- En ambas ejecuciones: 348/348 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Sintaxis de módulos del navegador: PASS.
- Validador de estructura y PWA: PASS.
- Service worker: shell-v58.
- IndexedDB del catálogo de esencias: DB_VERSION=7.
- Certificación ejecutada sobre el commit 866c595f9670f8cbee0d2683188676c0f027c2a1.

## Límites y aceptación pendiente

- El conteo físico y las observaciones son datos introducidos por el operador.
- Un ajuste registra la diferencia informada; no determina por qué ocurrió.
- La valoración refleja costos guardados, no precio de venta, utilidad, impuestos ni valor de mercado.
- No se crea conexión remota, no se usa Neon/Supabase y no se realiza despliegue.
- La aceptación visual en Chrome Android / PWA instalada queda pendiente.
- No fusionar PR #86 ni desplegar hasta que se complete el conjunto de bloques previsto y su aceptación final.
