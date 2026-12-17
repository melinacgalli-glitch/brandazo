// Pedidos de la tienda (Cafelito Cakes), contra los emuladores de Functions y Firestore.
// Desde la raíz: firebase emulators:exec --only functions,firestore --project demo-brandazo "node --test functions/test/pedidos.test.js"
const { test, before } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const admin = require('firebase-admin');
const { sign } = require('../src/sign');
const KEYS = JSON.parse(fs.readFileSync(path.join(__dirname, '../.secret.local'), 'utf8').split('\n').find(l => l.startsWith('INTEGRATION_KEYS=')).replace(/^INTEGRATION_KEYS=/, '').replace(/^'|'$/g, '').trim());
const KEY_ID = 'cafelito-web-test', { secret: SECRET, tenantId: TID } = KEYS[KEY_ID];
const URL_ = 'http://127.0.0.1:5001/demo-brandazo/southamerica-east1/api/api/v1/integrations/cafelito/shop-orders';
let db; const T = () => `tenants/${TID}`;
async function send(body, { idem = body.eventId, secret = SECRET, raw } = {}) {
  const b = Buffer.from(raw || JSON.stringify(body)), ts = Math.floor(Date.now() / 1000);
  const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Brandazo-Key-Id': KEY_ID, 'X-Brandazo-Timestamp': String(ts), 'X-Brandazo-Signature': sign(secret, ts, b), 'Idempotency-Key': idem }, body: b });
  return { status: r.status, body: await r.json() };
}
const order = (id, status, extra = {}) => ({
  schemaVersion: '1.0', eventId: `${id}:${status}`, orderId: id, status, statusAt: extra.statusAt || '2026-11-20T15:00:00-03:00',
  ...(status === 'paid' ? { paidAt: '2026-11-20T15:00:00-03:00' } : {}), createdAt: '2026-11-20T14:50:00-03:00', currency: 'ARS',
  totalMinor: 4500000, items: [{ sku: 'TOR-CHOCO-20', name: 'Torta de chocolate', variant: '20 porciones', quantity: 1, unitPriceMinor: 4500000 }],
  pickup: { date: '2026-11-25', place: 'Cafelito Coffee House' }, customer: { name: 'Lucía Pérez', phone: '351 15 555-0199', email: 'lucia@example.com' },
  payment: { provider: 'mercadopago', paymentId: '123456789', method: 'credit_card' },
  attribution: { utmSource: 'instagram', utmMedium: 'paid_social', utmCampaign: 'Dia-de-la-Madre' }, consent: { marketing: true, text: 'Quiero recibir novedades' }, ...extra
});
before(() => { admin.initializeApp({ projectId: 'demo-brandazo' }); db = admin.firestore(); });

