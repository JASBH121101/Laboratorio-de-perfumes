# Checkpoint — JB Perfume Lab · Bloques 07–08

Estado: implementado y certificado por GitHub Actions en la rama independiente.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
PR: #86 (abierto, no fusionado)  
Commit funcional certificado: 6364dbb14d7d0a23a9c36f5e0d2fcebdccf0d8d3

## Bloque 07 — Preparación de órdenes de fabricación

- Crea una orden a partir de una hoja de formulación guardada.
- Guarda nombre de producto/prueba, código de lote único, volumen planificado, concentración introducida y una instantánea de los lotes/cantidades calculadas.
- Valida que los lotes existan, correspondan a las esencias y tengan saldo suficiente en el momento de guardar.
- Guardar una orden no descuenta inventario.
- Permite identificar las órdenes pendientes y consultar sus parámetros previstos.

## Bloque 08 — Ejecución y trazabilidad de fabricación

- Registra el volumen final realmente obtenido y el consumo real en ml por cada lote.
- Descuenta los consumos reales de los saldos de lotes, no los consumos previstos.
- Registra la relación orden → esencias → lotes, cantidades previstas y consumidas, código y fecha de ejecución.
- La orden pasa a estado ejecutado; se bloquea la segunda ejecución para impedir doble descuento.
- IndexedDB actualiza existencias e historial dentro de una sola transacción.
- El fallback localStorage conserva los valores previos y revierte las escrituras si falla el guardado.
- No se borra un lote ni esencia con historial de fabricación asociado.

## Límites y controles

- Se conserva la concentración que el usuario introdujo; no se recomienda ni valida una dosificación segura.
- No se interpreta documentación IFRA/SDS ni se certifica seguridad, calidad, identidad o conformidad regulatoria.
- El volumen real producido y los consumos los registra el operador; el sistema no infiere mermas ni consumos.
- No se agrega inventario de producto terminado ni se modifica el constructor conceptual de 100 puntos.
- Sin servicios externos, Neon, Supabase, sincronización remota ni despliegue.

## Pruebas incorporadas

- Preparación de orden, instantánea de fórmula y ausencia de descuento anticipado.
- Rechazo de saldo insuficiente y códigos duplicados.
- Descuento de consumo real y rechazo de doble ejecución.
- Rechazo de consumos faltantes, duplicados, negativos o superiores al saldo.
- Protección de integridad ante fallo de consumo: ningún lote queda parcialmente descontado.

## Validación

- GitHub Actions push — run #1260 (ID 47747308369): SUCCESS.
- GitHub Actions pull request — run #1261 (ID 47747316188): SUCCESS.
- Cada corrida: 338/338 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Sintaxis de módulos del navegador: PASS.
- Validador de estructura y PWA: PASS.
- La revisión visual física en Chrome Android/PWA instalada permanece pendiente de aceptación.

## Próximo paso

Bloques 09–10, manteniendo la rama separada y el PR #86 sin fusionar.
