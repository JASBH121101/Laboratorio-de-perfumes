# Checkpoint — Nueva etapa JB Perfume Lab · Bloques 01–02

Estado: implementación en rama de funcionalidad; CI aprobado; validación visual Android pendiente.

Repositorio: JASBH121101/Laboratorio-de-perfumes  
Rama: feature/new-blocks-01-02-essence-catalog  
Base de trabajo: 7b97b4884ae4c699f28bcba4dffdfbb242264938
Último commit funcional: 1bbb8f3ba19d474597a58342270526205bf257a1

## Bloque 01 — Modelo de datos y contratos
- Perfil canónico de esencia con identidad, proveedor, perfume de referencia, público objetivo y perfil olfativo.
- Descriptores separados: familia, subfamilias, acordes y notas de salida, corazón y fondo.
- Procedencia separada del contenido olfativo. Los registros nuevos comienzan pendientes, sin atribuir verificación inexistente.
- Contrato inicial de lote individual: esencia vinculada, código, fecha de compra, cantidad comprada/restante en ml, costo y moneda NIO/USD.
- Los decimales se conservan sin redondeo. El remanente no puede superar la cantidad comprada.
- Los datos ausentes permanecen vacíos; no se infieren notas, familias, concentraciones ni límites técnicos.

## Bloque 02 — Catálogo personal de esencias
- Nueva vista #essences en navegación lateral, móvil y accesos del inicio.
- Alta, consulta, edición, eliminación y búsqueda de perfiles.
- Búsqueda por nombre, proveedor, perfume de referencia, familia y acordes.
- Público: hombre, mujer, unisex o sin definir.
- Perfil opcional: familia, subfamilias, acordes, notas de salida/corazón/fondo y observaciones.
- Persistencia local aislada en IndexedDB jb-perfume-lab-essence-catalog, con fallback localStorage independiente.
- Sin Neon, Supabase, API externa, cuenta, servicio de pago ni sincronización remota.

## Límites
- El registro no certifica composición ni rendimiento de una esencia.
- Investigación, documentos de proveedor/IFRA y evidencia verificable quedan para bloques posteriores.
- La gestión de compras/lotes en interfaz, saldos, formulación en ml, concentración, fabricación y costos aún no se habilita.
- Los 100 puntos creativos y el archivo de composiciones actual no se modifican.
- Los lotes están definidos como contrato de datos; su gestión operativa corresponde a un bloque posterior.

## Validación
- Pruebas unitarias nuevas: modelo/perfiles/lotes, repositorio local y renderizado seguro.
- GitHub Actions #47737131684: SUCCESS; 322/322 pruebas aprobadas, 0 fallidas.
- Sintaxis de los cuatro módulos del navegador: PASS.
- Validador de estructura y PWA: PASS.
- node --check agregado al workflow para los cuatro módulos nuevos.
- npm run validate ampliado para archivos, ruta, vista y precarga offline.
- Revisión visual Chrome Android y PWA instalada pendiente de aceptación física.

## Próximo checkpoint
Tras aprobar 01–02, el Bloque 03 implementará el registro de compras y lotes individuales asociados a una esencia, manteniendo separado el perfil general de cada lote adquirido.
