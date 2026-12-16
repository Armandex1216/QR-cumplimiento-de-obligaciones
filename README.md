# Cumplimiento DS 024 (QR)

Sistema para asegurar y **verificar** en campo el cumplimiento del **DS 024-2016-EM** (Reglamento de Seguridad y Salud Ocupacional en Minería):

- **Art. 38**: obligaciones de los Supervisores (S1–S7).
- **Art. 44**: obligaciones de los Trabajadores (T1–T7).

Cada área tiene un código QR. La persona lo escanea con la app, elige su rol, se identifica con DNI + PIN y llena un checklist corto (✅ / ❌ / ➖) con evidencias. **Todo funciona sin internet** y se sincroniza solo cuando vuelve la señal. El servidor cruza lo declarado por supervisores y colaboradores y genera hallazgos y alertas.

> **Estado: Fase 1 en desarrollo.** La app muestra la franja "Módulo en desarrollo – los datos pueden ser de prueba" mientras `VITE_MODULO_EN_DESARROLLO=true`.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `apps/campo` | PWA de campo (React + Vite + TypeScript + Tailwind + vite-plugin-pwa/Workbox + Dexie + html5-qrcode) |
| `packages/core` | Lógica compartida: lectura de QR, capas y frecuencias del checklist, importador/exportador CSV, validaciones, hashes de PIN y fotos. Con pruebas (Vitest). |
| `supabase/migrations` | Esquema completo, RLS, buckets y catálogos como migraciones versionadas |
| `supabase/functions` | Edge Functions: `ds024-campo-registro` (autoregistro con DNI y PIN), `ds024-campo-login`, `ds024-paquete-offline`, `ds024-sync-registro` |
| `supabase/seed/demo.sql` | **Datos de prueba** (padrón y matriz mínimos). No es una migración: no aplicar en producción. |
| `scripts` | `csv-a-seed.ts` (CSV de la matriz → migración), `hash-pin.mjs` (hash de PIN para el padrón) |

Todas las tablas usan el prefijo `ds024_` y los buckets `ds024-evidencias` y `ds024-firmas`, para convivir con otras aplicaciones del mismo proyecto de Supabase.

## Cómo funciona sin internet

1. **Preparar el celular** (una vez, con señal): la persona ingresa con DNI + PIN. Se crea una sesión y se descarga el *paquete offline*: matriz vigente, áreas y sub-zonas, padrón, autorizaciones de equipos, catálogos, capacitaciones de los próximos 14 días e ítems periódicos ya cubiertos.
2. **En campo, sin señal**: escanear QR → rol → DNI + PIN (validado contra el hash guardado en el celular; 5 intentos y bloqueo de 15 min) → "¿Qué harás hoy?" → checklist → firma. Se guarda al instante en IndexedDB como *Pendiente de envío*.
3. **Al volver la señal**: Background Sync (Chrome/Android), evento `online`, apertura de la app y un temporizador cada 30 s. Primero se envían los datos (`insert … on conflict (uuid) do nothing`), luego las fotos y firmas a URLs firmadas, y al final se confirma. Reintentos con backoff exponencial hasta 5 min.
4. Cada persona necesita conexión **solo en su primer ingreso en ese celular**. Varias personas pueden usar el mismo celular.

Reglas de verificación ya activas al recibir un registro: hallazgo por cada ❌ (con responsable y plazo; solo se cierra con foto), alerta por autorización vencida o ajena (T3), llenado demasiado rápido, reloj del celular desfasado y foto repetida (mismo SHA-256). Los cruces S2↔T6 y S4↔checklists, el 100 % "Cumple" sostenido y las auditorías aleatorias llegan en la Fase 2.

## Correr en local

Requisitos: Node 20+ y npm.

```bash
npm install
cp .env.example apps/campo/.env   # completa la URL y la clave pública del proyecto
npm test                          # pruebas del núcleo (capas, frecuencias, CSV, validaciones)
npm run dev                       # http://localhost:5173
```

La cámara y el service worker requieren HTTPS o `localhost`. Para probar en un celular dentro de la red local, usa `npm run build && npx vite preview --host` detrás de un túnel HTTPS, o despliega.

### Prueba en modo avión (extremo a extremo)

```bash
cd apps/campo
npm run build
pip install playwright qrcode pillow && python3 pruebas/generar_qr_video.py
python3 pruebas/e2e_offline.py
```

Simula la cámara con un video del QR de TI, corta la red y comprueba: escaneo, PIN sin internet, checklist del supervisor de oficina (solo lo que toca), 3 fotos + firma, que un ❌ sin comentario ni foto no se pueda guardar, que no exista selector de galería y que al volver a escanear el mismo día no se repitan los ítems.

## Variables de entorno

| Variable | Dónde | Descripción |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Hosting / `apps/campo/.env` | URL del proyecto de Supabase |
| `VITE_SUPABASE_ANON_KEY` | Hosting / `apps/campo/.env` | Clave **pública** (publishable/anon). La app no lee tablas directamente: todo pasa por Edge Functions. |
| `VITE_MODULO_EN_DESARROLLO` | Hosting | `true` muestra la franja "en desarrollo"; `false` la quita sin cambiar código |
| `SUPABASE_SERVICE_ROLE_KEY` | Solo Supabase (Edge Functions) | La inyecta Supabase. **Nunca** va en el repositorio ni en el frontend. |

