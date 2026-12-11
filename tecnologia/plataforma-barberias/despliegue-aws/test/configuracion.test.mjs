// T136b de 009 (US7, fase 7; sustituye a T136; ADR-037): la configuración de la EC2 no lleva secretos ni IPs públicas,
// solo Nginx atiende (y solo en 127.0.0.1), la base y Redis no publican puertos y el Caddyfile es válido.
// Las comprobaciones con Docker (`docker compose config` y `caddy validate`) se saltan solo si no hay Docker; en la CI
// (ubuntu-latest) siempre corren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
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
      if (/TOKEN|CLAVE|SECRET|PASSWORD|USUARIO/.test(m[1]))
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
