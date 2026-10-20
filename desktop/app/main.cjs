const { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } = require('electron');
const { randomBytes, X509Certificate } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const path = require('node:path');

const isPackaged = app.isPackaged;
const children = new Set();
const tlsServers = new Set();

if (process.env.DESKTOP_USER_DATA_PATH) {
  app.setPath('userData', process.env.DESKTOP_USER_DATA_PATH);
}

function isSmokeTest() {
  return process.env.DESKTOP_SMOKE_TEST === '1' || process.argv.includes('--smoke-test');
}

function applicationRoot() {
  return isPackaged
    ? path.join(process.resourcesPath, 'server')
    : path.resolve(__dirname, '..', '..', '..', 'facturacion-server');
}

function phpBinary() {
  if (process.env.DESKTOP_PHP_BINARY) return process.env.DESKTOP_PHP_BINARY;
  return isPackaged ? path.join(process.resourcesPath, 'php', 'php.exe') : 'php';
}

function phpRuntimeRoot() {
  const binary = phpBinary();
  if (path.isAbsolute(binary)) return path.dirname(binary);
  const resolved = spawnSync('where.exe', [binary], { encoding: 'utf8', windowsHide: true });
  const firstMatch = resolved.status === 0 ? resolved.stdout.split(/\r?\n/).find(Boolean) : null;
  return firstMatch ? path.dirname(firstMatch) : null;
}

function signerRoot() {
  return isPackaged
    ? path.join(process.resourcesPath, 'signer')
    : path.resolve(__dirname, '..', 'runtime', 'signer');
}

function ensureDirectories() {
  const root = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'SistemaFacturacion');
  const paths = {
    root,
    database: path.join(root, 'data', 'facturacion.sqlite'),
    storage: path.join(root, 'storage'),
    backups: path.join(root, 'backups'),
    secrets: path.join(root, 'desktop-secrets.json'),
    phpIni: path.join(root, 'php.ini'),
    mailConfig: path.join(root, 'mail-config.enc'),
    tlsKeystore: path.join(root, 'desktop-local-tls.p12'),
    tlsCertificate: path.join(root, 'desktop-local-tls.pem'),
  };

  const writableDirectories = [
    root,
    path.dirname(paths.database),
    paths.backups,
    path.join(paths.storage, 'app', 'private'),
    path.join(paths.storage, 'app', 'public'),
    path.join(paths.storage, 'framework', 'cache', 'data'),
    path.join(paths.storage, 'framework', 'sessions'),
    path.join(paths.storage, 'framework', 'views'),
    path.join(paths.storage, 'logs'),
  ];
  for (const directory of writableDirectories) {
    fs.mkdirSync(directory, { recursive: true });
  }
  if (!fs.existsSync(paths.database)) fs.closeSync(fs.openSync(paths.database, 'a'));

  const secrets = fs.existsSync(paths.secrets)
    ? JSON.parse(fs.readFileSync(paths.secrets, 'utf8'))
    : {};
  const completedSecrets = {
      ...secrets,
      appKey: secrets.appKey || `base64:${randomBytes(32).toString('base64')}`,
      jwtSecret: secrets.jwtSecret || randomBytes(48).toString('hex'),
      backupKey: secrets.backupKey || randomBytes(32).toString('base64url'),
      signerToken: secrets.signerToken || randomBytes(32).toString('hex'),
      signerCryptoSecret: secrets.signerCryptoSecret || randomBytes(32).toString('base64'),
      tlsKeystorePassword: secrets.tlsKeystorePassword || randomBytes(32).toString('hex'),
  };
  if (JSON.stringify(secrets) !== JSON.stringify(completedSecrets)) {
    fs.writeFileSync(paths.secrets, JSON.stringify(completedSecrets), { encoding: 'utf8', mode: 0o600 });
  }

  if (isPackaged || process.env.DESKTOP_PHP_BINARY) {
    const runtimeRoot = path.dirname(phpBinary());
    const template = ['php.ini', 'php.ini-production', 'php.ini-development']
      .map((name) => path.join(runtimeRoot, name))
      .find((candidate) => fs.existsSync(candidate));
    if (!template) throw new Error('El runtime incluido no contiene una plantilla php.ini.');
    const escapedRoot = runtimeRoot.replace(/\\/g, '/');
    const ini = fs.readFileSync(template, 'utf8')
      .replace(/^\s*extension_dir\s*=.*$/m, `extension_dir="${escapedRoot}/ext"`)
      .replaceAll('C:\\xampp\\php', escapedRoot)
      .replaceAll('C:/xampp/php', escapedRoot);
    fs.writeFileSync(paths.phpIni, ini, 'utf8');
  }

  return { ...paths, ...completedSecrets };
}

