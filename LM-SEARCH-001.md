# LM-SEARCH-001 — catálogo musical, revisión InnerTube

BASE f34e52a1cd574f23489616a96a5cdef70767926f; HEAD inicial 45ce69c0e3a212ffc02f6b055d92ea894d92842a. PR #2, rama fix/lm-search-001, sin merge ni despliegue.

## Decisión y referencia

ByTune d6acff9ae343eefbdd73d6141c28131d6a2de23b: revisados electron/ytm.ts, music-service.ts, artwork.ts, track-match.ts, src/types.ts, package.json, tests/search-page.test.mjs, search-suggestions.test.mjs, track-match.test.mjs y fixture de sugerencias. Se adoptan ideas de clasificación, coincidencia por créditos/versión/duración, deduplicación por identificador y paginación, no código GPL. Dependencia MIT youtubei.js 18.0.0 exacta (versión resuelta por la referencia); @bufbuild/protobuf 2.14.1 Apache-2.0/BSD-3-Clause, fflate 0.8.3 MIT, meriyah 7.3.3 ISC (Node >=20). Se incorporan únicamente las entradas npm verificables del lock de referencia, preservando las demás resoluciones; CI npm ci valida integridad. No se incorpora Electron, PO tokens, cookies, descarga ni extracción de audio.

YouTube restringe el acceso automatizado salvo permiso o excepción aplicable: https://mx.youtube.com/t/terms . La licencia MIT de la biblioteca y el consentimiento del propietario de Lanzo Music no conceden autorización del proveedor. La ruta serverless reutilizada queda inactiva por defecto; INNERTUBE_ACCESS_AUTHORIZED=1 es una variable no secreta de activación, exclusivamente tras acreditar la base de acceso. No hay claves propias ni secretos de proveedores para buscar. No se ejecutan consultas reales sin esa base. No se vuelve a otra API oficial como alternativa.

## Arquitectura

La búsqueda usa las funciones musicales públicas de la biblioteca, music.search con filtros song/artist/album, getSearchSuggestions y getContinuation; no parámetros privados codificados manualmente. Sesión anónima estándar, es/MX como preferencia de idioma/mercado, no cambio de IP ni evasión; retrieve_player=false. El adaptador trata 401/403/429/451 como rechazo, evita fallback tras respuesta de bloqueo y abre circuito temporal por instancia. Sin reintentos ni elusión. Otros errores o formatos cambiantes se registran como error, no catálogo vacío.

La ruta GET /api/youtube-search no cambia. Validación de consulta, máximo 160 caracteres, 15 peticiones/minuto por instancia, tres concurrentes, timeout servidor 9s y cancelación soportada por Vercel. Caché RAM de páginas terminales/sugerencias, 60 entradas/3 min; cursores de un uso, 40 entradas/3 min, tres páginas máximo por búsqueda, asociados a consulta y filtro. En Vercel una instancia distinta puede devolver 410 (repetir la búsqueda); no hay persistencia de sesión, estado compartido ni límite distribuido. Se preserva la configuración de exclusión de despliegue.

Resultados externos no son Track ni se guardan en Dexie, cola, historial, favoritos, descargas u offline. Los créditos de canciones se obtienen de campos de artista de la biblioteca; los autores de videos se etiquetan como canal. Sin inventar álbum, portada, duración o artista; se ignoran entidades no musicales o desconocidas. Canciones y videos diferenciados; artista/álbum como referencias a sitio externo, sin intentar reproducir una entidad. Solo un video/canción abre el iframe oficial existente por acción del usuario; no se presume disponibilidad o permiso de reproducción. Sugerencias de texto con debounce de 500 ms, cancelables, no búsqueda automática por cada tecla; la consulta principal se dispara por el envío existente.

El flujo nativo de búsqueda consulta exclusivamente archivos locales. Los módulos Audius/Jamendo y sus identificadores públicos opcionales se conservan únicamente para resolución/revalidación/descarga de pistas anteriores y pruebas directas de regresión, sin invocarlos desde searchAll. Se retira del CI el test live que dependía de la búsqueda oficial. No se modifica motor nativo, permisos, almacenamiento ni esquema.

## Evidencias y criterios

CI #11 49071533775: precisión anterior PASS, cobertura real nativa 0/14; las cuatro consultas de Elías Medina no devolvieron los falsos positivos. CI 49119728573 del proveedor anterior SUCCESS, no se atribuye a esta implementación. Se elimina Data API v3, YOUTUBE_API_KEY y su referencia en CI; no se consulta Spotify, MusicBrainz ni otros catálogos oficiales automáticamente.

La prueba live reutiliza las cuatro consultas y las 14 expectativas originales, solo cuando se acredita acceso mediante la variable no secreta. Distingue ACCESS_BLOCKED, PROVIDER_ERROR, NOT_FOUND_ON_FIRST_PAGE y METADATA_COMPATIBLE_IDENTITY_UNVERIFIED (título normalizado exacto, créditos, versión, duración ±2s). Reproducción NOT_VERIFIED. Sin acceso acreditado registra las 14 como bloqueadas, no como 0 coincidencias; no llama al proveedor. Los mocks y fixtures son pruebas de contrato, no cobertura.

Runtime Node.js >=22.12 del proyecto; youtubei.js tiene entrada ESM para Node, se valida instalación y carga en CI. Vercel no desplegado; ejecución real y cold start no verificados. Los límites son por instancia, no protección pública completa. Antes de activar verificar autorización aplicable, tratamiento de consultas, cuota/abuso y compatibilidad en runtime objetivo. No se debe considerar cobertura resuelta sin evidencia real.

Referencias: https://ytjs.dev/guide/getting-started ; https://ytjs.dev/api/youtubei.js/namespaces/Clients/classes/Music ; https://ytjs.dev/api/youtubei.js/namespaces/YTMusic/classes/Search ; https://github.com/LuanRT/YouTube.js/tree/v18.0.0 ; https://vercel.com/docs/functions/runtimes/node-js .
