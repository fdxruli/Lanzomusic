# Validación LM-CORE-001

Entorno: Node v22.16.0, npm 10.9.2, TypeScript global 5.8.3. Fecha del trabajo: 12/12/2026 (hora local del usuario).

| Validación | Resultado observado |
|---|---|
| npm registry | BLOCKED: EAI_AGAIN registry.npmjs.org; segundo intento y curl sin DNS |
| Generación lockfile offline | BLOCKED: ENOTCACHED para @playwright/test |
| TypeScript estricto de src/model.ts | PASS con tsc global |
| Aserciones de contratos puros | PASS: 9, Node assert/strict (no Vitest) |
| Transpilación sintáctica de 14 archivos TS/TSX | PASS: 0 errores, no equivale al typecheck integral |
| Typecheck integral | BLOCKED: TS2688 vite/client y vite-plugin-pwa/client ausentes |
| Lint | BLOCKED: eslint no instalado |
| Build | BLOCKED: TS2688; Vite no llegó a ejecutar |
| Vitest | BLOCKED: vitest no instalado |
| Playwright | BLOCKED: CLI disponible en host no es el paquete del proyecto; unknown command test |
| Integraciones reales | NOT TESTED; red no disponible en runtime |
| GitHub remoto | No creado, no commit remoto |
| Vercel producción | No desplegado |

## Criterios de aceptación

1–4: no verificados; sin dependencias no hay build ni comprobación de UI o instalación. 5–8: adaptadores escritos, no comprobados en vivo; Jamendo sin ID, Audius downloads bloqueadas. 9–14: flujos implementados en código, sin ejecución de navegador (persistencia, audio, cola, navegación, actualización). 15: sin credenciales reales en archivos de configuración; no auditoría completa de dependencias. 16: no se contrató servicio. 17: limitaciones declaradas. Dictamen general: BLOCKED, no PASS.

No se efectuaron pruebas físicas de iOS, Bluetooth, llamadas, suspensión o pantalla bloqueada. La prueba Playwright genera un WAV de tono sintético propio, no utiliza música de terceros. No hay resultados simulados de proveedores.
