# Checkpoint — JB Perfume Lab · Bloques 09–10

Estado: implementado y certificado por GitHub Actions en la rama independiente.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
PR: #86 (abierto, no fusionado)  
Commit funcional: a8eb5e2db874356e0c7e7413e522f173adce4693

## Bloque 09 — Inventario de producto terminado

- Permite ingresar al inventario únicamente una fabricación en estado ejecutado.
- El operador distribuye el volumen real producido entre presentaciones de distintos tamaños (ml) y unidades envasadas.
- Registra por separado el volumen envasado, merma declarada y saldo restante a granel.
- Una misma fabricación solo puede generar un ingreso de inventario.
- Cada presentación mantiene sus unidades producidas y unidades disponibles.
- Movimientos admitidos: venta, muestra, regalo, daño/pérdida y devolución.
- No permite saldos negativos ni devoluciones superiores a las unidades que previamente salieron.
- Los movimientos conservan tipo, cantidad y fecha; los registros permanecen vinculados al lote de fabricación.
- Almacenamiento local en IndexedDB, con respaldo independiente en localStorage.

## Bloque 10 — Costeo por lote y presentación

- Calcula el costo de materias primas con el consumo real de cada fabricación y el costo unitario por ml capturado al preparar la orden.
- Admite costos directos separados: mano de obra, servicios/energía, transporte y otros.
- Registra costo de empaque por unidad para cada presentación.
- Calcula totales por lote y costo unitario por presentación, incorporando los costos directos y de empaque.
- Mantiene los importes NIO y USD en totales separados, sin conversión cambiaria.
- Permite actualizar la ficha de costos local vinculada a la fabricación y al inventario terminado.
- No genera precios de venta sugeridos ni márgenes automáticos.

## Límites y controles

- La distribución de ml, las mermas y los costos directos son datos introducidos por el operador.
- La merma no se infiere: debe registrarse manualmente.
- Los costos de empaque son valores unitarios declarados; no se infieren de proveedor ni de catálogo.
- No se registra ni descuenta producto terminado por una fabricación pendiente.
- Los movimientos no permiten existencias negativas; una devolución debe corresponder a unidades previamente salidas.
- No se mezclan NIO y USD ni se consulta un tipo de cambio.
- Sin Neon, Supabase, servicios de pago, sincronización remota ni despliegue.
- La revisión visual física en Chrome Android/PWA instalada sigue pendiente de aceptación.

## Pruebas incorporadas

- Ingreso de producción ejecutada y balance entre presentaciones, merma y granel.
- Rechazo de doble ingreso de una misma producción.
- Movimientos de salida/devolución y límites de existencias.
- Costeo con materias primas reales, costos directos y empaque por presentación.
- Totales NIO/USD independientes y rechazo de presentaciones no vinculadas.

## Validación

- GitHub Actions push — run #1266 (ID 47748905719): SUCCESS.
- GitHub Actions pull request — run #1267 (ID 47748910373): SUCCESS.
- Cada corrida: 343/343 pruebas aprobadas, 0 fallidas y 0 omitidas.
- Sintaxis de módulos del navegador: PASS.
- Validador de estructura y PWA: PASS.
- Shell PWA actualizado a shell-v57; módulos de inventario terminado y costeo incluidos para uso offline.

## Próximo paso

Bloques 11–12, manteniendo la rama separada y el PR #86 sin fusionar.
