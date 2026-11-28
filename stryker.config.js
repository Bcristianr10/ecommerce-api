// A3: un solo archivo de configuración para las cuatro corridas. Solo cambia la columna
// (variable COLUMNA), que elige el archivo de Jest y la carpeta del reporte. Mismo alcance
// (solo services/cartService.js), mismos operadores, sin exclusiones.
//   antes | propia | modelo-original | modelo-revisado   (por defecto: propia)
const columna = process.env.COLUMNA || 'propia';

module.exports = {
  $schema: './node_modules/@stryker-mutator/core/schema/stryker-schema.json',
  packageManager: 'npm',
  reporters: ['html', 'json', 'clear-text', 'progress'],
  htmlReporter: { fileName: `evidence/stryker/${columna}/mutation.html` },
  jsonReporter: { fileName: `evidence/stryker/${columna}/mutation.json` },
  testRunner: 'jest',
  jest: {
    configFile: `jest.${columna}.config.js`,
    enableFindRelatedTests: true,
  },
  coverageAnalysis: 'perTest',
  mutate: ['services/cartService.js'],
};