function ensureDesktopTlsCertificate(paths) {
  if (fs.existsSync(paths.tlsKeystore) && fs.existsSync(paths.tlsCertificate)) {
    try {
      const certificate = new X509Certificate(fs.readFileSync(paths.tlsCertificate));
      if (Date.parse(certificate.validTo) > Date.now() + 30 * 24 * 60 * 60 * 1000) return;
    } catch {
      // Recreate an invalid or expired local certificate.
    }
  }

  const keytool = path.join(signerRoot(), 'jre', 'bin', 'keytool.exe');
  if (!fs.existsSync(keytool)) throw new Error('No se encontró keytool para preparar HTTPS local.');

  for (const filePath of [paths.tlsKeystore, paths.tlsCertificate]) {
    if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
  }

  const generated = spawnSync(keytool, [
    '-genkeypair',
    '-alias', 'desktop-local',
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '3650',
    '-dname', 'CN=127.0.0.1',
    '-ext', 'BC=ca:true',
    '-ext', 'SAN=IP:127.0.0.1,DNS:localhost',
    '-ext', 'EKU=serverAuth',
    '-storetype', 'PKCS12',
    '-keystore', paths.tlsKeystore,
    '-storepass', paths.tlsKeystorePassword,
    '-keypass', paths.tlsKeystorePassword,
  ], { encoding: 'utf8', windowsHide: true });

  if (generated.error || generated.status !== 0) {
    throw new Error(generated.stderr || generated.error?.message || 'No fue posible generar el certificado HTTPS local.');
  }

  const exported = spawnSync(keytool, [
    '-exportcert',
    '-rfc',
    '-alias', 'desktop-local',
    '-keystore', paths.tlsKeystore,
    '-storepass', paths.tlsKeystorePassword,
    '-file', paths.tlsCertificate,
  ], { encoding: 'utf8', windowsHide: true });

  if (exported.error || exported.status !== 0) {
    throw new Error(exported.stderr || exported.error?.message || 'No fue posible exportar el certificado HTTPS local.');
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

function runPhp(argumentsList, environment, wait = false) {
  const child = spawn(phpBinary(), argumentsList, {
    cwd: applicationRoot(),
    env: environment,
    windowsHide: true,
    stdio: wait ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'ignore', 'pipe'],
  });
  children.add(child);
  child.once('error', (error) => { child.startupError = error; });
  child.once('exit', () => children.delete(child));

  if (!wait) return child;

  return new Promise((resolve, reject) => {
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.once('error', reject);
    child.once('exit', (code) => code === 0 ? resolve(output) : reject(new Error(output || `PHP terminó con código ${code}`)));
  });
}

function stopChildren() {
  for (const child of children) {
    if (process.platform === 'win32' && child.pid) {
      spawnSync('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    } else {
      child.kill();
    }
  }
  children.clear();
  for (const server of tlsServers) server.close();
  tlsServers.clear();
}

function desktopEnvironment(paths, port, signerPort, tlsPort, signerTlsPort) {
  const opensslConf = path.join(applicationRoot(), 'config', 'openssl.cnf');
  const runtimeRoot = phpRuntimeRoot();
  const opensslModules = runtimeRoot && path.join(runtimeRoot, 'extras', 'ssl');
  const mailConfig = readMailConfig(paths.mailConfig);
  return {
    ...process.env,
    APP_ENV: 'desktop',
    APP_DEBUG: 'false',
    APP_KEY: paths.appKey,
    APP_URL: `${isPackaged ? 'https' : 'http'}://127.0.0.1:${isPackaged ? tlsPort : port}`,
    SESSION_SECURE_COOKIE: String(isPackaged),
    WEB_COOKIE_SECURE: String(isPackaged),
    ...(mailConfig.host ? {
      MAIL_MAILER: 'smtp',
      MAIL_SCHEME: mailConfig.encryption === 'ssl' ? 'smtps' : 'smtp',
      MAIL_HOST: mailConfig.host,
      MAIL_PORT: String(mailConfig.port),
      MAIL_USERNAME: mailConfig.username || '',
      MAIL_PASSWORD: mailConfig.password || '',
      MAIL_FROM_ADDRESS: mailConfig.fromAddress,
      MAIL_FROM_NAME: mailConfig.fromName,
      FRONTEND_URL: mailConfig.frontendUrl,
    } : {}),
    JWT_SECRET: paths.jwtSecret,
    DB_CONNECTION: 'sqlite',
    DB_DATABASE: paths.database,
    DB_FOREIGN_KEYS: 'true',
    SQLITE_BUSY_TIMEOUT: '5000',
    SQLITE_JOURNAL_MODE: 'WAL',
    SQLITE_SYNCHRONOUS: 'NORMAL',
    CACHE_STORE: 'file',
    SESSION_DRIVER: 'file',
    QUEUE_CONNECTION: 'database',
    OBJECT_STORAGE_DRIVER: 'local',
    LARAVEL_STORAGE_PATH: paths.storage,
    DESKTOP_BACKUP_PATH: paths.backups,
    DESKTOP_BACKUP_KEY: paths.backupKey,
    DESKTOP_SECRETS_PATH: paths.secrets,
    DESKTOP_LOCAL_FILES_PATH: path.join(paths.storage, 'app'),
    XML_SIGNER_URL: `${isPackaged ? 'https' : 'http'}://127.0.0.1:${isPackaged ? signerTlsPort : signerPort}`,
    ...(isPackaged ? { XML_SIGNER_CA_CERTIFICATE: paths.tlsCertificate } : {}),
    XML_SIGNER_TOKEN: paths.signerToken,
    XML_SIGNER_REQUEST_CRYPTO_ENABLED: 'true',
    XML_SIGNER_REQUEST_CRYPTO_SECRET_BASE64: paths.signerCryptoSecret,
    ...(fs.existsSync(opensslConf) ? { OPENSSL_CONF: opensslConf } : {}),
    ...(opensslModules && fs.existsSync(opensslModules) ? { OPENSSL_MODULES: opensslModules } : {}),
    ...(fs.existsSync(paths.phpIni) ? { PHPRC: paths.phpIni } : {}),
  };
}

function readMailConfig(filePath) {
  if (!fs.existsSync(filePath) || !safeStorage.isEncryptionAvailable()) return {};
  try {
    const encrypted = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(safeStorage.decryptString(Buffer.from(encrypted, 'base64')));
  } catch (error) {
    console.error(`No se pudo descifrar la configuración de correo: ${error.message}`);
    return {};
  }
}

ipcMain.handle('desktop-mail:get-status', () => {
  const root = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'SistemaFacturacion');
  const config = readMailConfig(path.join(root, 'mail-config.enc'));
  return {
    configured: Boolean(config.host),
    host: config.host || '',
    port: config.port || 587,
    username: config.username || '',
    fromAddress: config.fromAddress || '',
    fromName: config.fromName || '',
    encryption: config.encryption || 'tls',
    frontendUrl: config.frontendUrl || '',
    hasPassword: Boolean(config.password),
  };
});

ipcMain.handle('desktop-mail:save', (event, input) => {
  const senderUrl = event.senderFrame?.url || '';
  const allowedSender = isPackaged
    ? /^https:\/\/127\.0\.0\.1:\d+\/desktop(?:\/|$)/.test(senderUrl)
    : /^http:\/\/127\.0\.0\.1:\d+\/desktop(?:\/|$)/.test(senderUrl);
  if (!allowedSender) {
    throw new Error('Solicitud no autorizada.');
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El cifrado seguro de Windows no está disponible.');

  const host = String(input?.host || '').trim();
  const port = Number(input?.port);
  const fromAddress = String(input?.fromAddress || '').trim();
  const fromName = String(input?.fromName || '').trim();
  const frontendUrl = String(input?.frontendUrl || '').trim().replace(/\/$/, '');
  const encryption = ['tls', 'ssl'].includes(input?.encryption) ? input.encryption : '';
  if (!host || host.length > 255 || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Revisa el servidor SMTP y su puerto.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromAddress) || fromName.length > 120) throw new Error('Revisa el correo y nombre del remitente.');
  let inviteUrl;
  try {
    inviteUrl = new URL(frontendUrl);
  } catch {
    throw new Error('Indica la URL HTTPS pública y confiable del sistema web.');
  }
  if (!encryption || inviteUrl.protocol !== 'https:' || inviteUrl.username || inviteUrl.password || inviteUrl.search || inviteUrl.hash || ['localhost', '127.0.0.1', '::1'].includes(inviteUrl.hostname)) {
    throw new Error('Selecciona TLS/SSL y una URL HTTPS pública (sin localhost) para los enlaces de invitación.');
  }

  const root = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'SistemaFacturacion');
  const filePath = path.join(root, 'mail-config.enc');
  const previous = readMailConfig(filePath);
  const config = {
    host,
    port,
    username: String(input?.username || '').trim(),
    password: String(input?.password || '') || previous.password || '',
    fromAddress,
    fromName,
    encryption,
    frontendUrl,
  };
  const encrypted = safeStorage.encryptString(JSON.stringify(config));
  fs.writeFileSync(filePath, encrypted.toString('base64'), { encoding: 'utf8', mode: 0o600 });
  setTimeout(() => {
    app.relaunch();
    app.exit(0);
  }, 1500);
  return { saved: true, restarting: true };
});

