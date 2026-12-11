// T136b de 009 (US7, fase 7; sustituye a T136; ADR-037): la configuración de la EC2 no lleva secretos ni IPs públicas,
// solo Nginx atiende (y solo en 127.0.0.1), la base y Redis no publican puertos y el Caddyfile es válido.
// Las comprobaciones con Docker (`docker compose config` y `caddy validate`) se saltan solo si no hay Docker; en la CI
// (ubuntu-latest) siempre corren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLATAFORMA = fileURLToPath(new URL('../..', import.meta.url));
const DESPLIEGUE = join(PLATAFORMA, 'despliegue-aws');
export const IMAGEN_CADDY = 'caddy:2.10.2-alpine';

function archivos(carpeta) {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    if (statSync(ruta).isDirectory()) return nombre === 'test' ? [] : archivos(ruta);
    return [ruta];
  });
}

/** IPv4 que pueden aparecer: loopback, privadas (RFC 1918), de documentación (RFC 5737) y 0.0.0.0. */
function ipPermitida(ip) {
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    ip === '0.0.0.0' ||
    /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(ip)
  );
}

const PATRONES_SECRETOS = [
  ['token de GitHub', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
  ['llave de acceso de AWS', /\b(AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['llave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['identificador de instancia de EC2', /\bi-[0-9a-f]{8,17}\b/],
  ['identificador de cuenta de AWS', /\barn:aws:[^:\s]*:[^:\s]*:\d{12}:/],
  ['variable con un token de Cloudflare', /CLOUDFLARE_[A-Z_]*TOKEN\s*[:=]\s*['"]?[A-Za-z0-9_-]{20,}/],
  ['correo real', /[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo)\.[a-z]+/i],
  ['token de un bot de Telegram', /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/],
];

test('ningún archivo de despliegue-aws/ tiene tokens, llaves, identificadores, correos reales ni IPs públicas', () => {
  const revisados = archivos(DESPLIEGUE);
  assert.ok(revisados.length >= 10, 'se revisan todos los archivos de despliegue-aws/');
  for (const ruta of revisados) {
    const texto = readFileSync(ruta, 'utf8');
    const nombre = relative(PLATAFORMA, ruta);
    for (const [que, patron] of PATRONES_SECRETOS) assert.doesNotMatch(texto, patron, `${que} en ${nombre}`);
    for (const ip of texto.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? []) {
      assert.ok(ipPermitida(ip), `IP pública ${ip} en ${nombre}`);
    }
  }
});

test('los ejemplos de variables tienen solo nombres: ningún valor secreto', () => {
  for (const ejemplo of ['aws.env.example', 'actualizador/actualizador.env.example']) {
    for (const linea of readFileSync(join(DESPLIEGUE, ejemplo), 'utf8').split(/\r?\n/)) {
      const m = /^(\w+)=(.*)$/.exec(linea);
      if (!m) continue;
      if (/TOKEN|CLAVE|SECRET|PASSWORD|USUARIO|CHAT_ID/.test(m[1]))
        assert.equal(m[2], '', `${m[1]} sin valor en ${ejemplo}`);
    }
  }
  const cuentas = JSON.parse(readFileSync(join(DESPLIEGUE, 'cuentas-publicadas.example.json'), 'utf8'));
  for (const c of cuentas.cuentas) {
    assert.equal(c.contrasena, '<generada>');
    assert.match(c.correo, /@ejemplo\.test$/);
  }
});

test('docker-compose.aws.yml y el override de Nginx solo usan variables, sin valores de secretos', () => {
  const compose = readFileSync(join(DESPLIEGUE, 'docker-compose.aws.yml'), 'utf8');
  assert.match(compose, /SMTP_USUARIO: \$\{SMTP_AWS_USUARIO\}/);
  assert.match(compose, /SMTP_CLAVE: \$\{SMTP_AWS_CLAVE\}/);
  assert.doesNotMatch(compose, /env_file/, 'no agrega archivos de variables propios');
  const override = readFileSync(join(DESPLIEGUE, 'nginx', 'web.ec2.conf.template'), 'utf8');
  assert.match(override, /^set_real_ip_from \$\{IP_PROXY_CONFIABLE\};$/m);
  assert.match(override, /^real_ip_header X-Forwarded-For;$/m);
  assert.match(override, /^real_ip_recursive on;$/m);
  assert.doesNotMatch(
    override,
    /CF-Connecting-IP/,
    'Cloudflare no hace de proxy: no se confía en su cabecera',
  );
});

/** Líneas de configuración sin comentarios ni líneas vacías, sin sangría. */
function lineasDeConfiguracion(texto) {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#'));
}

test('fase 8 (T158): el server del subdominio por barbería está acotado y preparado sin publicarse', () => {
  const override = readFileSync(join(DESPLIEGUE, 'nginx', 'web.ec2.conf.template'), 'utf8');
  // La expresión va entre comillas (lleva llaves), limita la etiqueta a 63 y usa el dominio ya escapado.
  assert.ok(
    override.includes(
      'server_name "~^(?![a-z0-9-]{64})(?<slug>[a-z0-9]+(-[a-z0-9]+)*)\\.${DOMINIO_PUBLICO_REGEX}$";',
    ),
    'server_name con la expresión del slug',
  );
  assert.match(override, /^\s*absolute_redirect off;\r?$/m, 'la redirección es relativa (detrás de Caddy)');
  assert.match(
    override,
    /location = \/ \{\s*add_header Cache-Control "no-cache";\s*return 302 \/b\/\$slug;\s*\}/,
  );
  for (const reservado of ['www', 'api', 'app', 'admin', 'plataforma', 'mail', 'correo', 'estado', 'cdn']) {
    assert.match(
      override,
      new RegExp(`\\b${reservado}\\.\\$\\{DOMINIO_PUBLICO\\}`),
      `reservado ${reservado}`,
    );
  }
  for (const reservado of ['static', 'assets', 'demo', 'panel']) {
    assert.match(
      override,
      new RegExp(`\\b${reservado}\\.\\$\\{DOMINIO_PUBLICO\\}`),
      `reservado ${reservado}`,
    );
  }
});

test('fase 8 (T158): la copia de web.conf.template en el server del subdominio no se desvía', () => {
  const web = readFileSync(join(PLATAFORMA, 'nginx', 'templates', 'web.conf.template'), 'utf8');
  const override = readFileSync(join(DESPLIEGUE, 'nginx', 'web.ec2.conf.template'), 'utf8');
  // El cuerpo del server de web.conf (sin `listen` ni la llave de cierre).
  const lineasWeb = lineasDeConfiguracion(web);
  const original = lineasWeb.slice(lineasWeb.indexOf('listen 8080;') + 1, lineasWeb.lastIndexOf('}'));
  const inicio = override.indexOf('# --- copia de web.conf.template: inicio ---');
  const fin = override.indexOf('# --- copia de web.conf.template: fin ---');
  assert.ok(inicio > 0 && fin > inicio, 'marcas de la copia');
  const copia = lineasDeConfiguracion(override.slice(inicio, fin));
  assert.ok(original.length > 30, 'se compara el server completo');
  assert.deepEqual(copia, original, 'actualizar la copia del subdominio en web.ec2.conf.template');
});

test('fase 8: Caddyfile.comodin.example es solo un ejemplo, sin token y con DNS-01 por variable', () => {
  const ejemplo = readFileSync(join(DESPLIEGUE, 'Caddyfile.comodin.example'), 'utf8');
  assert.match(ejemplo, /^# EJEMPLO, NO ACTIVO/);
  assert.match(ejemplo, /^\*\.ayacuchobarber\.shop \{\r?$/m);
  assert.match(
    ejemplo,
    /^\t\tdns cloudflare \{env\.CLOUDFLARE_API_TOKEN\}\r?$/m,
    'el token sale del entorno de la EC2',
  );
  // El Caddyfile activo sigue sin comodín ni DNS-01 (hoy, un solo dominio con HTTP-01).
  const activo = readFileSync(join(DESPLIEGUE, 'Caddyfile'), 'utf8');
  assert.doesNotMatch(activo, /\*\./);
  assert.doesNotMatch(activo, /dns cloudflare/);
  // Ningún script usa el ejemplo.
  for (const script of ['desplegar.sh', 'reiniciar-publicacion.sh']) {
    assert.doesNotMatch(readFileSync(join(DESPLIEGUE, script), 'utf8'), /comodin/);
  }
});

test('desplegar.sh y reiniciar-publicacion.sh nunca usan down ni borran otro volumen', () => {
  const desplegar = readFileSync(join(DESPLIEGUE, 'desplegar.sh'), 'utf8');
  const reiniciar = readFileSync(join(DESPLIEGUE, 'reiniciar-publicacion.sh'), 'utf8');
  for (const [nombre, texto] of [
    ['desplegar.sh', desplegar],
    ['reiniciar-publicacion.sh', reiniciar],
  ]) {
    const codigo = texto.replace(/^\s*#.*$/gm, '');
    assert.doesNotMatch(codigo, /\bdown\b/, `${nombre} no usa down`);
    assert.doesNotMatch(codigo, /volume prune|system prune/, `${nombre} no limpia volúmenes en bloque`);
  }
  assert.doesNotMatch(desplegar.replace(/^\s*#.*$/gm, ''), /volume rm/);
  // reiniciar-publicacion: exige la bandera, comprueba el proyecto y borra solo <proyecto>_datos-postgres.
  assert.match(reiniciar, /"\$\{1:-\}" != "--confirmar-borrado-de-la-demo"/);
  assert.match(reiniciar, /PROYECTO_ESPERADO/);
  const borrados = reiniciar.replace(/^\s*#.*$/gm, '').match(/volume rm .*/g) ?? [];
  assert.deepEqual(borrados, ['volume rm "$VOLUMEN"']);
  assert.match(reiniciar, /VOLUMEN="\$\{PROYECTO\}_datos-postgres"/);
  // desplegar.sh: comprueba que el .env existe sin leerlo (test -f / [ -f ]) y nunca lo muestra.
  assert.match(desplegar, /\[ ! -f "\$DESTINO\/\.env" \]/);
  assert.doesNotMatch(desplegar, /\b(cat|less|more|head|tail|source)\b[^\n]*\.env/);
});

/** La orden `rsync` de desplegar.sh, con las continuaciones de línea unidas. */
function lineaRsync() {
  const texto = readFileSync(join(DESPLIEGUE, 'desplegar.sh'), 'utf8').replace(/\\\r?\n\s*/g, ' ');
  const lineas = texto.split(/\r?\n/).filter((l) => /^\s*rsync\b/.test(l));
  assert.equal(lineas.length, 1, 'desplegar.sh tiene una sola orden rsync');
  return lineas[0].trim();
}

test('T145c: el rsync de desplegar.sh no borra ni toca backend/dist (lo crea root preparar-backend)', () => {
  const linea = lineaRsync();
  assert.match(linea, /--delete\b/);
  assert.doesNotMatch(linea, /--delete-excluded/, 'con --delete-excluded se borrarían también los excluidos');
  for (const excluido of ['.env', 'node_modules', '/backend/dist', 'docker-compose.aws.yml']) {
    assert.ok(linea.includes(`--exclude '${excluido}'`), `falta --exclude '${excluido}'`);
  }
});

test('T145c: con rsync real, backend/dist del destino sobrevive y lo demás se sincroniza', (t) => {
  if (spawnSync('rsync', ['--version']).status !== 0) return t.skip('sin rsync en este equipo');
  if (spawnSync('bash', ['--version']).status !== 0) return t.skip('sin bash en este equipo');
  const carpeta = mkdtempSync(join(tmpdir(), 'rsync-desplegar-'));
  const ORIGEN = join(carpeta, 'origen');
  const DESTINO = join(carpeta, 'destino');
  const dist = join(DESTINO, 'backend', 'dist');
  const escribir = (ruta, texto) => {
    mkdirSync(dirname(ruta), { recursive: true });
    writeFileSync(ruta, texto);
  };
  try {
    // Tamaños distintos: con igual tamaño y hora, la comprobación rápida de rsync no copiaría el archivo.
    escribir(join(ORIGEN, 'backend', 'src', 'main.ts'), 'version nueva');
    escribir(join(DESTINO, 'backend', 'src', 'main.ts'), 'viejo');
    escribir(join(DESTINO, 'backend', 'sobrante.txt'), 'se borra');
    escribir(join(DESTINO, '.env'), 'X=1');
    escribir(join(DESTINO, 'backend', 'node_modules', 'm.js'), '');
    // En la EC2 su dueño es root y borrarlo da el código 23. Aquí el dueño es el usuario de la prueba (rsync le
    // devolvería el permiso y lo borraría): la prueba detecta que rsync intenta borrarlo, que es la causa del fallo.
    escribir(join(dist, 'main.js'), 'build');
    const r = spawnSync('bash', ['-c', lineaRsync()], {
      encoding: 'utf8',
      env: { ...process.env, ORIGEN, DESTINO },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(join(dist, 'main.js'), 'utf8'), 'build', 'rsync no tocó backend/dist');
    assert.equal(readFileSync(join(DESTINO, 'backend', 'src', 'main.ts'), 'utf8'), 'version nueva');
    assert.ok(!existsSync(join(DESTINO, 'backend', 'sobrante.txt')), '--delete sigue borrando lo que sobra');
    assert.ok(
      existsSync(join(DESTINO, '.env')) && existsSync(join(DESTINO, 'backend', 'node_modules', 'm.js')),
    );
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

function hayDocker() {
  return spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8' }).status === 0;
}

test('docker compose config (con .env.example): solo Nginx atiende, todo en 127.0.0.1, sin puertos de base ni Redis', (t) => {
  if (!hayDocker()) return t.skip('sin Docker en este equipo');
  // Copia mínima en una carpeta temporal con el .env.example como .env: nunca se lee el .env del equipo.
  const carpeta = mkdtempSync(join(tmpdir(), 'compose-aws-'));
  try {
    for (const nombre of ['docker-compose.yml', 'nginx', 'despliegue-aws']) {
      cpSync(join(PLATAFORMA, nombre), join(carpeta, nombre), { recursive: true });
    }
    cpSync(join(PLATAFORMA, '.env.example'), join(carpeta, '.env'));
    const r = spawnSync(
      'docker',
      [
        'compose',
        '-f',
        'docker-compose.yml',
        '-f',
        'despliegue-aws/docker-compose.aws.yml',
        '--profile',
        'produccion',
        '--profile',
        'herramientas',
        'config',
        '--format',
        'json',
      ],
      { cwd: carpeta, encoding: 'utf8', env: { ...process.env, SMTP_AWS_USUARIO: 'x', SMTP_AWS_CLAVE: 'x' } },
    );
    assert.equal(r.status, 0, r.stderr);
    const servicios = JSON.parse(r.stdout).services;
    for (const [nombre, servicio] of Object.entries(servicios)) {
      for (const puerto of servicio.ports ?? []) {
        assert.equal(puerto.host_ip, '127.0.0.1', `${nombre} publica ${puerto.published} fuera de 127.0.0.1`);
      }
    }
    assert.deepEqual(
      (servicios.nginx.ports ?? []).map((p) => `${p.host_ip}:${p.published}:${p.target}`),
      ['127.0.0.1:8080:8080'],
    );
    assert.deepEqual(servicios.db.ports ?? [], []);
    assert.deepEqual(servicios.redis.ports ?? [], []);
    assert.ok(
      servicios.nginx.volumes.some(
        (v) => v.target === '/etc/nginx/templates/web.ec2.conf.template' && v.read_only,
      ),
      'Nginx monta el override de la EC2 en solo lectura',
    );
    // Ningún montaje dentro de otro montaje de carpeta: con la carpeta de solo lectura, Nginx no arranca (T148).
    const destinos = servicios.nginx.volumes.map((v) => v.target);
    for (const destino of destinos) {
      for (const otro of destinos) {
        assert.ok(!(otro !== destino && destino.startsWith(`${otro}/`)), `${destino} está dentro de ${otro}`);
      }
    }
    // Y siguen todas las plantillas del repositorio (si se agrega una, hay que montarla también).
    const plantillas = readdirSync(join(PLATAFORMA, 'nginx', 'templates')).filter((n) =>
      n.endsWith('.template'),
    );
    for (const nombre of plantillas) {
      assert.ok(
        destinos.includes(`/etc/nginx/templates/${nombre}`),
        `falta montar nginx/templates/${nombre}`,
      );
    }
    assert.ok(destinos.includes('/usr/share/nginx/html') && destinos.includes('/etc/nginx/nginx.conf'));
    assert.equal(servicios.nginx.environment.IP_PROXY_CONFIABLE, '172.28.0.1');
    // Fase 8: el dominio escapado corresponde al dominio publicado.
    const { DOMINIO_PUBLICO, DOMINIO_PUBLICO_REGEX } = servicios.nginx.environment;
    assert.equal(DOMINIO_PUBLICO, 'ayacuchobarber.shop');
    assert.equal(DOMINIO_PUBLICO_REGEX, DOMINIO_PUBLICO.replace(/\./g, '\\.'));
    for (const replica of ['backend-1', 'backend-2']) {
      const e = servicios[replica].environment;
      for (const v of ['CORS_ORIGIN', 'FRONTEND_BASE_URL', 'URL_PUBLICA']) {
        assert.equal(e[v], 'https://ayacuchobarber.shop', `${replica} ${v}`);
      }
      assert.equal(e.PAGOS_URL_RETORNO, 'https://ayacuchobarber.shop/app/suscripcion');
      // Solo Nginx es proxy de confianza para el backend (la IP real la resuelve Nginx).
      assert.equal(e.PROXIES_CONFIABLES, servicios.nginx.networks.plataforma.ipv4_address);
    }
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});

test(`caddy validate del Caddyfile con ${IMAGEN_CADDY}`, (t) => {
  if (!hayDocker()) return t.skip('sin Docker en este equipo');
  const r = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '--network',
      'none',
      '-v',
      `${DESPLIEGUE}:/etc/despliegue:ro`,
      IMAGEN_CADDY,
      'caddy',
      'validate',
      '--config',
      '/etc/despliegue/Caddyfile',
      '--adapter',
      'caddyfile',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(`${r.stdout}${r.stderr}`, /Valid configuration/);
});

test(`fase 8: la estructura de Caddyfile.comodin.example es válida con ${IMAGEN_CADDY} (tls internal en lugar de DNS-01)`, (t) => {
  if (!hayDocker()) return t.skip('sin Docker en este equipo');
  // El Caddy oficial no trae el plugin de Cloudflare: se valida el resto con el bloque tls cambiado por tls internal.
  const ejemplo = readFileSync(join(DESPLIEGUE, 'Caddyfile.comodin.example'), 'utf8');
  const sinPlugin = ejemplo.replace(/\ttls \{\r?\n\t\tdns cloudflare [^\r\n]*\r?\n\t\}/, '\ttls internal');
  assert.notEqual(sinPlugin, ejemplo, 'se reemplazó el bloque tls');
  const carpeta = mkdtempSync(join(tmpdir(), 'caddy-comodin-'));
  try {
    writeFileSync(join(carpeta, 'Caddyfile'), sinPlugin);
    const r = spawnSync(
      'docker',
      [
        'run',
        '--rm',
        '--network',
        'none',
        '-v',
        `${carpeta}:/etc/comodin:ro`,
        IMAGEN_CADDY,
        'caddy',
        'validate',
        '--config',
        '/etc/comodin/Caddyfile',
        '--adapter',
        'caddyfile',
      ],
      { encoding: 'utf8' },
    );
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /Valid configuration/);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});
