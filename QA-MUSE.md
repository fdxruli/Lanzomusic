# QA diferencial · LM-CORE-002 · candidato v0.2.0

Objetivo: validar únicamente riesgos físicos o de integración no cubiertos por CI. No desplegar ni conectar Vercel. Usar una compilación de la rama fijada a HEAD, en localhost/HTTPS autorizado, con npm 11 y npm ci. No alterar datos de usuarios. Si Muse no puede ejecutar un origen de prueba autorizado, marcar BLOCKED; no desplegar para forzar la prueba.

- Verificar versión/commit, instalación PWA, apertura offline después de cerrar navegador, actualización conservando archivos y biblioteca.
- En Android e iOS físicos: reproducir una pista local autorizada, bloquear pantalla, pausar/reanudar con controles del sistema, Bluetooth, interrupción por llamada y suspensión. Registrar plataforma, navegador y limitaciones.
- Audius: buscar una pista pública con permiso explícito, verificar reproducción real y descarga oficial, cancelar otra descarga permitida, reproducir la copia sin red. No descargar pistas restringidas ni usar proxies. Si el proveedor exige sesión o CORS bloquea, anotar respuesta y no sortearla.
- Jamendo: solo si se dispone de Client ID legítimo; verificar búsqueda, streaming, licencia, descarga oficial y denegación por pista. Sin credencial: NOT TESTED.
- Verificar navegación por teclado/foco y lector de pantalla; volumen, cola restaurada en pausa; dos pestañas, suspensión de una escritura y reanudación. Usar datos sintéticos y propios. No borrar almacenamiento ni forzar migración destructiva.
- Reportar un único resultado diferencial PASS/FAIL/BLOCKED/NOT TESTED con evidencia, entorno y alcance. Reutilizar resultados de GitHub Actions de la misma revisión. No fusionar automáticamente.