function startSigner(paths, port) {
  const root = signerRoot();
  const java = path.join(root, 'jre', 'bin', 'java.exe');
  const jar = path.join(root, 'firma-service.jar');
  if (!fs.existsSync(java) || !fs.existsSync(jar)) {
    throw new Error('El servicio de firma local no fue preparado. Ejecuta npm run desktop:prepare-signer.');
  }
  const child = spawn(java, ['-jar', jar], {
    cwd: root,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      SERVER_ADDRESS: '127.0.0.1',
      SIGNER_API_TOKEN: paths.signerToken,
      CRYPTO_SECRET_BASE64: paths.signerCryptoSecret,
      PATH: `${path.join(root, 'jre', 'bin')}${path.delimiter}${process.env.PATH || ''}`,
    },
  });
  children.add(child);
  child.once('error', (error) => { child.startupError = error; });
  child.once('exit', () => children.delete(child));
  child.stderr.on('data', (chunk) => console.error(chunk.toString()));
  return child;
}

function createTlsProxy(port, upstreamPort, paths) {
  const server = https.createServer({
    pfx: fs.readFileSync(paths.tlsKeystore),
    passphrase: paths.tlsKeystorePassword,
    minVersion: 'TLSv1.2',
  }, (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');

    const headers = {
      ...request.headers,
      host: `127.0.0.1:${upstreamPort}`,
      connection: 'close',
      'x-forwarded-proto': 'https',
      'x-forwarded-host': request.headers.host || `127.0.0.1:${port}`,
    };
    const upstream = http.request({
      hostname: '127.0.0.1',
      port: upstreamPort,
      path: request.url || '/',
      method: request.method,
      headers,
    }, (upstreamResponse) => {
      response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
      upstreamResponse.pipe(response);
    });

    upstream.once('error', () => {
      if (!response.headersSent) response.writeHead(502);
      response.end('El servidor local no está disponible.');
    });
    request.once('error', () => upstream.destroy());
    request.pipe(upstream);
  });

  server.listen(port, '127.0.0.1');
  tlsServers.add(server);
  return server;
}

