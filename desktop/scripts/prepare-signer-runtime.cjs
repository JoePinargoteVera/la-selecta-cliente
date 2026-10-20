const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..', '..');
const serviceRoot = path.resolve(clientRoot, '..', 'firma-service');
const destination = path.join(clientRoot, 'desktop', 'runtime', 'signer');
const runtime = path.join(destination, 'jre');
const jarDestination = path.join(destination, 'firma-service.jar');

if (fs.existsSync(jarDestination) && fs.existsSync(path.join(runtime, 'bin', 'java.exe')) && !process.argv.includes('--force')) {
  console.log(`Servicio de firma existente en ${destination}`);
  process.exit(0);
}

execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', '.\\mvnw.cmd', 'clean', 'package'], {
  cwd: serviceRoot,
  stdio: 'inherit',
});

const jar = fs.readdirSync(path.join(serviceRoot, 'target'))
  .filter((name) => name.endsWith('.jar') && !name.endsWith('.jar.original'))
  .map((name) => path.join(serviceRoot, 'target', name))
  .find((candidate) => fs.statSync(candidate).isFile());
if (!jar) throw new Error('Maven no generó el JAR del servicio de firma.');

const javaResult = spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' });
const settings = `${javaResult.stdout || ''}\n${javaResult.stderr || ''}`;
const javaHome = settings.match(/^\s*java\.home\s*=\s*(.+)$/m)?.[1]?.trim();
if (!javaHome) throw new Error('No fue posible determinar java.home.');
const jlink = path.join(javaHome, 'bin', 'jlink.exe');
if (!fs.existsSync(jlink)) throw new Error(`No se encontró jlink en ${jlink}.`);

fs.rmSync(destination, { recursive: true, force: true });
fs.mkdirSync(destination, { recursive: true });
fs.copyFileSync(jar, jarDestination);
fs.cpSync(path.join(serviceRoot, 'FirmaElectronica'), path.join(destination, 'FirmaElectronica'), { recursive: true });

execFileSync(jlink, [
  '--add-modules', 'java.se,jdk.crypto.ec,jdk.unsupported,jdk.zipfs',
  '--strip-debug',
  '--no-header-files',
  '--no-man-pages',
  '--compress=zip-6',
  '--output', runtime,
], { stdio: 'inherit' });

console.log(`Servicio de firma y Java preparados en ${destination}`);
