# Lanzo Music · LM-CORE-002 · candidato v0.2.0

Candidato de estabilización, **no aprobado para producción**. Monolito modular cliente, sin cuentas, backend ni telemetría. No contiene música de terceros ni secretos. La rama de estabilización incluye lockfile auténtico generado en GitHub Actions. La entrega no está desplegada ni fusionada.

## Arranque y validación

Node 22.12+ y npm 11.21.3 (fijado por CI). En la carpeta extraída, con acceso a registry.npmjs.org:

```sh
npm ci
npm audit
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e
npm run dev
```

Revisar el resultado de `npm audit` y no ejecutar correcciones masivas automáticas. El lockfile está versionado; regenerarlo solo si cambian dependencias. No publicar si falla el build o los flujos críticos. Para ensayar Service Worker usar `npm run preview` después del build, no el servidor de desarrollo. HTTPS o localhost para OPFS y Service Worker.

## Proveedores

- **Audius:** REST oficial `https://api.audius.co/v1/`; consulta pública `app_name=Lanzo Music`. API key pública propia opcional (`VITE_AUDIUS_API_KEY`); jamás bearer token. Revalida la autorización de streaming completo al iniciar; no reproduce contenido gated, no ofrece previews; descarga por endpoint oficial solo si la pista autoriza explícitamente descarga pública sin condiciones. No se infiere licencia de redistribución. Si la API exige clave o CORS bloquea la llamada, muestra error; no usa proxy. No se ha comprobado conectividad real desde navegador.
- **Jamendo:** deshabilitado sin `VITE_JAMENDO_CLIENT_ID` propio. Configurarlo en `.env.local` (copiar `.env.example`). Consulta `tracks`, usa `audio` para streaming, y `audiodownload` únicamente después de reconsultar ID y comprobar `audiodownload_allowed === true` y una licencia Creative Commons reconocida. La API documenta `tracks/file`, pero la descarga usa la URL oficial `audiodownload` entregada por `tracks`; no extrae audio del stream. Uso personal no comercial; revisar términos al registrar aplicación. La licencia de la pista se guarda con sus metadatos. CORS y flujo completo no verificados.
- **Local:** importación de archivos del dispositivo, metadatos y portada mediante `music-metadata`, sin subida; la capacidad real de decodificar un formato depende del navegador.
- **MusicBrainz:** no implementado; se reserva como enriquecimiento opcional posterior, sin mezclar su catálogo con derechos de reproducción.

## Audio nativo de YouTube (modo personal experimental)

El interruptor de servidor `LANZO_PERSONAL_YOUTUBE_ENABLED=1` habilita el flujo personal sin registro individual exclusivamente en el Preview protegido por SSO de la rama `fix/lm-playback-002`. Está apagado por defecto y no habilita producción. La búsqueda usa los resultados de InnerTube y la selección entrega el videoId al resolver existente, que intenta reproducir audio M4A/AAC sin iframe ni descargas. Los rechazos de la fuente se muestran como error; no se utilizan cookies, proxys ni mecanismos alternativos para superar restricciones. Este interruptor es una configuración técnica, no una licencia ni un permiso concedido por YouTube. Respeta las condiciones de la fuente y los derechos aplicables. Para volver al modo registrado, deshabilita el interruptor y vuelve a desplegar. En desarrollo local, solo un adaptador HTTP limitado a loopback puede habilitar el interruptor en su proceso Python; la búsqueda local conserva su configuración existente.

## Audio nativo de YouTube autorizado (modo registrado)

Fuera del modo personal experimental, el resolver solo acepta los `videoId` incluidos en el registro del servidor. En Vercel Preview se configura mediante `LANZO_YOUTUBE_AUTHORIZATIONS_JSON`; esa variable tiene precedencia determinista sobre el archivo local y no usa prefijo `VITE_`. Si la variable no existe, se conserva la compatibilidad con `.vercel/youtube-authorizations.json`, que permanece ignorado por Git. Si ambas fuentes faltan, el registro está vacío. Una variable configurada pero inválida se rechaza; no se usa silenciosamente el registro local. Registra una entrada solo después de comprobar que existe permiso independiente para reproducir ese video en Lanzo Music. El ID de prueba `azI6hwG-bzY` no se registra por sí solo: una prueba de resolución o reproducción no demuestra autorización.