async function waitUntilListening(server) {
  if (server.listening) return;
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
}

async function waitUntilReady(url, server, client = http, options = {}) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (server.startupError) throw new Error(`No se pudo iniciar un servicio local: ${server.startupError.message}`);
    if (server.exitCode !== undefined && (server.exitCode !== null || server.signalCode !== null)) {
      throw new Error('El servidor local se cerró durante el arranque.');
    }
    try {
      const ready = await new Promise((resolve, reject) => {
        const request = client.get(url, {
          agent: false,
          headers: { Connection: 'close' },
          ...options,
        }, (response) => {
          const isReady = response.statusCode >= 200 && response.statusCode < 300;
          response.once('end', () => resolve(isReady));
          response.once('error', reject);
          response.resume();
        });
        request.setTimeout(2000, () => request.destroy(new Error('La comprobación de salud agotó el tiempo.')));
        request.once('error', reject);
      });
      if (ready) return;
    } catch (_) {
      // El servidor todavía está iniciando.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('El servidor local no respondió a tiempo.');
}

async function createWindow(url, paths) {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fa',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isPackaged) {
    const certificateFingerprint = new X509Certificate(fs.readFileSync(paths.tlsCertificate)).fingerprint256;
    window.webContents.session.setCertificateVerifyProc((request, callback) => {
      if (request.hostname !== '127.0.0.1') {
        callback(-3);
        return;
      }

      let isPinnedCertificate = false;
      try {
        isPinnedCertificate = new X509Certificate(request.certificate.data).fingerprint256 === certificateFingerprint;
      } catch {
        isPinnedCertificate = false;
      }
      callback(isPinnedCertificate ? 0 : -2);
    });
  }

  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (/^https:\/\//i.test(target)) void shell.openExternal(target);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(url)) event.preventDefault();
  });
  window.once('ready-to-show', () => window.show());
  await window.loadURL(`${url}/desktop/`);
}

