# LM-SEARCH-001 — precisión y cobertura

BASE f34e52a1cd574f23489616a96a5cdef70767926f. Sin cambios de dependencias, almacenamiento o reproductor nativo. No se autoriza despliegue en esta rama; vercel.json desactiva su despliegue automático y permite solo los orígenes de iframe oficiales.

## Fuentes y capacidades

- Audius: búsqueda oficial tracks/search, users/search + users/{id}/tracks, playlists/search + playlists/{id}/tracks exclusivamente cuando is_album=true. Límites de candidatos y timeout por endpoint. Revalidación de permisos de streaming/descarga intacta. Los resultados irrelevantes se descartan antes de presentarlos.
- Jamendo: adaptador existente, requiere Client ID propio; misma clasificación de resultados. Sin credencial no se puede medir su cobertura.
- Archivos locales: búsqueda de copias registradas; el estado físico verificado gobierna las acciones de reproducción. No se modifican bytes ni esquema.
- Audiomack: reproductor oficial por enlace de canción HTTPS validado. API de catálogo documentada con autenticación OAuth 1.0a; no se introduce secreto de aplicación en el cliente ni scraping. Un enlace público no garantiza reproducción, especialmente por restricciones territoriales. No hay búsqueda automática, descarga ni offline.
- YouTube: búsqueda oficial Data API v3 integrada al envío principal de Canciones; resultados en sección externa, sin cola nativa. Función Vercel /api/youtube-search, deshabilitada por defecto. Configurar YOUTUBE_API_KEY solo en servidor y YOUTUBE_SEARCH_ENABLED=1 tras cumplir las políticas de acceso, atribución y privacidad. Nunca usar VITE_ para esta clave. Sin extracción, descarga ni offline.
- MusicBrainz: enlace de consulta de grabaciones en el sitio oficial, solo metadatos. No se automatiza la API en esta intervención: requiere identificación de aplicación y respeto al límite de solicitudes; los registros no prueban disponibilidad de audio. No se automatiza MusicBrainz.

Los enlaces integrados no se convierten en pistas del reproductor nativo ni se guardan en la cola. El reproductor externo solo se abre por acción del usuario, se cierra al iniciar el reproductor nativo o perder conexión y respeta las restricciones del proveedor. No se confirma audio por cargar un iframe.

## Referencias oficiales

- https://docs.audius.co/api/
- https://audiomack.com/data-api/docs
- https://creators.audiomack.com/about
- https://developers.google.com/youtube/data/getting-started
- https://developers.google.com/youtube/data/reference/rest/v3/search/list
- https://developers.google.com/youtube/player_parameters
- https://developers.google.com/youtube/terms/required-minimum-functionality
- https://musicbrainz.org/doc/MusicBrainz_API
- https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting

## Aceptación

La playlist se verificó mediante su vista oficial embebida. Las 14 expectativas de título, colaboradores y duración se usan exclusivamente en e2e/catalog-live.spec.ts. La prueba consulta la aplicación y fuentes reales, registra candidatos compatibles (no identidad definitiva sin ISRC), reproducción, descarga y offline por separado. Ausencia de resultados no demuestra que un proveedor jamás tenga la pista. Las pruebas simuladas de relevancia y URL no acreditan cobertura ni reproducción externa. Los resultados LM_COVERAGE / LM_EMBED aparecen en el log de CI. La observación externa registra bloqueo o no verificado cuando corresponda; no se confunde con los checks de regresión.

## Continuación — ampliación inspirada en ByTune

HEAD inicial dc8ed91f0455bb31f66f9a58d03363899e3ef3b9. Referencia ByTune d6acff9ae343eefbdd73d6141c28131d6a2de23b: electron/ytm.ts (clasificación, paginación), music-service.ts (adaptación), track-match.ts (comparación), artwork.ts (portadas), src/types.ts (tipos). Se reutilizan únicamente ideas arquitectónicas, sin copiar código GPL ni incorporar InnerTube, Electron, extracción, tokens ni evasión. youtubei.js declara soporte Node/TypeScript, pero no se ha acreditado autorización de acceso a la API privada ni ejecutado en Vercel. Se elige Data API v3 documentada.

La búsqueda usa search.list con categoría musical y videoEmbeddable, videos.list por lote para estado público/integrable, duración y miniatura. Se preserva el orden relativo de la fuente y se descartan resultados irrelevantes con el criterio existente. El canal es un indicio, no un crédito de artista; artista y álbum son null cuando no se dispone de metadatos estructurados. No se representan canales como artistas ni playlists como álbumes. Solo Canciones; los filtros nativos permanecen intactos. Página inicial automática al enviar búsqueda, no al teclear; hasta 3 páginas de 15 candidatos, deduplicación por ID y cancelación independiente. Timeout cliente 12s/servidor 9s. Caché de metadatos en memoria 5 minutos, 80 entradas; no persistencia de API Data ni audio. Límite 12 consultas no cacheadas/minuto y 3 simultáneas por instancia. No es un límite distribuido ni autenticación: el endpoint es público, la comprobación de origen de navegador no evita clientes directos. Configurar cuota global en Google Cloud y, si se habilita públicamente, protección de acceso/rate limiting de Vercel acorde al uso personal. Sin cambios de dependencias. vercel.json habilita supportsCancellation únicamente para /api/youtube-search, necesario para propagar desconexiones al AbortSignal según la documentación Vercel; conserva CSP y la exclusión de despliegue.

Configuración previa a habilitar: proyecto propio Google Cloud, API habilitada, clave restringida a YouTube Data API, YOUTUBE_API_KEY solo en Vercel y secret GitHub Actions homónimo opcional para medición sin desplegar. No usar referrer de navegador para una clave server-side. Confirmar cumplimiento de condiciones, política de privacidad propia (incluidos envío de consultas, contacto y tratamiento de datos), atribución/marca y cuota; la bandera YOUTUBE_SEARCH_ENABLED=1 es opt-in operativo. No se ha habilitado la bandera ni desplegado. Vite preview no ejecuta funciones Vercel; las pruebas unitarias llaman la función y Playwright simula el endpoint, sin acreditar cobertura real.

Evidencia anterior CI #11: 0/14 nativas, precisión PASS. Medición adicional reutiliza exactamente el dataset original y consulta la primera página de cada título vía API oficial (sin mocks). Registra título, créditos mencionados en título/canal, versión, duración y candidatos; tolerancia ±2s; compatibilidad de metadatos no demuestra identidad de grabación ni reproducción. Sin secret, BLOCKED, no 0/14 nuevo. No se descarga ni reproduce audio en esta medición. Los logs LM_YOUTUBE_COVERAGE y LM_YOUTUBE_SUMMARY distinguen bloqueo, ausencia en la página y compatibilidad. El nuevo CI debe determinar su resultado; no declarar PASS por pruebas simuladas.

Referencias: https://developers.google.com/youtube/data/reference/rest/v3/videos/list ; https://developers.google.com/youtube/terms/developer-policies ; https://developers.google.com/youtube/terms/branding-guidelines ; https://vercel.com/docs/functions/runtimes/node-js ; https://ytjs.dev/guide/getting-started .
