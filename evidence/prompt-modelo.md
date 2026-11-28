# Prompt del apartado 4 (pruebas del modelo)

Prompt enviado tal cual a un agente de Claude (Claude Sonnet 5.5) iniciado sin contexto de la conversación,
en una copia aislada del proyecto que solo contenía `models/`, `services/`, `routes/`, `tests/setup/testDb.js`
y `REGLAS.md`. La única línea añadida al enviarlo fue la primera (la ruta absoluta de la copia aislada, para fijar el directorio de trabajo). No incluye mutantes, reportes de Stryker ni las pruebas de A1.

---

Trabajas en una copia aislada de una API de comercio (Node, Express, Sequelize, SQLite). Tu directorio de
trabajo es el directorio actual; no leas ni escribas fuera de él. No abras otros archivos del disco.

Quiero pruebas ADICIONALES para el servicio `services/cartService.js` (clase CartService) y su router
`routes/cart.js`. Las reglas que debe cumplir están en `REGLAS.md`. Lee `services/cartService.js`,
`routes/cart.js`, los modelos en `models/` y `tests/setup/testDb.js` (que da una base SQLite en memoria con
`initTestDb()` y `closeTestDb()`).

Escribe UN solo archivo Jest: `tests/modelo-original/cartService.modelo.test.js`. Usa Supertest con una
aplicación Express aislada que monte `routes/cart.js` bajo `/api/carts`, y/o llama al servicio directamente
contra la base en memoria. Las importaciones deben ser relativas a ese archivo (por ejemplo
`../../services/cartService` y `../setup/testDb`), de modo que el archivo corra sin cambios dentro del
proyecto real. Limpia las tablas entre pruebas.

Cada prueba debe tener datos concretos, nombrar la regla que vigila y comprobar el efecto que la regla
promete (cuerpo de la respuesta, estado de la base de datos o el mensaje de error exacto), no solo el
código HTTP. Cubre casos válidos, de límite e inválidos. Escribe entre 10 y 20 pruebas.

Cuando termines, ejecuta tu archivo con `npx jest --config jest.modelo-original.config.js`. No modifiques
`services/`, `routes/` ni `models/`. Entrégame solo la ruta del archivo y cuántas pruebas pasan o fallan.
