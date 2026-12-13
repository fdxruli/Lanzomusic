# LM-SEARCH-001 — precisión y cobertura

BASE f34e52a1cd574f23489616a96a5cdef70767926f. Sin cambios de dependencias, almacenamiento o reproductor nativo. No se autoriza despliegue en esta rama; vercel.json desactiva su despliegue automático y permite solo los orígenes de iframe oficiales.

## Fuentes y capacidades

- Audius: búsqueda oficial tracks/search, users/search + users/{id}/tracks, playlists/search + playlists/{id}/tracks exclusivamente cuando is_album=true. Límites de candidatos y timeout por endpoint. Revalidación de permisos de streaming/descarga intacta. Los resultados irrelevantes se descartan antes de presentarlos.
- Jamendo: adaptador existente, requiere Client ID propio; misma clasificación de resultados. Sin credencial no se puede medir su cobertura.
- Archivos locales: búsqueda de copias registradas; el estado físico verificado gobierna las acciones de reproducción. No se modifican bytes ni esquema.
- Audiomack: reproductor oficial por enlace de canción HTTPS validado. API de catálogo documentada con autenticación OAuth 1.0a; no se introduce secreto de aplicación en el cliente ni scraping. Un enlace público no garantiza reproducción, especialmente por restricciones territoriales. No hay búsqueda automática, descarga ni offline.
- YouTube: reproductor oficial visible por URL de video; búsqueda Data API v3 opcional, deshabilitada sin VITE_YOUTUBE_API_KEY propia. Crear proyecto Google Cloud, habilitar YouTube Data API v3, crear clave restringida por API y HTTP referrer del origen autorizado; configurarla fuera del repositorio. Las variables VITE_ son públicas en el cliente; nunca usar un secreto OAuth. Cuota del proveedor y políticas de uso aplicables. Sin extracción, ocultación del video, descarga ni offline.
- MusicBrainz: enlace de consulta de grabaciones en el sitio oficial, solo metadatos. No se automatiza la API en esta intervención: requiere identificación de aplicación y respeto al límite de solicitudes; los registros no prueban disponibilidad de audio. No se introduce un backend.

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
