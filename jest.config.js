// Configuración por defecto (npm test): suite propia (A1 + mejora A3) y pruebas del modelo ya revisadas.
// Las pruebas del modelo sin editar (tests/modelo-original) se corren aparte: npm run test:modelo-original.
module.exports = {
  testEnvironment: 'node',
  testPathIgnorePatterns: ['/node_modules/', '/tests/modelo-original/'],
};
