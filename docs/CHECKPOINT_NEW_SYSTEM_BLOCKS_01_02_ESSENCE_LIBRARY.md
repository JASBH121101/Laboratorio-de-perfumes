# CHECKPOINT — NUEVA NUMERACIÓN DEL SISTEMA · BLOQUES 1–2

**Proyecto:** JB Perfume Lab  
**Etapa:** Sistema de esencias, formulación, lotes, rendimiento y costos  
**Numeración nueva:** Bloques 1–14  
**Rama:** `feature/new-system-blocks-01-02-essence-library`  
**Base:** `main` · `7b97b4884ae4c699f28bcba4dffdfbb242264938`

## Bloque 1 — Modelo y persistencia local de esencias
- Perfil general independiente por esencia con ID estable y versión de esquema.
- Datos: nombre, nombre comercial, proveedor, perfume de referencia, público, familia, notas de salida/corazón/fondo, descripción y estado de investigación.
- Validación de campos, límites y enums; normalización de notas sin duplicados.
- Nuevo almacén local `essence-profiles` en IndexedDB.
- Migración DB v3 → v4 que agrega el almacén y conserva los anteriores.
- Fallback de almacenamiento independiente en `localStorage`.
- Sin Neon, Supabase, APIs externas o servicios pagos.

## Bloque 2 — Registro y gestión del perfil
- Formulario integrado en Laboratorio con navegación interna a la sección.
- Crear, listar, editar y eliminar fichas (eliminación con confirmación).
- La edición conserva ID y fecha de creación.
- Render escapa los valores ingresados para evitar insertar HTML arbitrario.
- Módulos incluidos en la caché PWA, con actualización de shell a v53.

## Límites
- Compras, lotes, cantidades, costo de compra, costo/ml y consumo quedan para bloques siguientes.
- No se inventan composición química, límites IFRA ni rendimiento.
- «Investigada» es una etiqueta de seguimiento, no certificación ni verificación de proveedor.
- Persistencia local por dispositivo; no hay sincronización entre teléfonos.
- No modifica fórmulas ni experimentos anteriores.

## Validación automatizada
- **GitHub Actions run #1232** — run ID `47737132110`: SUCCESS.
- **314/314 pruebas unitarias aprobadas**, 0 fallidas.
- Comprobación de sintaxis de módulos de navegador: SUCCESS.
- Validador de estructura, integración de la aplicación y PWA: SUCCESS.
- PR #85 abierto; los cambios aún no están fusionados a `main`.

## Aceptación pendiente
- [ ] Revisión visual de la nueva sección en Chrome Android.
- [ ] Registrar una esencia de prueba y comprobar que permanece al recargar.
- [ ] Editar y eliminar una ficha de prueba.
- [ ] Verificar la actualización de la shell PWA y su apertura offline después de cargar el sitio online.
- [ ] Confirmar que las fichas, creaciones y experimentos anteriores siguen accesibles.

**Estado:** Bloques 1–2 automatizadamente validados en la rama del PR #85; aceptación física Android y aprobación del usuario pendientes.
