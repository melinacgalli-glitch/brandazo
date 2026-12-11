// Servicios de pago único en dólares: catálogo, venta (un pago, Lead → Cliente) y totales separados por moneda.
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-servicios.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) });
const list = async p => ((await (await fetch(`${FS}/${p}`, { headers: H })).json()).documents || []);
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
(async () => {
  const EMAIL = 'mel@servicios.test', NOW = new Date(), T = 'tenants/melsvc';
  await put(T, { plan: 'pro', planStatus: 'cortesia', name: 'Mel Galli' });
  await put(`invites/${EMAIL}__melsvc`, { email: EMAIL, tenantId: 'melsvc', tenantName: 'Mel Galli', role: 'Dueño', invitedBy: 'alta' });
  await put(`${T}/state/base`, { json: JSON.stringify({ brands: [{ name: 'melgalli', color: '#7A3B44' }], workspaces: [{ name: 'General' }] }), by: 'alta' });
  await put(`${T}/contacts/c1`, { name: 'Laura Pérez', phoneE164: '+5493515550111', phoneDisplay: '+54 9 351 555-0111', type: 'Lead', tags: ['melgalli'] });
  await put(`${T}/contactsByPhone/5493515550111`, { contactId: 'c1', createdAt: NOW });
  // Una venta en pesos para comprobar que no se mezcla
  await put(`${T}/orders/P-1`, { orderId: 'P-1', brand: 'melgalli', contactId: 'c1', customerName: 'Laura Pérez', items: [{ name: 'Ebook impreso', quantity: 1, unitPriceMinor: 1500000 }], totalMinor: 1500000, status: 'picked_up', counted: true, paidAt: NOW, statusAt: NOW, updatedAt: NOW, createdAt: NOW, history: [], warnings: [] });

  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '?emu=1#/registro'); await page.waitForSelector('#pw2');
  await page.fill('#em', EMAIL); await page.fill('#pw2', 'Clave-segura-2026'); await page.check('#tos'); await page.click('#f button.btn-primary'); await page.waitForSelector('#vok');
  let vc; for (let i = 0; i < 40 && !vc; i++) { vc = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(c => c.email === EMAIL); if (!vc) await new Promise(r => setTimeout(r, 250)); }
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: vc.oobCode }) });
  await page.click('#vok'); await page.waitForSelector('.app', { timeout: 20000 });

  // Catálogo: servicio en dólares
  await page.goto(BASE + '#/app/config/catalogo'); await page.waitForSelector('[data-cnewsv]', { timeout: 15000 });
  await page.click('[data-cnewsv]'); await page.waitForTimeout(400);
  await page.fill('#svn', 'Consultoría 1:1 · programa de 4 semanas'); await page.selectOption('#svc', 'USD'); await page.fill('#svp', '390'); await page.click('#svok'); await page.waitForTimeout(300);
  ok(/Servicios \(pago único\)[\s\S]*Consultoría 1:1[\s\S]*USD 390/.test(await page.textContent('#root')), 'catálogo: la consultoría en dólares');
  ok(await page.evaluate(() => M().services[0].currency === 'USD' && M().services[0].priceMinor === 39000), 'se guarda en centavos de dólar');
  // Venta desde el catálogo, a una persona que era Lead
  await page.click('[data-csvsale]'); await page.waitForTimeout(400);
  ok(await page.inputValue('#ssa') === '390' && /dólares/.test(await page.textContent('#sscur')), 'el importe se completa en dólares');
  ok(await page.inputValue('#ssm') === 'transferencia', 'forma de pago: transferencia por defecto');
  await page.fill('#mnn', 'Laura Pérez'); await page.fill('#mnp', '3515550111'); await page.fill('#ssr', 'OP-778899'); await page.click('#ssok');
  await page.waitForFunction(() => /Venta registrada/.test(document.body.textContent), null, { timeout: 20000 }).catch(() => {});
  const enr = (await list(`${T}/enrollments`)).map(d => d.fields);
  ok(enr.length === 1 && enr[0].type.stringValue === 'servicio' && enr[0].currency.stringValue === 'USD' && enr[0].amountMinor.integerValue === '39000' && enr[0].payMethod.stringValue === 'transferencia' && enr[0].payRef.stringValue === 'OP-778899', 'el servidor la guarda como servicio en USD, por transferencia');
  const c1 = (await (await fetch(`${FS}/${T}/contacts/c1`, { headers: H })).json()).fields;
  ok(c1.type.stringValue === 'Cliente' && (await list(`${T}/contacts`)).length === 1, 'Laura pasa de Lead a Cliente, sin duplicarse');
  // Ventas: el servicio en USD y los totales separados
  await page.goto(BASE + '#/app/crm/ventas'); await page.waitForSelector('[data-vnop], [data-vncli]', { timeout: 20000 }); if (!(await page.$('[data-vnop]'))) await page.click('[data-vnm="op"]');
  await page.waitForFunction(() => document.querySelectorAll('[data-vnop]').length >= 2, null, { timeout: 15000 });
  const row = await page.textContent('[data-vnop^="v-"]'); ok(/Servicio · Consultoría/.test(row) && /USD 390/.test(row) && /transferencia/.test(row), 'Ventas: «Servicio · Consultoría» por USD 390');
  const tot = await page.textContent('.vn-tot'); ok(/Cobrado \$ 15\.000 · USD 390/.test(tot) && /Vendido \$ 15\.000 · USD 390/.test(tot), 'totales separados: ' + tot.replace(/\s+/g, ' '));
  await page.click('[data-vnm="cl"]'); await page.waitForSelector('[data-vncli]'); ok(/\$ 15\.000 · USD 390/.test(await page.textContent('[data-vncli="c1"]')), 'por cliente: lo aportado, en cada moneda');
  // Resumen
  await page.goto(BASE + '#/app/crm/resumen'); await page.waitForSelector('.vr-kpi'); await page.waitForTimeout(800);
  const rs = await page.textContent('#root'); ok(/Cobrado\s*\$ 15\.000 · USD 390/.test(rs), 'Resumen: cobrado en pesos y en dólares por separado');
  ok(/Consultoría 1:1[\s\S]*USD 390/.test(rs), 'lo que más se vende, con su moneda');
  // Ficha
  await page.evaluate(() => evContacto('c1')); await page.waitForSelector('#layer .drawer'); await page.waitForTimeout(500);
  ok(/Servicios \(1\)[\s\S]*Consultoría[\s\S]*USD 390/.test(await page.textContent('#layer')), 'la ficha muestra el servicio comprado');
  ok(!/Cursos \(/.test(await page.textContent('#layer')), 'no aparece como curso');
  ok(!errs.length, 'sin errores en la página ' + errs.join(' | '));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
