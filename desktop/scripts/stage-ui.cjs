const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..', '..');
const source = path.join(clientRoot, 'dist', 'facturacion-cliente', 'browser');
const destination = path.resolve(clientRoot, '..', 'facturacion-server', 'public', 'desktop');

if (!fs.existsSync(path.join(source, 'index.html'))) {
  throw new Error(`No se encontró la compilación Angular en ${source}`);
}

fs.rmSync(destination, { recursive: true, force: true });
fs.cpSync(source, destination, { recursive: true });
console.log(`Interfaz de escritorio preparada en ${destination}`);