El esquema contiene un objeto `videos`; cada entrada exige `id`, `title`, `artist`, `album`, `duration` y `evidence`. Cada ID debe ser único y tener 11 caracteres; duración es un entero en segundos y la evidencia debe ser HTTPS. La configuración del servidor se limita a 64 KiB, admite hasta 100 videos y exige campos exactos. La evidencia se conserva solo en el servidor y no se devuelve al frontend. En un Preview permitido, la app consulta el estado al abrirse y carga el registro automáticamente; no requiere conectar el resolver para cada sesión. Los cambios del registro requieren un nuevo despliegue Preview y recargar la app. La búsqueda enlaza cada entrada por `videoId` exacto. yt-dlp usa el extractor de YouTube estándar, sin cookies, configuración del usuario ni descargas; solicita audio-only y prioriza el formato 140 M4A/AAC. Solo entrega al reproductor nativo una URL HTTPS de `googlevideo.com` con vencimiento comprobado. Los enlaces temporales viven en memoria, se renuevan al vencer y nunca se escriben en IndexedDB. Si el video deja de estar disponible o el proveedor lo rechaza, la reproducción falla sin probar clientes alternativos.

El endpoint conserva su barrera de rama Preview y la protección SSO de Vercel; no se modifica la configuración de producción. Python 3.12 está fijado para el runtime serverless y `requirements.txt` fija la versión de yt-dlp. La configuración registrada no habilita videos no registrados. La búsqueda InnerTube sigue desactivada por defecto; el modo personal descrito arriba se limita al Preview privado.

Documentación consultada 12/12/2026: https://docs.audius.co/api/ · https://docs.audius.co/sdk/ · https://developer.jamendo.com/v3.0/tracks · https://developer.jamendo.com/v3.0/tracks/file · https://developer.jamendo.com/v3.0/authentication

## Estructura

`model.ts`: contratos, normalización, cola; `providers.ts`: adaptadores; `db.ts`: Dexie autoridad persistente; `storage.ts`: OPFS/fallback, digest y cuota; `metadata.ts`: parser; `downloads.ts`: descarga cancelable, tamaño y validación; `playback.ts`: audio único, estado y Media Session; `portability.ts`: exportación/restauración; `pwa.ts`: registro Workbox; `main.tsx` y `style.css`: interfaz. Zustand no es almacenamiento duradero. La cola, posición, preferencias y ciclo shuffle se persisten en IndexedDB; se restaura en pausa. La biblioteca, favoritos, historial y playlists se guardan en IndexedDB.

Archivos OPFS con nombres únicos, verificación SHA-256 antes de publicar el registro Dexie, fallback Blob IndexedDB. No se registra un archivo parcialmente recibido. Límite de 200 MiB en OPFS con escritura progresiva y SHA-256 incremental; fallback IndexedDB limitado a 32 MiB. Se verifica integridad al abrir audio y en conciliación profunda manual; el inicio verifica tamaños; no se eliminan automáticamente los archivos huérfanos ni dañados, para evitar pérdida de datos. Las escrituras y descargas usan leases por pista en Dexie; la limpieza de huérfanos tras cierre abrupto queda pendiente. El digest verifica identidad de bytes locales, no autenticidad del proveedor. Una descarga sin Content-Length no puede demostrar completitud respecto a origen mediante longitud; se exige parseo de audio, pero no hay checksum del proveedor. No se cachean streams por Service Worker. Actualización bajo acción del usuario, bloqueada mientras se reproduce, importa o descarga. Un cambio de dominio crea otro almacenamiento.

El respaldo JSON incluye historial como información exportada, pero restaura metadatos, favoritos, playlists por ID e historial por pista y fecha (no audio). Se recomienda guardar los archivos originales. Si el navegador limpia el almacenamiento, no hay nube que recupere audios. Búsqueda de artistas/álbumes por agrupación de pistas obtenidas, no catálogo independiente exhaustivo. Las carátulas remotas requieren red, las embebidas locales se mantienen. No hay matching automático entre grabaciones de distintos proveedores. Shuffle usa un ciclo sin repetición y navegación por historial. Diálogos nativos y foco restaurado; QA de accesibilidad pendiente.

## Código abierto evaluado

Cadence (MIT; Next.js, referencia conceptual de Audius y no cachear streaming), local-music-pwa (MIT; reproductor local), Refaudio (MIT; iPhone y persistencia) y SongMirror (MIT; arquitectura de sincronización con backend Python). Se decidió no incorporar código de ninguno: el alcance inicial se cubre con APIs nativas y dependencias directas y se evita trasladar infraestructura o extractores. No se fijaron commits de terceros porque no hubo reutilización ni copia. No se usó shadcn/ui: controles nativos con Lucide y Tailwind/CSS, para reducir dependencias; revisar accesibilidad antes de liberar.

## Publicación

Repositorio público https://github.com/fdxruli/Lanzomusic. Línea base original LM-CORE-001 en main; correcciones LM-CORE-002 en rama independiente y PR #1. No hay conexión ni despliegue a Vercel o Supabase. No se ha elegido licencia de distribución. No fusionar hasta revisar evidencia y QA residual.

## Evidencias y QA

Ver `VALIDACION.md` y `QA-MUSE.md`. La evidencia automatizada está en GitHub Actions. Las pruebas físicas de iOS, Bluetooth y pantalla bloqueada siguen pendientes; no se ha aprobado un despliegue.