test('un pedido pagado se guarda con su mes de pago, campaña y el cliente como contacto', async () => {
  const r = await send(order('P-1001', 'paid')); assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  assert.strictEqual(r.body.contact.match, 'new'); assert.deepStrictEqual(r.body.order, { status: 'paid', counted: true, units: [{ unit: 'Cafelito Cakes', amountMinor: 4500000 }] });
  const o = (await db.doc(`${T()}/orders/P-1001`).get()).data();
  assert.strictEqual(o.paidMonth, '2026-11'); assert.strictEqual(o.utmCampaign, 'dia-de-la-madre'); assert.strictEqual(o.brand, 'Cafelito Cakes'); assert.strictEqual(o.totalMinor, 4500000);
  const c = (await db.doc(`${T()}/contacts/${o.contactId}`).get()).data();
  assert.strictEqual(c.orderCount, 1); assert.strictEqual(c.orderSpentMinor, 4500000); assert.strictEqual(c.phoneE164, '+5493515550199'); assert.ok(c.marketingConsent.granted);
  const ops = await db.collection(`${T()}/opportunities`).where('contactId', '==', o.contactId).get(); assert.strictEqual(ops.size, 0, 'no crea oportunidad');
});
test('reenviar el mismo aviso no duplica; mismo eventId con otro cuerpo da conflicto', async () => {
  const r = await send(order('P-1001', 'paid')); assert.strictEqual(r.status, 200); assert.strictEqual(r.body.status, 'duplicate');
  const c = await send(order('P-1001', 'paid', { notes: 'otro' })); assert.strictEqual(c.status, 409);
  const n = (await db.collection(`${T()}/orders`).where('orderId', '==', 'P-1001').get()).size; assert.strictEqual(n, 1);
});
test('retirado sigue contando; devuelto descuenta del cliente', async () => {
  let r = await send(order('P-1001', 'picked_up', { statusAt: '2026-11-25T10:00:00-03:00' })); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.order.counted, true);
  r = await send(order('P-1001', 'refunded', { statusAt: '2026-11-26T10:00:00-03:00' })); assert.strictEqual(r.body.order.counted, false);
  const o = (await db.doc(`${T()}/orders/P-1001`).get()).data(); assert.strictEqual(o.status, 'refunded'); assert.strictEqual(o.paidMonth, '2026-11', 'conserva el mes de pago');
  assert.deepStrictEqual(o.history.map(h => h.status), ['paid', 'picked_up', 'refunded']);
  const c = (await db.doc(`${T()}/contacts/${o.contactId}`).get()).data(); assert.strictEqual(c.orderCount, 0); assert.strictEqual(c.orderSpentMinor, 0);
});
test('un aviso viejo que llega tarde no pisa el estado', async () => {
  const r = await send({ ...order('P-1001', 'picked_up', { statusAt: '2026-11-25T10:00:00-03:00' }), eventId: 'P-1001:picked_up:retry' });
  assert.strictEqual(r.body.status, 'stale'); assert.strictEqual((await db.doc(`${T()}/orders/P-1001`).get()).data().status, 'refunded');
});
test('el mismo cliente con otro pedido (por teléfono o por email) no se duplica', async () => {
  const a = await send(order('P-1002', 'paid', { customer: { name: 'Lucía P.', phone: '+54 9 351 555 0199' } }));
  const b = await send(order('P-1003', 'paid', { customer: { name: 'Lucía', email: 'LUCIA@example.com' } }));
  const first = (await db.doc(`${T()}/orders/P-1001`).get()).data().contactId;
  assert.strictEqual(a.body.contact.id, first); assert.strictEqual(b.body.contact.id, first); assert.strictEqual(b.body.contact.match, 'existing');
  assert.strictEqual((await db.doc(`${T()}/contacts/${first}`).get()).data().orderCount, 2);
});
test('valida: lo esencial mal se rechaza; total que no coincide avisa', async () => {
  const r = await send(order('P-2002', 'paid', { totalMinor: 4000000 })); assert.strictEqual(r.status, 201); assert.ok(r.body.warnings.some(w => w.code === 'TOTAL_MISMATCH'));
  const sinNombre = order('P-2005', 'paid'); delete sinNombre.customer.name; assert.strictEqual((await send(sinNombre)).status, 422);
  assert.strictEqual((await send(order('P-2006', 'paid', { totalMinor: -1 }))).status, 422);
  assert.strictEqual((await send(order('P-2007', 'paid', { items: [] }))).status, 422);
  assert.strictEqual((await send(order('P-2008', 'paid', { items: [{ name: 'Torta', quantity: 0, unitPriceMinor: 100 }] }))).status, 422);
});
test('una venta cobrada no se pierde por un dato secundario mal cargado', async () => {
  // Email con error de tipeo: el pedido entra, el email queda guardado aparte para corregirlo
  const r = await send(order('P-2010', 'paid', { customer: { name: 'Ana Pérez', email: 'ana@gmail' } }));
  assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.ok(r.body.warnings.some(w => w.code === 'DATA_REPAIRED'));
  const o = (await db.doc(`${T()}/orders/P-2010`).get()).data();
  assert.strictEqual(o.counted, true); assert.deepStrictEqual(o.repairedFields, ['customer.email']); assert.strictEqual(o.customerEmailRaw, 'ana@gmail'); assert.ok(o.warnings.includes('DATA_REPAIRED'));
  const c = (await db.doc(`${T()}/contacts/${o.contactId}`).get()).data();
  assert.strictEqual(c.email, null); assert.strictEqual(c.emailInvalid, 'ana@gmail'); assert.strictEqual(c.orderSpentMinor, 4500000);
  const n = await db.collection(`${T()}/notifications`).where('orderId', '==', 'P-2010').get(); assert.match(n.docs[0].data().body, /revisar datos/);
  // Reenviar el mismo aviso no duplica
  const again = await send(order('P-2010', 'paid', { customer: { name: 'Ana Pérez', email: 'ana@gmail' } })); assert.strictEqual(again.status, 200); assert.strictEqual(again.body.status, 'duplicate');
  // Datos de más (ni de tarjetas) no se guardan nunca; dirección de llegada rara se ignora; pagado sin paidAt usa la fecha del aviso
  const x = order('P-2011', 'paid', { tarjeta: '4111', attribution: { utmCampaign: 'navidad', landingPage: 'https://cafelito.com.ar/a b' } }); delete x.paidAt; x.items[0].color = 'rojo';
  const rx = await send(x); assert.strictEqual(rx.status, 201, JSON.stringify(rx.body));
  const ox = (await db.doc(`${T()}/orders/P-2011`).get()).data();
  assert.ok(!('tarjeta' in ox)); assert.ok(!('color' in ox.items[0])); assert.strictEqual(ox.attribution.landingPage, undefined); assert.strictEqual(ox.utmCampaign, 'navidad'); assert.strictEqual(ox.paidMonth, '2026-11');
  assert.ok(rx.body.warnings.some(w => w.code === 'PAID_AT_ASSUMED'));
  assert.ok(!JSON.stringify(ox).includes('4111'));
  // Sin teléfono ni email (solo el nombre): entra igual
  assert.strictEqual((await send(order('P-2004', 'paid', { customer: { name: 'Sin datos' } }))).status, 201);
});
test('firma inválida e Idempotency-Key distinto del eventId se rechazan', async () => {
  assert.strictEqual((await send(order('P-3001', 'paid'), { secret: 'otro' })).status, 401);
  assert.strictEqual((await send(order('P-3002', 'paid'), { idem: 'otra-cosa-123' })).status, 400);
});