`.env` está en `.gitignore`. El repositorio solo trae `.env.example` sin valores reales.

## Migraciones de Supabase

Con la CLI de Supabase:

```bash
supabase link --project-ref <project-ref>
supabase db push                      # aplica supabase/migrations en orden
supabase functions deploy ds024-campo-registro --no-verify-jwt
supabase functions deploy ds024-campo-login --no-verify-jwt
supabase functions deploy ds024-paquete-offline --no-verify-jwt
supabase functions deploy ds024-sync-registro --no-verify-jwt
```

Las funciones van con `--no-verify-jwt` porque autentican con su propio token de sesión de campo (creado tras validar DNI + PIN).

### v3: cinco módulos por área (vigente)

Cada área tiene su QR. Al escanearlo, si la sesión está abierta en el celular, la persona elige qué llenar hoy:
**Orden y limpieza, Inspección de área, VEO / Check list de labor, IP y EPP** (supervisión de campo y líderes) o
**EPP, Orden y limpieza, VEO e IPERC continuo** (trabajadores). Cuotas por semana (lunes a domingo, hora de Lima):
supervisión de campo 5, líderes 2–3, trabajadores 5 (`ds024_configuracion`). "No cumple" exige descripción, foto y
plazo (24 h si es crítico, 48 h el resto); la persona levanta sus desviaciones con foto en "Mis desviaciones".

- Contenido: `matriz/v3_contenido.py` (33 áreas, cargos, 268 ítems, procedimientos con banco de preguntas) →
  `python3 matriz/v3_contenido.py supabase/migrations/<versión>_ds024_v3_contenido.sql` (también deja `matriz/v3_items.csv`).
  Cada checklist toma hasta 10 ítems: primero los del área, luego los generales y luego los del entorno.
- Edge Functions v3: `ds024-m-paquete`, `ds024-m-sync`, `ds024-panel` (+ `ds024-campo-registro` y `ds024-campo-login` con cargo).
- Panel (`monitoreo.html`): cuotas por persona, desviaciones con fotos, registros con hora de inicio/fin, IPERC continuo
  en formato COF-DGG05 (Excel y PDF) y peligros reportados para actualizar el IPERC de línea base.

### Matriz v2 (anterior)

`matriz/matriz_ds024_v2.csv` (121 ítems) cubre completos el **Art. 38** (numerales 1–13), el **Art. 39** (relevo de guardia) y el **Art. 44** (literales a–l), más los trabajos de alto riesgo del **Art. 129** (altura, caliente, espacio confinado, excavación, izaje, eléctrico) con sus artículos 130–135, inspecciones (Art. 143), señalización (127–128), EPP (81, 108), primeros auxilios (161) y orden y limpieza (210–212). En "¿Qué harás hoy?" cada trabajo de alto riesgo y la conducción activan sus propios ítems. Para cambiarla: edita el CSV y genera la v3 con el comando de abajo.

### Cargar la matriz desde el CSV

```bash
npm run seed:matriz -- ruta/matriz.csv 2 "Matriz inicial"
```

Valida cada fila (área, sub-zona, rol, obligación, frecuencia, evidencia) y, si no hay errores, crea `supabase/migrations/<fecha>_ds024_matriz_v2.sql` con la versión 2 **publicada**. Al aplicarla, los celulares descargan la nueva matriz en su siguiente conexión, sin publicar código. Columnas esperadas: `Código, Área, Rol, Obligación, Art. DS 024, Ítem a verificar, Evidencia, Frecuencia, ¿Permite N/A?` (separador `,` o `;`).

### Datos de prueba

`supabase/seed/demo.sql` crea en TI un supervisor (`10000001`), dos colaboradores (`10000002`, `10000003`) y un auditor (`10000009`), todos con PIN `1234`, autorizaciones de montacargas `MC-001` (vencida) y `MC-002` (vigente), y una matriz DEMO de 15 ítems en la versión 1 (no publicada). Se reemplaza al cargar el CSV real.

## Desplegar

1. Elegir hosting con HTTPS (pendiente de confirmar; por ejemplo Vercel o Cloudflare Pages) y el subdominio.
2. Directorio raíz `apps/campo`, comando `npm run build`, salida `dist`. En un monorepo con npm workspaces, ejecutar `npm install` en la raíz.
3. Configurar `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_MODULO_EN_DESARROLLO=true` en la plataforma, no en el código.
4. Servir `sw.js` sin caché (`Cache-Control: no-cache`) para que las actualizaciones lleguen.

## Integración al Portal de Seguridad

El módulo debe aparecer como **"Cumplimiento DS 024 (QR)"** con la etiqueta **"En desarrollo"** y abrir la URL desplegada. Pendiente: acceso al código o la ruta del portal.

## Fases

| Fase | Rama | Alcance |
| --- | --- | --- |
| 1 | `fase-1-pwa-offline` | PWA offline, QR, roles, PIN, capas y frecuencias, 9 oficinas, evidencias, sincronización, migraciones, despliegue e integración al portal |
| 2 | `fase-2-panel-verificacion` | Panel admin (matriz, padrón, QR A5), dashboard, hallazgos, cruces y alertas, auditorías aleatorias |
| 3 | `fase-3-operativas-reportes` | Taller de Mantenimiento y Almacén Central con sub-zonas, PDF y Excel |
