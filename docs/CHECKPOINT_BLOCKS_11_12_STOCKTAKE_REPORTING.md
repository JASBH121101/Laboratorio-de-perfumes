# Checkpoint — JB Perfume Lab · Bloques 11–12

Estado: implementado en rama de funcionalidad; certificación CI pendiente al momento de este checkpoint.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
PR: #86 (abierto, sin fusionar)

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

## Límites

- El conteo físico y las observaciones son datos introducidos por el operador.
- Un ajuste registra la diferencia informada; no determina por qué ocurrió.
- La valoración refleja costos guardados, no precio de venta, utilidad, impuestos ni valor de mercado.
- No se crea conexión remota, no se usa Neon/Supabase y no se realiza despliegue.
- La aceptación visual en Chrome Android / PWA instalada queda pendiente.

## Validación prevista

- Pruebas de conciliación, entradas/salidas, prevención de conteo obsoleto, agregados de informe y exportación CSV segura.
- Sintaxis de módulo, pruebas unitarias, validador de estructura/PWA y GitHub Actions sobre el commit final.
- Shell PWA shell-v58 incluye el módulo local de control de inventario.
