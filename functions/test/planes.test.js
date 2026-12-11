// Planes (etapa 2): plan vigente, prueba de 14 días y mes de Córdoba. Sin emuladores: node --test functions/test/planes.test.js
const { test } = require('node:test'); const assert = require('node:assert');
const P = require('../src/plans');
const NOW = Date.parse('2026-12-11T15:00:00-03:00'), ts = ms => ({ toMillis: () => ms });
test('prueba vigente: plan Equipo hasta el vencimiento', () => {
  const p = P.effectivePlan({ plan: 'equipo', planStatus: 'prueba', trialEndsAt: ts(NOW + 864e5) }, NOW);
  assert.strictEqual(p.key, 'equipo'); assert.strictEqual(p.limits.users, 5);
});
test('prueba vencida: pasa a Gratis', () => {
  const p = P.effectivePlan({ plan: 'equipo', planStatus: 'prueba', trialEndsAt: ts(NOW - 1) }, NOW);
  assert.strictEqual(p.key, 'gratis'); assert.strictEqual(p.status, 'prueba-vencida'); assert.strictEqual(p.limits.mailsMonth, 0);
});
test('cortesía y activo respetan el plan; sin plan es Gratis; plan desconocido es Gratis', () => {
  assert.strictEqual(P.effectivePlan({ plan: 'pro', planStatus: 'cortesia' }, NOW).key, 'pro');
  assert.strictEqual(P.effectivePlan({ plan: 'emprende', planStatus: 'activo' }, NOW).limits.automations, 1);
  assert.strictEqual(P.effectivePlan({}, NOW).key, 'gratis');
  assert.strictEqual(P.effectivePlan({ plan: 'agencia', planStatus: 'activo' }, NOW).key, 'gratis');
});
test('el mes empieza a las 0 h de Córdoba', () => {
  assert.strictEqual(P.monthStartMs(NOW), Date.parse('2026-12-01T00:00:00-03:00'));
  assert.strictEqual(P.monthStartMs(Date.parse('2027-01-01T01:00:00-03:00')), Date.parse('2027-01-01T00:00:00-03:00'));
  assert.strictEqual(P.monthStartMs(Date.parse('2026-12-31T23:30:00-03:00')), Date.parse('2026-12-01T00:00:00-03:00'));
});
test('la tabla del navegador es igual a la del servidor', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../public/js/33-limites.js'), 'utf8');
  const BZ_INF = 1e9; const lim = new Function('BZ_INF', src.match(/const BZ_LIM=(\{[\s\S]*?\}\});/)[0].replace('const BZ_LIM=', 'return ').replace(/;$/, ''))(BZ_INF);
  assert.deepStrictEqual(lim, P.LIMITS);
});