test('si la venta ya se había cargado a mano con el mismo n.º de pago, la web la actualiza (no la duplica)', async () => {
  const now = admin.firestore.Timestamp.now();
  await db.doc(`${T()}/orders/MP-777001`).set({ orderId: '777001', brand: 'Cafelito Cakes', status: 'paid', counted: true, statusAt: now, paidAt: now, paidMonth: '2026-11', totalMinor: 6300000, items: [{ name: 'Pistacho & Frambuesa', quantity: 1, unitPriceMinor: 6300000 }], contactId: 'cman', customerName: 'Luisina', payment: { provider: 'mercadopago', paymentId: '777001' }, source: { manual: true }, history: [], updatedAt: now });
  await db.doc(`${T()}/contacts/cman`).set({ name: 'Luisina', orderCount: 1, orderSpentMinor: 6300000 });
  const r = await send(order('W-5001', 'paid', { totalMinor: 6300000, items: [{ name: 'Pistacho & Frambuesa', quantity: 1, unitPriceMinor: 6300000 }], payment: { provider: 'mercadopago', paymentId: '777001' }, customer: { name: 'Luisina Magris', phone: '3385448801' } }));
  assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.status, 'updated');
  assert.strictEqual((await db.doc(`${T()}/orders/W-5001`).get()).exists, false, 'no crea otra venta');
  const o = (await db.doc(`${T()}/orders/MP-777001`).get()).data(); assert.strictEqual(o.orderId, 'W-5001'); assert.ok(o.manualMergedAt);
  const c = (await db.doc(`${T()}/contacts/cman`).get()).data(); assert.strictEqual(c.orderCount, 1); assert.strictEqual(c.orderSpentMinor, 6300000);
});

