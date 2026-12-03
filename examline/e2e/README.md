# Tests e2e

Playwright. Por ahora hay un test: examen de dos partes con avance manual (rendir, habilitar parte 2, corregir, publicar y ver la nota en la tarjeta del alumno).

## Correr

1. Copiar `e2e/.env.e2e.example` a `e2e/.env.e2e` con las cuentas de prueba
2. `npx playwright install chromium` (una vez)
3. `npm run e2e`

Usa el back y el front si ya están levantados. Cada corrida crea un examen y una ventana nuevos, usar solo con la base de desarrollo.

Si una captura cambió a propósito: `npm run e2e:actualizar-capturas`. Para ver qué falló: `npx playwright show-report`.
