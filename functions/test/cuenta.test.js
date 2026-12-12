// Mails de cuenta con la marca Brandazo, con emuladores (auth, firestore, functions) y Resend simulado (puerto 5999).
// Desde la raíz: firebase emulators:exec --only functions,firestore,auth --project demo-brandazo "node --test functions/test/cuenta.test.js"
const { test, before, after } = require('node:test');
const assert = require('node:assert'); const http = require('node:http');
const admin = require('firebase-admin'); const { mock, calls } = require('./simulador');
const P = 'demo-brandazo', BASE = `http://127.0.0.1:5001/${P}/southamerica-east1/cuenta/api/v1/cuenta`, AU = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;
let server; const mails = () => calls.filter(c => c.p === '/resend').map(c => JSON.parse(c.body));
const post = (p, body, tok) => fetch(`${BASE}/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
before(async () => { server = http.createServer(mock); await new Promise(r => server.listen(5999, '127.0.0.1', r)); admin.initializeApp({ projectId: P });
  await admin.auth().createUser({ uid: 'u1', email: 'melina@cafelito.test', password: 'Vieja-clave-1' }).catch(() => {}); });
after(async () => { server.close(); await admin.app().delete(); });

test('recuperar: mail de Brandazo con enlace a nuestras pantallas, y el código funciona', async () => {
  const r = await post('recuperar', { email: 'Melina@Cafelito.test' }); assert.strictEqual(r.status, 200); assert.deepStrictEqual(await r.json(), { ok: true });
  const m = mails().pop(); assert.deepStrictEqual(m.to, ['melina@cafelito.test']); assert.strictEqual(m.from, 'Brandazo <avisos@brandazo.com.ar>');
  assert.strictEqual(m.subject, 'Creá una contraseña nueva para Brandazo'); assert.match(m.html, /<span style="color:#FF2D87">\/<\/span>brandazo/);
  const link = m.html.match(/href="(https:\/\/www\.brandazo\.com\.ar\/accion\?[^"]+)"/)[1].replace(/&amp;/g, '&'); const u = new URL(link);
  assert.strictEqual(u.searchParams.get('mode'), 'resetPassword');
  const rp = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: u.searchParams.get('oobCode'), newPassword: 'Nueva-clave-2' }) })).json();
  assert.strictEqual(rp.email, 'melina@cafelito.test', JSON.stringify(rp));
});
test('recuperar: un email que no existe responde igual y no manda nada', async () => {
  const n = mails().length; const r = await post('recuperar', { email: 'nadie@ningun.test' }); assert.deepStrictEqual(await r.json(), { ok: true }); assert.strictEqual(mails().length, n);
  assert.strictEqual((await post('recuperar', { email: 'no-es-email' })).status, 400);
});
test('límite: más de 3 por hora para el mismo email', async () => {
  await post('recuperar', { email: 'melina@cafelito.test' }); await post('recuperar', { email: 'melina@cafelito.test' });
  const r = await post('recuperar', { email: 'melina@cafelito.test' }); assert.strictEqual(r.status, 429);
});
test('verificar: necesita sesión y manda el mail de confirmación', async () => {
  assert.strictEqual((await post('verificar', {})).status, 401);
  await admin.auth().createUser({ uid: 'u2', email: 'nueva@cafelito.test', password: 'Clave-segura-1' }).catch(() => {});
  const s = await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'nueva@cafelito.test', password: 'Clave-segura-1', returnSecureToken: true }) })).json();
  const r = await post('verificar', {}, s.idToken); assert.strictEqual(r.status, 200);
  const m = mails().pop(); assert.strictEqual(m.subject, 'Confirmá tu email para entrar a Brandazo'); assert.match(m.html, /\/accion\?mode=verifyEmail&amp;oobCode=/);
});
test('invitar: solo Dueño o Admin, con el límite de usuarios del plan (contando pendientes)', async () => {
  const db = admin.firestore(), T = db.doc('tenants/inv-co');
  await T.set({ name: 'Inv Co', ownerUid: 'u1', plan: 'emprende', planStatus: 'activo' });
  await T.collection('members').doc('u1').set({ uid: 'u1', email: 'melina@cafelito.test', role: 'Dueño' });
  await T.collection('members').doc('u2').set({ uid: 'u2', email: 'nueva@cafelito.test', role: 'Contenido' });
  const tok = async (email, pw) => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw, returnSecureToken: true }) })).json()).idToken;
  await admin.auth().updateUser('u1', { password: 'Clave-dueno-1' });
  const owner = await tok('melina@cafelito.test', 'Clave-dueno-1'), cont = await tok('nueva@cafelito.test', 'Clave-segura-1');
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'a@x.test', role: 'Ventas' }] })).status, 401);
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'a@x.test', role: 'Ventas' }] }, cont)).status, 403);
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'a@x.test', role: 'Dueño' }] }, owner)).status, 422);
  // Emprendé: 2 usuarios y ya son 2
  const full = await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'a@x.test', role: 'Ventas' }] }, owner);
  assert.strictEqual(full.status, 403); assert.strictEqual((await full.json()).error.code, 'PLAN_LIMIT');
  await T.update({ plan: 'equipo' }); // 5 usuarios
  const ok = await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'A@x.test', role: 'Ventas' }, { email: 'b@x.test', role: 'Contenido' }] }, owner);
  assert.strictEqual(ok.status, 201, await ok.clone().text());
  const inv = await db.doc('invites/a@x.test__inv-co').get(); assert.strictEqual(inv.data().role, 'Ventas'); assert.strictEqual(inv.data().invitedBy, 'u1');
  // 2 + 2 pendientes = 4; dos más pasan el límite de 5
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'c@x.test', role: 'Ventas' }, { email: 'd@x.test', role: 'Ventas' }] }, owner)).status, 403);
  // Re-invitar a alguien pendiente (para cambiar el rol) no suma
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'a@x.test', role: 'Atención' }, { email: 'c@x.test', role: 'Ventas' }] }, owner)).status, 201);
  assert.strictEqual((await db.doc('invites/a@x.test__inv-co').get()).data().role, 'Atención');
  assert.strictEqual((await post('invitar', { tenantId: 'inv-co', invites: [{ email: 'nueva@cafelito.test', role: 'Ventas' }] }, owner)).status, 409);
});

test('unirse: el servidor acepta la invitación una sola vez (quien fue quitado no vuelve a entrar)', async () => {
  const db = admin.firestore(), T = db.doc('tenants/join-co');
  await T.set({ name: 'Join Co', ownerUid: 'u1', plan: 'equipo', planStatus: 'activo' });
  await T.collection('members').doc('u1').set({ uid: 'u1', email: 'melina@cafelito.test', role: 'Dueño' });
  await admin.auth().createUser({ uid: 'u-j', email: 'joven@cafelito.test', password: 'Clave-segura-1', emailVerified: true }).catch(() => {});
  await admin.auth().createUser({ uid: 'u-nv', email: 'nover@cafelito.test', password: 'Clave-segura-1', emailVerified: false }).catch(() => {});
  const tok = async email => (await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Clave-segura-1', returnSecureToken: true }) })).json()).idToken;
  await db.doc('invites/joven@cafelito.test__join-co').set({ email: 'joven@cafelito.test', tenantId: 'join-co', tenantName: 'Join Co', role: 'Admin', invitedBy: 'u1', invitedByName: 'Melina' });
  await db.doc('invites/nover@cafelito.test__join-co').set({ email: 'nover@cafelito.test', tenantId: 'join-co', tenantName: 'Join Co', role: 'Ventas', invitedBy: 'u1' });
  assert.strictEqual((await post('unirse', {})).status, 401);
  assert.strictEqual((await post('unirse', {}, await tok('nover@cafelito.test'))).status, 403);
  const t = await tok('joven@cafelito.test');
  const r = await post('unirse', {}, t); assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).joined, 1);
  const m = await T.collection('members').doc('u-j').get(); assert.strictEqual(m.data().role, 'Admin'); assert.strictEqual(m.data().email, 'joven@cafelito.test');
  assert.strictEqual((await db.doc('invites/joven@cafelito.test__join-co').get()).exists, false, 'la invitación se borra al usarla');
  // La Dueña la quita: volver a llamar no la agrega
  await T.collection('members').doc('u-j').delete();
  const r2 = await post('unirse', {}, t); assert.strictEqual((await r2.json()).joined, 0);
  assert.strictEqual((await T.collection('members').doc('u-j').get()).exists, false);
});