const it = (name, category, unitPriceMinor, quantity = 1) => ({ name, ...(category ? { category } : {}), quantity, unitPriceMinor });
test('unidad según la categoría: Tortas → Cakes; Café en grano, Merch y Gift card → Coffee House; Academy → Academy', async () => {
  for (const [id, cat, unit] of [['C-1', 'Tortas', 'Cafelito Cakes'], ['C-2', 'Café en grano', 'Cafelito Coffee House'], ['C-3', 'cafe en grano', 'Cafelito Coffee House'], ['C-4', 'Merch', 'Cafelito Coffee House'], ['C-5', 'Gift card', 'Cafelito Coffee House'], ['C-6', 'Academy', 'Cafelito Academy']]) {
    const r = await send(order(id, 'paid', { totalMinor: 1000000, items: [it('Producto', cat, 1000000)], payment: { provider: 'mercadopago', paymentId: 'pay-' + id } }));
    assert.strictEqual(r.status, 201, JSON.stringify(r.body)); assert.ok(!r.body.warnings.some(w => w.code === 'UNKNOWN_CATEGORY'), id);
    const o = (await db.doc(`${T()}/orders/${id}`).get()).data();
    assert.strictEqual(o.brand, unit, id); assert.deepStrictEqual(o.brands, [unit]); assert.deepStrictEqual(o.units, [{ brand: unit, amountMinor: 1000000 }]); assert.strictEqual(o.items[0].unit, unit);
  }
});
test('sin categoría o con una desconocida: queda en Cakes y avisa', async () => {
  const r = await send(order('C-7', 'paid', { totalMinor: 300000, items: [it('Algo', null, 100000), it('Otra cosa', 'Velas', 200000)], payment: { provider: 'mercadopago', paymentId: 'pay-C-7' } }));
  assert.strictEqual(r.status, 201); const w = r.body.warnings.find(x => x.code === 'UNKNOWN_CATEGORY');
  assert.ok(w && /sin categoría/.test(w.message) && /Velas/.test(w.message) && /Cafelito Cakes/.test(w.message), JSON.stringify(r.body.warnings));
  assert.strictEqual((await db.doc(`${T()}/orders/C-7`).get()).data().brand, 'Cafelito Cakes');
});
test('pedido con productos de varias unidades: reparte el importe por producto, con el descuento en proporción y exacto al centavo', async () => {
  const items = [it('Lemon Rouge', 'Tortas', 6000000), it('Café de especialidad 250 g', 'Café en grano', 1150000, 2), it('Taller de latte art', 'Academy', 1)];
  const r = await send(order('MIX-1', 'paid', { totalMinor: 8300000 - 830001 + 1, discountMinor: 830000, items, payment: { provider: 'mercadopago', paymentId: 'pay-MIX-1' }, customer: { name: 'Mix Pérez', email: 'mix@example.com' } }));
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  const o = (await db.doc(`${T()}/orders/MIX-1`).get()).data(), total = 7470000;
  assert.strictEqual(o.totalMinor, total); assert.strictEqual(o.units.reduce((a, u) => a + u.amountMinor, 0), total, 'las partes suman el total');
  assert.deepStrictEqual(o.units.map(u => u.brand), ['Cafelito Cakes', 'Cafelito Coffee House', 'Cafelito Academy']);
  assert.strictEqual(o.units[1].amountMinor, Math.floor(total * 2300000 / 8300001)); assert.ok(o.units[2].amountMinor <= 1);
  assert.strictEqual(o.brand, 'Cafelito Cakes'); assert.deepStrictEqual(o.brands, ['Cafelito Cakes', 'Cafelito Coffee House', 'Cafelito Academy']);
  assert.deepStrictEqual(o.items.map(i => i.unit), ['Cafelito Cakes', 'Cafelito Coffee House', 'Cafelito Academy']);
  const c = (await db.doc(`${T()}/contacts/${o.contactId}`).get()).data();
  assert.strictEqual(c.orderCount, 1, 'sigue siendo un solo pedido'); assert.strictEqual(c.orderSpentMinor, total); assert.ok(['Cafelito Cakes', 'Cafelito Coffee House', 'Cafelito Academy'].every(b => c.tags.includes(b)));
  // Un aviso posterior (retirado) recalcula igual
  const r2 = await send(order('MIX-1', 'picked_up', { statusAt: '2026-11-21T10:00:00-03:00', totalMinor: total, discountMinor: 830000, items, payment: { provider: 'mercadopago', paymentId: 'pay-MIX-1' }, customer: { name: 'Mix Pérez', email: 'mix@example.com' } }));
  assert.strictEqual(r2.status, 200); assert.deepStrictEqual((await db.doc(`${T()}/orders/MIX-1`).get()).data().units, o.units);
});
test('unidad corregida a mano: los avisos siguientes de la web no la cambian', async () => {
  await send(order('FIX-1', 'paid', { totalMinor: 2300000, items: [it('Café de especialidad', null, 2300000)], payment: { provider: 'mercadopago', paymentId: 'pay-FIX-1' } }));
  assert.strictEqual((await db.doc(`${T()}/orders/FIX-1`).get()).data().brand, 'Cafelito Cakes');
  await db.doc(`${T()}/orders/FIX-1`).update({ brand: 'Cafelito Coffee House', brands: ['Cafelito Coffee House'], units: [{ brand: 'Cafelito Coffee House', amountMinor: 2300000 }], unitManual: true });
  const r = await send(order('FIX-1', 'picked_up', { statusAt: '2026-11-21T10:00:00-03:00', totalMinor: 2300000, items: [it('Café de especialidad', null, 2300000)], payment: { provider: 'mercadopago', paymentId: 'pay-FIX-1' } }));
  assert.strictEqual(r.status, 200); assert.ok(!r.body.warnings.some(w => w.code === 'UNKNOWN_CATEGORY'));
  const o = (await db.doc(`${T()}/orders/FIX-1`).get()).data(); assert.strictEqual(o.brand, 'Cafelito Coffee House'); assert.deepStrictEqual(o.units, [{ brand: 'Cafelito Coffee House', amountMinor: 2300000 }]); assert.strictEqual(o.status, 'picked_up');
});
