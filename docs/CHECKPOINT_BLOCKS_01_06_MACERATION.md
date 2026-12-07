# CHECKPOINT — JB PERFUME LAB
## FASE DE MACERACIÓN · BLOQUES 1–6

- Repositorio: JASBH121101/Laboratorio-de-perfumes
- Rama: feature/maceration-advisor-tracking
- Base preservada: main, commit 144025f9600dc81966331bedb6f267eb09b00d35
- Alcance: asesor inicial adaptativo, registro independiente por fabricación, evaluaciones sensoriales, extensión manual, respaldo y auditoría.

### Bloques
1. Motor de recomendación por concentración, familia olfativa, intensidad y complejidad.
2. Calibración con la mediana de lotes aprobados comparables cuando exista historial; confianza explícita según datos disponibles.
3. Registro independiente por fabricación ejecutada, con máximo de un seguimiento por orden.
4. Seguimiento de fecha inicial, tiempo transcurrido, ventana, próxima evaluación, volumen y unidades.
5. Historial sensorial, aprobación humana, extensiones con trazabilidad y respaldo compatible.
6. Auditoría de vínculos, pruebas automatizadas, validación de estructura y soporte PWA offline.

### Salvaguardas
- La ventana es una heurística para programar evaluaciones, no un tiempo químicamente garantizado.
- El transcurso del tiempo nunca aprueba automáticamente un lote.
- La concentración amplía la incertidumbre de la ventana; no impone más días de forma lineal.
- La documentación técnica del proveedor, SDS, IFRA y datos de estabilidad aplicables prevalecen.
- Los respaldos anteriores siguen siendo válidos; la colección de maceración se inicia vacía al importar un respaldo antiguo.

### Certificación
Pendiente de CI GitHub y revisión visual en Chrome Android/PWA. Esta rama no se fusiona a main hasta completar las verificaciones y aprobación visual.
