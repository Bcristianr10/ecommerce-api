// Uso: node scripts/mutacion.js <antes|propia|modelo-original|modelo-revisado>
// Fija COLUMNA y lanza `npx stryker run` con el mismo stryker.config.js.
const { spawnSync } = require('child_process');

const columna = process.argv[2];
const validas = ['antes', 'propia', 'modelo-original', 'modelo-revisado'];
if (!validas.includes(columna)) {
  console.error(`Columna inválida. Use una de: ${validas.join(', ')}`);
  process.exit(2);
}
const r = spawnSync('npx', ['stryker', 'run'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, COLUMNA: columna },
});
process.exit(r.status === null ? 1 : r.status);
