const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..', '..');
const destination = path.join(clientRoot, 'desktop', 'runtime', 'php');
const configured = process.env.DESKTOP_PHP_RUNTIME;
const executable = configured
  ? path.join(configured, 'php.exe')
  : execFileSync('where.exe', ['php'], { encoding: 'utf8' }).split(/\r?\n/).find(Boolean);
const source = configured || path.dirname(executable);

if (!fs.existsSync(path.join(source, 'php.exe'))) {
  throw new Error('DESKTOP_PHP_RUNTIME debe apuntar a una distribución PHP para Windows.');
}

if (fs.existsSync(path.join(destination, 'php.exe')) && !process.argv.includes('--force')) {
  console.log(`Runtime PHP existente en ${destination}`);
  process.exit(0);
}

const modules = execFileSync(path.join(source, 'php.exe'), ['-m'], { encoding: 'utf8' }).toLowerCase();
for (const required of ['curl', 'fileinfo', 'mbstring', 'openssl', 'pdo_sqlite', 'soap', 'xml', 'zip']) {
  if (!modules.split(/\r?\n/).includes(required)) throw new Error(`La distribución PHP no incluye ${required}.`);
}

fs.rmSync(destination, { recursive: true, force: true });
fs.cpSync(source, destination, {
  recursive: true,
  filter: (entry) => !/[\\/](?:docs?|logs?|man|pear|scripts|tests|tmp|windowsXamppPhp|www)(?:[\\/]|$)/i.test(entry),
});
console.log(`Runtime PHP preparado desde ${source}`);
