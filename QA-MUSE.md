# QA-LM-CORE-001 · Muse

**Objetivo:** aceptar la primera versión personal de Lanzo Music en origen HTTPS estable. **Precondición obligatoria:** repositorio privado con lockfile generado, build exitoso, checks críticos ejecutados y URL productiva confirmada. Mientras no se cumpla, informar BLOCKED, no ejecutar QA sobre un dominio provisional que pueda perder acceso a IndexedDB/OPFS.

**Alcance:** escritorio y móvil, sin cuentas, sin modificar otras aplicaciones. Usar archivos de audio propios o legítimamente autorizados; no descargar música comercial sin autorización. No borrar datos del navegador ni cambiar el origen. Registrar URL, versión/commit, navegador, dimensiones, SO y capturas. Reportar PASS/FAIL/BLOCKED/NOT TESTED por escenario, con reproducción exacta del defecto y evidencia.

| Escenario | Aceptación |
|---|---|
| LM-01 navegación y diseño | Inicio, búsqueda, biblioteca, ajustes; barra lateral y nav inferior; controles accesibles y teclado; sin desbordamientos. |
| LM-02 local | Importar dos audios autorizados, revisar metadata, portada y duración; rechazar archivo no musical; reproducir y cambiar de vista sin detener audio. |
| LM-03 cola | Siguiente/anterior, aleatorio sin repetir inmediatamente, repeat one/all, seek, pause/resume; no duplicar historial por reanudación. |
| LM-04 persistencia | Favorito, playlist, historial; reiniciar y comprobar que se conservan; exportar JSON y revisar sin exponer audio. |
| LM-05 offline | Tras SW ready, cerrar, desconectar, abrir y reproducir copia; sin conexión mostrar errores controlados de streaming. |
| LM-06 Audius | Buscar pista real no restringida; reproducir completa, comparar duración; probar error de acceso sin simular éxito ni descargar. |
| LM-07 Jamendo | Si hay Client ID propio: buscar, reproducir, probar cancelación y descarga permitida; no mostrar descarga para pistas prohibidas; reproducir offline. Si falta ID, confirmar deshabilitado y marcar integración BLOCKED. |
| LM-08 almacenamiento | Consultar cuota y persistencia, verificar biblioteca, confirmar eliminación solo de copia de prueba autorizada; conservar playlist y metadata. No provocar pérdida de datos. |
| LM-09 PWA | Instalar con navegador compatible, actualización controlada conserva biblioteca y audio; no borrar almacenamiento para forzarla. |
| LM-10 físico | Android/iOS: pantalla bloqueada, Media Session, Bluetooth, llamadas y suspensión; registrar por dispositivo sin prometer continuidad. |

**Restricciones:** no modificar código, no usar herramientas de desarrollo para fabricar resultados ni credenciales; no ejecutar cobros; no simular pruebas físicas. **Entregable:** reporte único diferencial con fallos reales y bloqueos; no repetir escenarios que tengan evidencia concluyente para el mismo build.