async function boot() {
  const paths = ensureDirectories();
  if (isPackaged) ensureDesktopTlsCertificate(paths);
  const signerPort = await freePort();
  const port = await freePort();
  const tlsPort = await freePort();
  const signerTlsPort = await freePort();
  const environment = desktopEnvironment(paths, port, signerPort, tlsPort, signerTlsPort);

  const signer = startSigner(paths, signerPort);
  let signerHealthUrl = `http://127.0.0.1:${signerPort}/api/sign/health`;
  let signerHealthServer = signer;
  let signerHealthClient = http;
  let signerTlsOptions = {};
  if (isPackaged) {
    signerHealthServer = createTlsProxy(signerTlsPort, signerPort, paths);
    await waitUntilListening(signerHealthServer);
    signerHealthUrl = `https://127.0.0.1:${signerTlsPort}/api/sign/health`;
    signerHealthClient = https;
    signerTlsOptions = { ca: fs.readFileSync(paths.tlsCertificate), minVersion: 'TLSv1.2' };
  }
  await waitUntilReady(signerHealthUrl, signerHealthServer, signerHealthClient, signerTlsOptions);

  await runPhp(['artisan', 'migrate', '--force', '--no-interaction'], environment, true);
  await runPhp(['artisan', 'db:seed', '--class=RolesAndPermissionsSeeder', '--force', '--no-interaction'], environment, true);
  await runPhp(['artisan', 'db:seed', '--class=CompanyDefaultsSeeder', '--force', '--no-interaction'], environment, true);
  await runPhp(['artisan', 'desktop:backup', '--if-due', '--no-interaction'], environment, true);

  const server = runPhp(['artisan', 'serve', '--host=127.0.0.1', `--port=${port}`, '--no-reload'], environment);
  server.stderr.on('data', (chunk) => console.error(chunk.toString()));
  const worker = runPhp(['artisan', 'queue:work', '--sleep=3', '--tries=5', '--timeout=150', '--no-interaction'], environment);
  worker.stderr.on('data', (chunk) => console.error(chunk.toString()));

  await waitUntilReady(`http://127.0.0.1:${port}/up`, server);

  let appServer = server;
  let baseUrl = `http://127.0.0.1:${port}`;
  let appHttpClient = http;
  let appTlsOptions = {};
  if (isPackaged) {
    appServer = createTlsProxy(tlsPort, port, paths);
    await waitUntilListening(appServer);
    baseUrl = `https://127.0.0.1:${tlsPort}`;
    appHttpClient = https;
    appTlsOptions = { ca: fs.readFileSync(paths.tlsCertificate), minVersion: 'TLSv1.2' };
  }
  await waitUntilReady(`${baseUrl}/desktop/`, appServer, appHttpClient, appTlsOptions);
  if (isSmokeTest()) {
    console.log('DESKTOP_SMOKE_TEST=OK');
    stopChildren();
    app.exit(0);
    return;
  }
  await createWindow(baseUrl, paths);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(boot).catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    const diagnosticRoot = path.join(process.env.LOCALAPPDATA || app.getPath('appData'), 'SistemaFacturacion');
    fs.mkdirSync(diagnosticRoot, { recursive: true });
    fs.writeFileSync(path.join(diagnosticRoot, 'startup-error.log'), `${new Date().toISOString()} ${message}\n`, 'utf8');
    if (!isSmokeTest()) {
      dialog.showErrorBox('No fue posible iniciar el sistema', message);
    }
    app.exit(1);
  });
}

app.on('second-instance', () => {
  const window = BrowserWindow.getAllWindows()[0];
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', stopChildren);
