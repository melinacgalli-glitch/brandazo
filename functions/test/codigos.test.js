// Códigos promocionales (MAPA2027) con emuladores (auth, firestore, functions).
// Desde la raíz: firebase emulators:exec --only functions,firestore,auth --project demo-brandazo "node --test functions/test/codigos.test.js"
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const admin = require('firebase-admin');
const promo = require('../src/promo');
const P = 'demo-brandazo', BASE = `http://127.0.0.1:5001/${P}/southamerica-east1/cuenta/api/v1/cuenta`, AU = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
const post = (p, body, tok) => fetch(`${BASE}/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
const tok = async email => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Clave-segura-1', returnSecureToken: true }) })).json()).idToken;
const mk = (uid, email, v = true) => admin.auth().createUser({ uid, email, password: 'Clave-segura-1', emailVerified: v }).catch(() => {});
let db;
const DAY = 864e5;
before(async () => {
  admin.initializeApp({ projectId: P }); db = admin.firestore();
  await db.doc('promoCodes/MAPA2027').set({ code: 'MAPA2027', campaign: 'Ebook Tus objetivos para 2027', origin: 'Regalo Mapa 2027', plan: 'emprende', months: 12,
    redeemBy: admin.firestore.Timestamp.fromMillis(Date.parse('2027-02-01T02:59:59.999Z')), cap: null, status: 'activo', redeemed: 0 });
  await db.doc('promoCodes/VIEJO').set({ code: 'VIEJO', plan: 'emprende', months: 12, redeemBy: admin.firestore.Timestamp.fromMillis(Date.now() - DAY), status: 'activo', redeemed: 0 });
  await db.doc('promoCodes/PAUSA').set({ code: 'PAUSA', plan: 'emprende', months: 12, status: 'pausado', redeemed: 0 });
  await db.doc('promoCodes/CUPO1').set({ code: 'CUPO1', plan: 'emprende', months: 3, status: 'activo', cap: 1, redeemed: 1 });
  await db.doc('config/platform').set({ admins: ['admin@brandazo.test'] });
  for (const [u, e] of [['p-new', 'nueva@promo.test'], ['p-old', 'vieja@promo.test'], ['p-paid', 'paga@promo.test'], ['p-adm', 'admin@brandazo.test'], ['p-man', 'manual@promo.test'], ['p-bad', 'mal@promo.test'], ['p-cont', 'contenido@promo.test']]) await mk(u, e);
});
after(async () => { await admin.app().delete(); });

test('vencimiento: fin del día, 12 meses después (en Córdoba)', () => {
  const end = promo.endAfterMonths(Date.parse('2026-12-15T15:00:00Z'), 12);
  assert.strictEqual(new Date(end).toISOString(), '2027-12-16T02:59:59.999Z'); // 15/12/2027 23:59:59 en Córdoba
  const feb = promo.endAfterMonths(Date.parse('2027-01-31T15:00:00Z'), 1);
  assert.strictEqual(new Date(feb).toISOString(), '2027-03-01T02:59:59.999Z'); // 31/01 + 1 mes → 28/02
  const P2 = require('../src/plans');
  assert.strictEqual(P2.effectivePlan({ plan: 'emprende', planStatus: 'regalo', planEndsAt: end }, end - 1).key, 'emprende');
  const after1 = P2.effectivePlan({ plan: 'emprende', planStatus: 'regalo', planEndsAt: end }, end + 1);
  assert.strictEqual(after1.key, 'gratis'); assert.strictEqual(after1.status, 'regalo-vencido');
});

test('codigo-ver: dice qué da sin canjear; rechaza inexistente, vencido y pausado', async () => {
  const r = await post('codigo-ver', { code: ' mapa2027 ' }); assert.strictEqual(r.status, 200);
  const j = await r.json(); assert.strictEqual(j.code, 'MAPA2027'); assert.strictEqual(j.planName, 'Emprendé'); assert.strictEqual(j.months, 12); assert.strictEqual(j.origin, 'Regalo Mapa 2027');
  assert.strictEqual((await post('codigo-ver', { code: 'NOEXISTE' })).status, 404);
  const v = await post('codigo-ver', { code: 'viejo' }); assert.strictEqual(v.status, 410); assert.strictEqual((await v.json()).error.message, 'Este código ya venció.');
  assert.strictEqual((await post('codigo-ver', { code: 'PAUSA' })).status, 409);
  assert.strictEqual((await post('codigo-ver', { code: 'CUPO1' })).status, 409);
  assert.strictEqual((await db.doc('promoCodes/MAPA2027').get()).data().redeemed, 0);
});

test('cuenta nueva desde el link: Emprendé 12 meses, etiqueta de origen, sin prueba de 14 días', async () => {
  const t = await tok('nueva@promo.test');
  const r = await post('empresa', { name: 'Marca Nueva', code: 'mapa2027', via: 'link' }, t); assert.strictEqual(r.status, 201, await r.clone().text());
  const j = await r.json(); assert.strictEqual(j.plan, 'emprende'); assert.strictEqual(j.planStatus, 'regalo'); assert.strictEqual(j.trialEndsAtMs, null); assert.ok(!j.promoError);
  const d = (await db.doc(`tenants/${j.tenantId}`).get()).data();
  assert.strictEqual(d.plan, 'emprende'); assert.strictEqual(d.planStatus, 'regalo'); assert.strictEqual(d.trialEndsAt, undefined);
  assert.strictEqual(d.promo.origin, 'Regalo Mapa 2027'); assert.strictEqual(d.promo.code, 'MAPA2027'); assert.strictEqual(d.promo.via, 'link');
  const days = (d.planEndsAt.toMillis() - d.promo.redeemedAt.toMillis()) / DAY; assert.ok(days > 364 && days < 367, String(days));
  assert.strictEqual((await db.doc('promoCodes/MAPA2027').get()).data().redeemed, 1);
  assert.ok((await db.doc('promoRedemptions/MAPA2027__p-new').get()).exists);
  // Segundo canje en la misma cuenta: rechazado
  const again = await post('codigo', { tenantId: j.tenantId, code: 'MAPA2027' }, t);
  assert.strictEqual(again.status, 409); assert.strictEqual((await again.json()).error.message, 'Esta cuenta ya usó este código.');
});

test('código que no sirve al crear la empresa: se crea igual con la prueba y avisa', async () => {
  const r = await post('empresa', { name: 'Marca Mal', code: 'VIEJO' }, await tok('mal@promo.test')); assert.strictEqual(r.status, 201);
  const j = await r.json(); assert.strictEqual(j.planStatus, 'prueba'); assert.strictEqual(j.promoError, 'Este código ya venció.');
});

test('cuenta existente: lo carga en Configuración › Plan (Dueño/Admin); no se suma con otra promo ni con plan pago', async () => {
  const T = db.doc('tenants/vieja-co');
  await T.set({ name: 'Vieja Co', ownerUid: 'p-old', plan: 'equipo', planStatus: 'prueba', trialEndsAt: admin.firestore.Timestamp.fromMillis(Date.now() + 5 * DAY) });
  await T.collection('members').doc('p-old').set({ uid: 'p-old', email: 'vieja@promo.test', role: 'Dueño' });
  await T.collection('members').doc('p-cont').set({ uid: 'p-cont', email: 'contenido@promo.test', role: 'Contenido' });
  assert.strictEqual((await post('codigo', { tenantId: 'vieja-co', code: 'MAPA2027' })).status, 401);
  assert.strictEqual((await post('codigo', { tenantId: 'vieja-co', code: 'MAPA2027' }, await tok('contenido@promo.test'))).status, 403);
  const t = await tok('vieja@promo.test');
  assert.strictEqual((await post('codigo', { tenantId: 'vieja-co', code: 'VIEJO' }, t)).status, 410);
  const r = await post('codigo', { tenantId: 'vieja-co', code: 'MAPA2027' }, t); assert.strictEqual(r.status, 200, await r.clone().text());
  const d = (await T.get()).data(); assert.strictEqual(d.plan, 'emprende'); assert.strictEqual(d.planStatus, 'regalo'); assert.strictEqual(d.trialEndsAt, undefined);
  // Plan pago: no
  const Paid = db.doc('tenants/paga-co');
  await Paid.set({ name: 'Paga Co', ownerUid: 'p-paid', plan: 'equipo', planStatus: 'activo' });
  await Paid.collection('members').doc('p-paid').set({ uid: 'p-paid', email: 'paga@promo.test', role: 'Dueño' });
  const rp = await post('codigo', { tenantId: 'paga-co', code: 'MAPA2027' }, await tok('paga@promo.test'));
  assert.strictEqual(rp.status, 409); assert.match((await rp.json()).error.message, /ya tiene el plan Equipo/);
  assert.strictEqual((await Paid.get()).data().planStatus, 'activo');
});

test('administración: aplica el código buscando la cuenta por mail', async () => {
  const T = db.doc('tenants/manual-co');
  await T.set({ name: 'Manual Co', ownerUid: 'p-man', plan: 'gratis', planStatus: 'activo' });
  await T.collection('members').doc('p-man').set({ uid: 'p-man', email: 'manual@promo.test', role: 'Dueño' });
  assert.strictEqual((await post('codigo-admin', { email: 'manual@promo.test', code: 'MAPA2027' }, await tok('vieja@promo.test'))).status, 403);
  const a = await tok('admin@brandazo.test');
  assert.strictEqual((await post('codigo-admin', { email: 'nadie@promo.test', code: 'MAPA2027' }, a)).status, 404);
  const r = await post('codigo-admin', { email: 'Manual@Promo.test', code: 'MAPA2027' }, a); assert.strictEqual(r.status, 200, await r.clone().text());
  const j = await r.json(); assert.strictEqual(j.tenantName, 'Manual Co');
  const d = (await T.get()).data(); assert.strictEqual(d.promo.via, 'admin'); assert.strictEqual(d.plan, 'emprende');
  const audit = (await T.collection('audit').get()).docs.map(x => x.data()); assert.ok(audit.some(x => x.action === 'codigo-canjeado' && x.by === 'plataforma'));
});

test('una persona no lo usa en dos empresas', async () => {
  const T = db.doc('tenants/nueva-2');
  await T.set({ name: 'Nueva 2', ownerUid: 'p-new', plan: 'gratis', planStatus: 'activo' });
  await T.collection('members').doc('p-new').set({ uid: 'p-new', email: 'nueva@promo.test', role: 'Dueño' });
  const r = await post('codigo', { tenantId: 'nueva-2', code: 'MAPA2027' }, await tok('nueva@promo.test'));
  assert.strictEqual(r.status, 409); assert.match((await r.json()).error.message, /otra empresa/);
});

test('administración de códigos: alta, cambio, validaciones y solo para la administración', async () => {
  const a = await tok('admin@brandazo.test');
  assert.strictEqual((await post('codigos-lista', {}, await tok('vieja@promo.test'))).status, 403);
  const bad = await post('codigos-guardar', { isNew: true, code: 'Ñ!', plan: 'emprende', months: 3 }, a); assert.strictEqual(bad.status, 400);
  assert.strictEqual((await post('codigos-guardar', { isNew: true, code: 'X1X', plan: 'gratis', months: 3 }, a)).status, 400);
  assert.strictEqual((await post('codigos-guardar', { isNew: true, code: 'X1X', plan: 'emprende', months: 0 }, a)).status, 400);
  const ok = await post('codigos-guardar', { isNew: true, code: ' verano27 ', plan: 'equipo', months: 3, redeemBy: '2027-03-31', cap: 50, campaign: 'Verano', origin: '<b>Promo verano</b>' }, a);
  assert.strictEqual(ok.status, 200, await ok.clone().text());
  const c = (await db.doc('promoCodes/VERANO27').get()).data();
  assert.strictEqual(c.plan, 'equipo'); assert.strictEqual(c.months, 3); assert.strictEqual(c.cap, 50); assert.strictEqual(c.status, 'activo'); assert.strictEqual(c.redeemed, 0);
  assert.strictEqual(c.origin, 'bPromo verano/b'); assert.strictEqual(c.redeemBy.toDate().toISOString(), '2027-04-01T02:59:59.999Z'); assert.strictEqual(c.createdBy, 'admin@brandazo.test');
  assert.strictEqual((await post('codigos-guardar', { isNew: true, code: 'VERANO27', plan: 'equipo', months: 3 }, a)).status, 409);
  // Pausar sin tocar el contador; cupo menor que los canjes: no
  await db.doc('promoCodes/VERANO27').update({ redeemed: 4 });
  assert.strictEqual((await post('codigos-guardar', { code: 'VERANO27', plan: 'equipo', months: 3, cap: 2 }, a)).status, 400);
  assert.strictEqual((await post('codigos-guardar', { code: 'VERANO27', plan: 'equipo', months: 6, cap: '', status: 'pausado', campaign: 'Verano' }, a)).status, 200);
  const c2 = (await db.doc('promoCodes/VERANO27').get()).data(); assert.strictEqual(c2.status, 'pausado'); assert.strictEqual(c2.redeemed, 4); assert.strictEqual(c2.cap, null); assert.strictEqual(c2.months, 6);
  assert.strictEqual((await post('codigo-ver', { code: 'VERANO27' })).status, 409);
  const l = await (await post('codigos-lista', {}, a)).json();
  const v = l.codes.find(x => x.code === 'VERANO27'); assert.strictEqual(v.state, 'pausado'); assert.strictEqual(v.redeemed, 4);
  assert.strictEqual(l.codes.find(x => x.code === 'VIEJO').state, 'vencido'); assert.strictEqual(l.codes.find(x => x.code === 'CUPO1').state, 'agotado');
});

test('reporte por código: cada canje con la empresa, cómo llegó y en qué está hoy', async () => {
  const a = await tok('admin@brandazo.test');
  assert.strictEqual((await post('codigos-reporte', { code: 'MAPA2027' }, await tok('vieja@promo.test'))).status, 403);
  // Una de las cuentas pasó a pagar
  await db.doc('tenants/manual-co').update({ planStatus: 'activo', plan: 'equipo' });
  const r = await post('codigos-reporte', { code: 'mapa2027' }, a); assert.strictEqual(r.status, 200, await r.clone().text());
  const j = await r.json();
  assert.strictEqual(j.totals.total, 3); assert.strictEqual(j.totals.pagan, 1); assert.strictEqual(j.totals.vigentes, 2);
  assert.strictEqual(j.totals.porLink, 1); assert.strictEqual(j.totals.porCodigo, 1); assert.strictEqual(j.totals.porAdmin, 1);
  const m = j.rows.find(x => x.tenantId === 'manual-co'); assert.strictEqual(m.now, 'Paga el plan Equipo'); assert.strictEqual(m.email, 'manual@promo.test');
  assert.ok(j.rows.find(x => x.tenantId === 'vieja-co').daysLeft > 360);
  assert.strictEqual((await post('codigos-reporte', { code: 'NOEXISTE' }, a)).status, 404);
});

test('avisos de vencimiento: 15 y 3 días antes, al Dueño, una sola vez cada uno', async () => {
  const sent = []; const fetch = async (url, o) => { const b = JSON.parse(o.body); if (b.to[0] === 'aviso@promo.test') sent.push(b); // las otras cuentas del test también tienen el regalo
 return { ok: true, status: 200, json: async () => ({ id: 'm' + sent.length }) }; };
  const T = db.doc('tenants/aviso-co'), end = Date.parse('2027-12-16T02:59:59.999Z'); // vence el 15/12/2027 (fin del día en Córdoba)
  await T.set({ name: 'Aviso Co', ownerUid: 'p-av', plan: 'emprende', planStatus: 'regalo', planEndsAt: admin.firestore.Timestamp.fromMillis(end),
    promo: { code: 'MAPA2027', origin: 'Regalo Mapa 2027', plan: 'emprende', months: 12 } });
  await T.collection('members').doc('p-av').set({ uid: 'p-av', email: 'aviso@promo.test', name: 'Ana Pérez', role: 'Dueño' });
  await T.collection('members').doc('p-x').set({ uid: 'p-x', email: 'otra@promo.test', name: 'Otra', role: 'Contenido' });
  const run = iso => promo.sendExpiryAlerts({ db, Timestamp: admin.firestore.Timestamp, fetch, now: () => Date.parse(iso), resend: { apiKey: 're_test', from: 'Brandazo <avisos@brandazo.com.ar>' } });
  const mine = r => r.filter(x => x.tid === 'aviso-co');
  assert.deepStrictEqual(mine(await run('2026-11-29T13:23:00Z')), []); // 17 días antes: nada (es el año anterior al vencimiento real del test)
  assert.deepStrictEqual(mine(await run('2027-11-30T13:23:00Z')), []); // 16 días: todavía no
  let r = mine(await run('2027-12-01T13:23:00Z')); assert.strictEqual(r[0].which, 'd15'); assert.strictEqual(r[0].sent, 'aviso@promo.test');
  assert.strictEqual(sent.length, 1); assert.strictEqual(sent[0].to[0], 'aviso@promo.test'); assert.strictEqual(sent[0].subject, 'Tu regalo Emprendé termina en 15 días');
  assert.match(sent[0].html, /15\/12\/2027/); assert.match(sent[0].html, /Hola Ana/); assert.match(sent[0].html, /config\/plan/);
  r = mine(await run('2027-12-02T13:23:00Z')); assert.strictEqual(r[0].skipped, 'ya enviado'); assert.strictEqual(sent.length, 1);
  r = mine(await run('2027-12-13T13:23:00Z')); assert.strictEqual(r[0].which, 'd3'); assert.strictEqual(sent.length, 2); assert.strictEqual(sent[1].subject, 'Tu regalo Emprendé termina en 3 días');
  await run('2027-12-14T13:23:00Z'); assert.strictEqual(sent.length, 2);
  assert.deepStrictEqual(mine(await run('2027-12-16T13:23:00Z')), []); // ya venció: no avisa
  // Si pasó a pagar, no se le avisa
  await T.update({ planStatus: 'activo' }); await T.collection('planAlerts').doc('promo-MAPA2027-d3').delete();
  assert.deepStrictEqual(mine(await run('2027-12-13T13:23:00Z')), []);
  const log = (await T.collection('planAlerts').doc('promo-MAPA2027-d15').get()).data(); assert.strictEqual(log.kind, 'regalo-d15'); assert.strictEqual(log.to, 'aviso@promo.test');
  // Sin el envío configurado no se marca como enviado
  await T.update({ planStatus: 'regalo' });
  const nc = mine(await promo.sendExpiryAlerts({ db, Timestamp: admin.firestore.Timestamp, fetch, now: () => Date.parse('2027-12-13T13:23:00Z'), resend: {} }));
  assert.strictEqual(nc[0].skipped, 'falta configurar el envío'); assert.ok(!(await T.collection('planAlerts').doc('promo-MAPA2027-d3').get()).exists);
});
