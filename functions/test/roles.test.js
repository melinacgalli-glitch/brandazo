// Roles y permisos (11/12/2026). Sin emuladores: node --test functions/test/roles.test.js
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const R = require('../src/roles');
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const grab = (src, name) => new Function(`return ${src.match(new RegExp(`const ${name}=(\\{[\\s\\S]*?\\n\\});`))[1]};`)();

test('la tabla de permisos y de partes del navegador es igual a la del servidor', () => {
  const src = read('public/js/1-base.js');
  assert.deepStrictEqual(grab(src, 'BZ_CAN'), R.CAN);
  assert.deepStrictEqual(grab(src, 'BZ_PARTS'), R.PARTS);
  assert.deepStrictEqual(new Function(`return ${src.match(/const ROLES=(\[[^\]]*\]);/)[1]}`)(), R.ROLES);
});
test('las reglas de Firestore escriben cada parte con los mismos roles', () => {
  const rules = read('firestore.rules'), fn = rules.slice(rules.indexOf('function stateWriters(p)'), rules.indexOf('}', rules.indexOf('function stateWriters(p)')));
  const writers = new Function('p', fn.replace('function stateWriters(p) {', '').replace(/\bin \[/g, 'IN [').replace(/(p) IN (\[[^\]]*\])/g, '$2.includes($1)').replace(/\n\s*/g, ' '));
  for (const id of [...Object.keys(R.PARTS), 'm_otraCosa']) for (const role of R.ROLES)
    assert.strictEqual(writers(id).includes(role), R.canWritePart(role, id), `${role} en ${id}`);
});
test('pedidos al servidor según el rol', () => {
  const d = (kind, role, extra) => R.kindDenied({ kind, ...(extra || {}) }, role);
  assert.ok(d('contact', 'Contenido')); assert.strictEqual(d('contact', 'Marketing'), '');
  assert.ok(d('order', 'Marketing')); assert.strictEqual(d('order', 'Atención'), '');
  assert.ok(d('order-status', 'Atención')); assert.strictEqual(d('order-status', 'Ventas'), '');
  assert.strictEqual(d('mail-send', 'Marketing'), ''); assert.ok(d('mail-send', 'Ventas')); assert.strictEqual(d('mail-test', 'Ventas'), '');
  assert.ok(d('mail-test', 'Atención')); assert.ok(d('mail-audience', 'Contenido'));
  assert.ok(d('auto-save', 'Marketing')); assert.strictEqual(d('auto-test', 'Marketing'), ''); assert.ok(d('auto-test', 'Ventas'));
  assert.ok(d('cw-reserve', 'Ventas', { mode: 'bloqueo' })); assert.strictEqual(d('cw-reserve', 'Ventas'), ''); assert.ok(d('cw-move', 'Marketing'));
  assert.ok(d('algo-nuevo', 'Contenido')); assert.ok(d('order', 'Rol inventado'));
});
test('la huella de aprobación de la app y la del script de migración son iguales', () => {
  const src = read('public/js/35-roles.js'), fnSrc = src.slice(src.indexOf('function apHash(c){'), src.indexOf('\nconst AP_DEC'));
  const app = new Function(fnSrc + '; return apHash;')(), mig = require('../../scripts/roles-migracion.js').apHash;
  const c = { title: 'Reel de café', channel: 'Instagram', brand: 'Cafelito', format: 'Reel', copy: 'Hola ✨\nchau', hashtags: '#cafe', cta: 'Vení', files: [{ path: 'a/b.mp4', t: 'video' }] };
  assert.strictEqual(app(c), mig(c));
  assert.strictEqual(app({ ...c, date: '2027-01-01', time: '10:00', owner: 'Otra', status: 'Publicado' }), app(c), 'fecha, hora, responsable y estado no cambian la huella');
  for (const k of ['title', 'copy', 'hashtags', 'cta', 'channel', 'brand', 'format']) assert.notStrictEqual(app({ ...c, [k]: c[k] + 'x' }), app(c), k);
  assert.notStrictEqual(app({ ...c, files: [] }), app(c), 'archivos');
});
