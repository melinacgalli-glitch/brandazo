// CRM a medida · Etapa 1 (11/12/2026): tipos de venta y plantillas por rubro, con el servidor de verdad (emuladores) y clics reales.
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-tipos-venta.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); });
const getDoc = async p => { const d = await (await fetch(`${FS}/${p}`, { headers: H })).json(); return d.fields ? d : null; };
const state = async (t, part) => { const d = await getDoc(`tenants/${t}/state/${part}`); return d ? JSON.parse(d.fields.json.stringValue) : null; };
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PW = 'Clave-segura-2026';
const J = v => ({ json: JSON.stringify(v), by: 'seed' });

(async () => {
  const NOW = new Date(), pad = n => String(n).padStart(2, '0'), HOY = `${NOW.getFullYear()}-${pad(NOW.getMonth() + 1)}-${pad(NOW.getDate())}`;
  const PEOPLE = [['u-d', 'duena@tv.test', 'Dueña'], ['u-v', 'vale@tv.test', 'Vale'], ['u-m', 'mel@tv.test', 'Mel'], ['u-g', 'gratis@tv.test', 'Gra'], ['u-n', 'nueva@tv.test', 'Nueva']];
  for (const [uid, email, name] of PEOPLE) await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid, email, password: PW, displayName: name, emailVerified: true }) });
  // Empresa como Cafelito: cotizaciones en Ambulante, tienda en Cakes, suscripciones (catálogo en Coffee House y una en Work), un curso en Academy
  const T = 'cafe-tv';
  await put(`tenants/${T}`, { name: 'Café TV', ownerUid: 'u-d', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put(`tenants/${T}/members/u-d`, { uid: 'u-d', email: 'duena@tv.test', name: 'Dueña', role: 'Dueño', status: 'Activo' });
  await put(`tenants/${T}/members/u-v`, { uid: 'u-v', email: 'vale@tv.test', name: 'Vale', role: 'Ventas', status: 'Activo' });
  await put(`tenants/${T}/state/base`, J({ brands: [{ name: 'Café Ambulante' }, { name: 'Café Cakes' }, { name: 'Café Work' }, { name: 'Café Academy' }, { name: 'Café House' }], workspaces: [{ name: 'General' }] }));
  await put(`tenants/${T}/state/m_plans`, J([{ id: 'pl1', name: 'Coffee Lover', priceMinor: 1500000, brand: 'Café House' }]));
  await put(`tenants/${T}/contacts/c1`, { name: 'Daniela', phoneE164: '+5493515550101', type: 'Cliente' });
  await put(`tenants/${T}/contacts/c2`, { name: 'Azafrán', phoneE164: '+5493515550102', type: 'Lead' });
  const op = (id, d) => put(`tenants/${T}/opportunities/${id}`, { pipeline: 'cafelito-eventos', brand: 'Café Ambulante', owner: '', event: { type: 'Cumpleaños', date: '2030-01-10', guests: 40 }, estimate: { brandazoSubtotalMinor: 9000000 }, createdAt: NOW, ...d });
  await op('op1', { stage: 'ganada', contactId: 'c1', title: 'Cumpleaños', won: { amountMinor: 9000000, depositMinor: 4500000, depositPaid: true, balancePaid: false } });
  await op('op2', { stage: 'en-negociacion', contactId: 'c2', title: 'Corporativo', estimate: { brandazoSubtotalMinor: 67000000 } });
  await put(`tenants/${T}/orders/P-1`, { orderId: 'P-1', brand: 'Café Cakes', contactId: 'c1', customerName: 'Daniela', items: [{ name: 'Torta', quantity: 1, unitPriceMinor: 6000000 }], totalMinor: 6000000, status: 'paid', counted: true, paidAt: NOW, statusAt: NOW, updatedAt: NOW, createdAt: NOW });
  await put(`tenants/${T}/subscriptions/s1`, { brand: 'Café Work', contactId: 'c2', customerName: 'Azafrán', planName: 'Escritorio', priceMinor: 3550000, status: 'active', startDate: HOY, updatedAt: NOW, createdAt: NOW });
  await put(`tenants/${T}/enrollments/e1`, { brand: 'Café Academy', contactId: 'c1', customerName: 'Daniela', courseName: 'Barismo', amountMinor: 8000000, status: 'paid', paidDate: HOY, updatedAt: NOW, createdAt: NOW });
  // Empresa como Mel Galli: una unidad y un servicio
  await put('tenants/mel-tv', { name: 'Mel TV', ownerUid: 'u-m', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put('tenants/mel-tv/members/u-m', { uid: 'u-m', email: 'mel@tv.test', name: 'Mel', role: 'Dueño', status: 'Activo' });
  await put('tenants/mel-tv/state/base', J({ brands: [{ name: 'melgalli' }], workspaces: [{ name: 'General' }] }));
  await put('tenants/mel-tv/state/m_services', J([{ id: 'sv1', name: 'Consultoría 1:1', priceMinor: 25000000, currency: 'ARS', brand: 'melgalli' }]));
  // Empresa en plan Gratis
  await put('tenants/gra-tv', { name: 'Gra TV', ownerUid: 'u-g', plan: 'gratis', planStatus: 'activo', country: 'Argentina' });
  await put('tenants/gra-tv/members/u-g', { uid: 'u-g', email: 'gratis@tv.test', name: 'Gra', role: 'Dueño', status: 'Activo' });

  const b = await chromium.launch(); const errs = [];
  const login = async (email, sel = '.app') => { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(email + ': ' + e.message));
    await pg.goto(BASE + '?emu=1#/login'); await pg.waitForSelector('#f'); await pg.fill('#em', email); await pg.fill('#pw', PW); await pg.click('#f button.btn-primary');
    await pg.waitForSelector(sel, { timeout: 20000 }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await wait(700); };
  const totals = pg => pg.evaluate(() => { VN.kind = ''; VN.per = 'todo'; VN.unit = ''; VN.st = ''; VN.q = ''; const o = vnOps(); return JSON.stringify({ n: o.length, t: vnTotals(vnFilter(o)) }); });

  // ---------- Empresa como Cafelito: sugerencia, guardar, mismos números ----------
  const D = await login('duena@tv.test');
  await go(D, '#/app/crm/ventas'); for (let i = 0; i < 30 && !(await D.evaluate(() => vnReady())); i++) await wait(300);
  const before = await totals(D);
  await go(D, '#/app/config/ventas');
  ok(/Sugerencia armada con lo que ya tenés/.test(await D.textContent('#main')), 'sin lista guardada: muestra una sugerencia y avisa que hay que revisarla');
  const sug = await D.$$eval('[data-stn]', x => x.map(i => i.value));
  ok(['Presupuestos · Café Ambulante', 'Ventas · Café Cakes', 'Servicios', 'Suscripciones · Café House', 'Suscripciones · Café Work', 'Cursos · Café Academy'].filter(n => n !== 'Servicios').every(n => sug.includes(n)) && sug.length === 5, 'la sugerencia sale de lo que ya tiene: ' + sug.join(' | '));
  ok((await state(T, 'm_saleTypes')) === null, 'mirar la sugerencia no guarda nada');
  await D.fill('#stn0', 'Eventos'); await D.click('#stsave'); await wait(400); await D.evaluate(() => flushCloud()); await wait(800);
  const saved = await state(T, 'm_saleTypes');
  ok(Array.isArray(saved) && saved.length === 5 && saved[0].name === 'Eventos' && saved[0].form === 'cot' && saved[0].unit === 'Café Ambulante' && saved.every(t => !t.id.startsWith('sug-')), 'al guardar queda la lista de la empresa con el nombre cambiado');
  await go(D, '#/app/crm/ventas'); await wait(500);
  ok((await totals(D)) === before, 'Ventas: «Todo tipo de venta» da exactamente los mismos números que antes');
  const opts = await D.$$eval('#vnk option', x => x.map(o => o.textContent));
  ok(opts[0] === 'Todo tipo de venta' && opts.includes('Eventos') && opts.length === 6, 'el filtro «Tipo» muestra los tipos de la empresa: ' + opts.join(' | '));
  const tid = saved.find(t => t.name === 'Eventos').id;
  await D.selectOption('#vnk', 't:' + tid); await wait(400);
  const f = await D.evaluate(() => vnFilter(vnOps()).map(o => o.kind + ':' + o.unit));
  ok(f.length === 2 && f.every(x => x === 'cot:Café Ambulante'), 'filtrar por «Eventos» deja solo sus cotizaciones (' + f.join(', ') + ')');
  await D.selectOption('#vnk', ''); await wait(300);
  await D.click('[data-vnnew]'); await D.waitForSelector('#layer [data-vnt]');
  const lo = await D.$$eval('#layer [data-vnt] b', x => x.map(e => e.textContent));
  ok(lo.length === 5 && lo[0] === 'Eventos', '«Cargar venta» ofrece los tipos de la empresa: ' + lo.join(' | '));
  await D.click('#layer [data-vnt="1"]'); await wait(500);
  ok(/Cargar venta de la tienda/.test(await D.textContent('#layer')), 'elegir «Ventas · Café Cakes» abre la carga de venta directa');
  await D.evaluate(() => closeLayer());
  // Desactivar un tipo: no borra ventas y deja de ofrecerse
  await go(D, '#/app/config/ventas'); await D.uncheck('[data-sta="1"]'); await D.click('#stsave'); await wait(300); await D.evaluate(() => flushCloud()); await wait(600);
  await go(D, '#/app/crm/ventas');
  ok((await D.$$eval('#vnk option', x => x.length)) === 5 && (await totals(D)) === before, 'un tipo desactivado sale del filtro pero las ventas y los totales quedan iguales');

  // ---------- Rol Ventas: ve, no cambia ----------
  const V = await login('vale@tv.test');
  await go(V, '#/app/config/ventas');
  ok((await V.$$eval('[data-stn]', x => x.every(i => i.disabled))) && !(await V.$('#stsave')) && /Solo el Dueño o un Admin/.test(await V.textContent('#main')), 'Ventas ve los tipos de venta en solo lectura');
  await V.evaluate(() => { M().saleTypes = []; persist(); return flushCloud(); }); await wait(800);
  ok((await state(T, 'm_saleTypes')).length === 5, 'aunque lo intente por fuera de la pantalla, el servidor no deja que Ventas cambie la lista');

  // ---------- Empresa como Mel Galli: solo «Servicios» ----------
  const M_ = await login('mel@tv.test');
  await go(M_, '#/app/config/ventas');
  const ms = await M_.$$eval('[data-stn]', x => x.map(i => i.value));
  ok(ms.length === 1 && ms[0] === 'Servicios', 'una empresa con un solo servicio ve solo «Servicios» (' + ms.join(', ') + ')');
  await go(M_, '#/app/crm/ventas'); await M_.click('[data-vnnew]'); await M_.waitForSelector('#layer [data-vnt]');
  ok((await M_.$$eval('#layer [data-vnt]', x => x.length)) === 1, '«Cargar venta» le ofrece solo el servicio');

  // ---------- Plan Gratis ----------
  const G = await login('gratis@tv.test');
  await go(G, '#/app/config/ventas');
  ok(/Tu plan incluye Contactos/.test(await G.textContent('#main')) && !(await G.$('[data-stn]')), 'plan Gratis: explica que los tipos de venta están desde Emprendé');

  // ---------- Empresa nueva con plantilla ----------
  const N = await login('nueva@tv.test', '#cnew');
  ok(!!(await N.$('#sttpl0')) && !!(await N.$('#stonl0')), 'al crear la empresa se elige el rubro y si vende online');
  await N.fill('#cnn', 'Instituto Sur'); await N.selectOption('#sttpl0', 'educacion'); await N.check('#stonl0');
  await N.click('#cnew'); await N.waitForSelector('.app', { timeout: 20000 }); await wait(1500); await N.evaluate(() => flushCloud()); await wait(1000);
  const tq = await (await fetch(`${FS}:runQuery`, { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'tenants' }], where: { fieldFilter: { field: { fieldPath: 'ownerUid' }, op: 'EQUAL', value: { stringValue: 'u-n' } } } } }) })).json();
  const nt = tq.find(x => x.document); const ntid = nt && nt.document.name.split('/').pop();
  ok(nt && nt.document.fields.industry.stringValue === 'Educación', 'el rubro queda guardado en la empresa');
  const ns = ntid && await state(ntid, 'm_saleTypes');
  ok(Array.isArray(ns) && ns.map(t => t.name + ':' + t.form).join('|') === 'Cursos y talleres:ins|Cuotas mensuales:sus|Venta online:ped', 'arranca con los tipos de su plantilla más «Venta online»: ' + JSON.stringify(ns && ns.map(t => t.name)));
  await go(N, '#/app/crm/ventas'); await N.click('[data-vnnew]'); await N.waitForSelector('#layer [data-vnt]');
  ok((await N.$$eval('#layer [data-vnt] b', x => x.map(e => e.textContent))).join('|') === 'Cursos y talleres|Cuotas mensuales|Venta online', 'la empresa nueva ya puede cargar ventas con sus tipos');
  await N.evaluate(() => closeLayer());
  // Todas las plantillas arman tipos válidos
  const tpl = await N.evaluate(() => Object.entries(ST_TPL).map(([k, t]) => [t.l, stFromTpl(k, false).length, stFromTpl(k, true).filter(x => x.online).length, stFromTpl(k, true).every(x => ST_FORMS[x.form])]));
  ok(tpl.length === 6 && tpl.every(([, n, o, v]) => n >= 2 && o === 1 && v), 'las 6 plantillas arman tipos de venta válidos: ' + tpl.map(x => x[0] + ' (' + x[1] + ')').join(', '));
  // Sin cambios de diseño raros en celular
  await N.setViewportSize({ width: 390, height: 844 }); await go(N, '#/app/config/ventas');
  ok(await N.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Configuración → Ventas y CRM no se desborda en el celular');

  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
