// Códigos promocionales · etapas 1 y 2 (MAPA2027): link de la landing → registro → «Creá tu empresa» con el regalo aplicado;
// cuenta que ya existía lo carga en Configuración › Plan; la administración lo aplica buscando por mail; vencimiento y avisos.
// Con el servidor de verdad (emuladores) y clics reales.
// Desde la raíz, con el sitio en 8412: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-codigos.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8412/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const FN = `http://127.0.0.1:5001/${P}/southamerica-east1/cuenta/api/v1/cuenta`;
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); });
const patch = (p, fields, mask) => fetch(`${FS}/${p}?${mask.map(m => 'updateMask.fieldPaths=' + m).join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields }) });
const list = p => fetch(`${FS}/${p}?pageSize=100`, { headers: H }).then(r => r.json()).then(j => j.documents || []);
const getDoc = async p => { const d = await (await fetch(`${FS}/${p}`, { headers: H })).json(); return d.fields ? d : null; };
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PW = 'Clave-segura-2026';
const mkUser = (uid, email) => fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid, email, password: PW, emailVerified: true }) });
const tenantBy = async name => (await list('tenants')).find(d => d.fields.name && d.fields.name.stringValue === name);

async function signup(page, email) {
  await page.fill('#em', email); await page.fill('#pw2', PW); await page.check('#tos'); await page.click('#f button.btn-primary'); await page.waitForSelector('#vok');
  let vc; for (let i = 0; i < 40 && !vc; i++) { vc = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(c => c.email === email); if (!vc) await wait(250); }
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: vc.oobCode }) });
  await page.click('#vok'); await page.waitForSelector('#cnew', { timeout: 20000 });
}
async function login(page, email) {
  await page.goto(BASE + '?emu=1#/login'); await page.waitForSelector('#f'); await page.fill('#em', email); await page.fill('#pw', PW); await page.click('#f button.btn-primary');
  await page.waitForSelector('.app', { timeout: 20000 });
}
const shot = (page, n) => process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${n}.png`, fullPage: false }) : null;
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

(async () => {
  await put('promoCodes/MAPA2027', { code: 'MAPA2027', campaign: 'Ebook Tus objetivos para 2027', origin: 'Regalo Mapa 2027', plan: 'emprende', months: 12, redeemBy: new Date('2027-02-01T02:59:59.999Z'), cap: null, status: 'activo', redeemed: 0 });
  await put('promoCodes/VIEJO', { code: 'VIEJO', plan: 'emprende', months: 12, redeemBy: new Date(Date.now() - 864e5), status: 'activo', redeemed: 0 });
  await put('config/platform', { admins: ['admin@codigos.test'] });
  const b = await chromium.launch(), errs = [];
  const ctx = async (w = 1280) => { const c = await b.newContext({ viewport: { width: w, height: 900 } });
    await c.route(BASE + 'api/v1/cuenta/**', async r => { const u = new URL(r.request().url()); const res = await fetch(FN + u.pathname.replace('/api/v1/cuenta', ''), { method: r.request().method(), headers: { 'Content-Type': 'application/json' }, body: r.request().postData() });
      r.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() }); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };

  console.log('1 · Landing con el link');
  let page = await ctx(390);
  await page.goto(BASE + 'empezar.html?ref=mapa2027'); await page.waitForSelector('#regalo:not([hidden])', { timeout: 10000 });
  ok(/12 meses del plan Emprendé/.test(await page.textContent('#regalo')) && /MAPA2027/.test(await page.textContent('#regalo')), 'la landing muestra el regalo arriba');
  ok(/activá tu regalo/.test(await page.textContent('#cta-hero')), 'el botón principal habla del regalo');
  ok((await page.getAttribute('#cta-hero', 'href')).includes('ref=mapa2027'), 'el botón lleva el código al registro');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('bz-promo')).code === 'MAPA2027'), 'el código queda guardado en el navegador');
  ok(await noOverflow(page), 'landing con el regalo sin desbordes en celular'); await shot(page, '1-landing');

  console.log('2 · Registro desde el link → empresa con el regalo');
  await page.goto(BASE + '?emu=1&ref=mapa2027#/registro'); await page.waitForSelector('#rpromo');
  ok(await page.inputValue('#rpromo') === 'MAPA2027', 'el registro trae el código cargado');
  await page.waitForFunction(() => /12 meses del plan Emprendé/.test((document.querySelector('#bzpromo-banner') || {}).textContent || ''), null, { timeout: 10000 });
  ok(true, 'el registro explica el regalo');
  ok(!/por invitación/.test(await page.textContent('#root')), 'con el regalo no dice que Brandazo es por invitación');
  ok(await noOverflow(page), 'registro sin desbordes en celular'); await shot(page, '2-registro');
  await signup(page, 'nueva@codigos.test');
  await page.waitForFunction(() => /12 meses del plan Emprendé de regalo/.test(document.querySelector('#root').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/12 meses del plan Emprendé de regalo/.test(await page.textContent('#root')) && !/14 días de prueba/.test(await page.textContent('#root')), '«Creá tu empresa» habla del regalo, no de la prueba');
  ok(await page.inputValue('#cpromo') === 'MAPA2027', '«Creá tu empresa» trae el código');
  ok(await noOverflow(page), '«Creá tu empresa» sin desbordes en celular'); await shot(page, '3-empresa');
  await page.fill('#cnn', 'Marca Regalo'); await page.click('#cnew'); await page.waitForSelector('.app', { timeout: 20000 }).catch(async e => { console.log('DBG', (await page.textContent('#root')).slice(0, 600), errs); throw e; });
  await page.waitForSelector('#layer .modal', { timeout: 10000 });
  await shot(page, '4-listo'); ok(/tu regalo está activo/.test(await page.textContent('#layer')) && /Emprendé/.test(await page.textContent('#layer')), 'avisa que el regalo quedó activo y hasta cuándo');
  await page.click('#layer [data-close]');
  let t = await tenantBy('Marca Regalo'); const tid = t.name.split('/').pop(), f = t.fields;
  ok(f.plan.stringValue === 'emprende' && f.planStatus.stringValue === 'regalo' && !f.trialEndsAt, 'la empresa queda en Emprendé de regalo, sin la prueba de 14 días');
  ok(f.promo.mapValue.fields.origin.stringValue === 'Regalo Mapa 2027' && f.promo.mapValue.fields.via.stringValue === 'link', 'queda la etiqueta «Regalo Mapa 2027» y que vino por el link');
  const days = (Date.parse(f.planEndsAt.timestampValue) - Date.parse(f.promo.mapValue.fields.redeemedAt.timestampValue)) / 864e5;
  ok(days > 364 && days < 367, 'vence en 12 meses desde el canje (' + days.toFixed(1) + ' días)');
  ok(await page.evaluate(() => !localStorage.getItem('bz-promo')), 'usado el código, se borra del navegador');
  await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('.bz-uses');
  const txt = await page.textContent('#main');
  ok(/Regalo Mapa 2027: tenés el plan Emprendé sin costo hasta el/.test(txt), 'Plan muestra el regalo y la fecha de vencimiento');
  await shot(page, '5-plan'); ok(!(await page.$('#pcode')), 'con el regalo ya aplicado no ofrece cargar otro código');
  ok(await noOverflow(page), 'Plan sin desbordes en celular');
  // El navegador no puede darse el plan ni alargar el regalo
  const forged = await page.evaluate(async tid => { try { await fbDb.doc(`tenants/${tid}`).update({ planEndsAt: new Date(2099, 0, 1) }); return 'ok'; } catch (e) { return e.code; } }, tid);
  ok(forged === 'permission-denied', 'el navegador no puede alargar el regalo');
  const peek = await page.evaluate(async () => { try { await fbDb.doc('promoCodes/MAPA2027').get(); return 'ok'; } catch (e) { return e.code; } });
  ok(peek === 'permission-denied', 'el navegador no puede leer ni tocar los códigos');

  console.log('3 · Avisos y vencimiento');
  await page.setViewportSize({ width: 1280, height: 900 });
  await patch(`tenants/${tid}`, { planEndsAt: { timestampValue: new Date(Date.now() + 10 * 864e5).toISOString() } }, ['planEndsAt']);
  await page.goto(BASE + '?emu=1#/app/inicio'); await page.reload(); await page.waitForSelector('.app', { timeout: 20000 });
  ok(/Tu regalo Emprendé vence en 1[01] días/.test(await page.textContent('.app')), 'faltando 15 días o menos, la barra avisa');
  await patch(`tenants/${tid}`, { planEndsAt: { timestampValue: new Date(Date.now() - 60e3).toISOString() } }, ['planEndsAt']);
  await page.reload(); await page.waitForSelector('.app', { timeout: 20000 });
  ok(/Terminó tu regalo: plan Gratis/.test(await page.textContent('.app')), 'al vencer pasa solo a Gratis y lo avisa');
  ok(await page.evaluate(() => bzPlan().key === 'gratis'), 'vencido, los límites son los de Gratis');
  await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('.bz-uses');
  ok(/Terminó tu regalo del plan Emprendé/.test(await page.textContent('#main')) && /Tus datos siguen todos/.test(await page.textContent('#main')), 'Plan explica que terminó el regalo sin borrar nada');
  ok((await page.$$eval('[data-bzpay]', x => x.map(b => b.dataset.bzpay))).includes('emprende'), 'puede pagar Emprendé');
  await page.context().close();

  console.log('4 · Cuenta que ya existía: lo carga en Configuración › Plan');
  page = await ctx();
  await page.goto(BASE + '?emu=1#/registro'); await page.waitForSelector('#rpromo', { state: 'attached' });
  ok(!(await page.$('#bzpromo-banner')), 'sin link no muestra el aviso del regalo');
  await signup(page, 'vieja@codigos.test');
  ok(/14 días de prueba del plan Equipo/.test(await page.textContent('#root')), 'sin código, la empresa nueva tiene la prueba normal');
  await page.fill('#cnn', 'Marca Vieja'); await page.click('#cnew'); await page.waitForSelector('.app', { timeout: 20000 });
  await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('#pcode');
  await page.click('#pcodeok'); ok(/Escribí el código/.test(await page.textContent('#bzcode')), 'pide el código si está vacío');
  await page.fill('#pcode', 'viejo'); await page.click('#pcodeok'); await page.waitForFunction(() => /ya venció/.test(document.querySelector('#bzcode').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/Este código ya venció/.test(await page.textContent('#bzcode')), 'un código vencido se rechaza con «Este código ya venció»');
  await page.fill('#pcode', 'noexiste'); await page.click('#pcodeok'); await page.waitForFunction(() => /no existe/.test(document.querySelector('#bzcode').textContent), null, { timeout: 10000 }).catch(() => {});
  await shot(page, '6-codigo'); ok(/Ese código no existe/.test(await page.textContent('#bzcode')), 'un código inexistente se rechaza');
  await page.fill('#pcode', 'mapa2027'); await page.click('#pcodeok'); await page.waitForSelector('#layer .modal', { timeout: 15000 });
  ok(/tu regalo está activo/.test(await page.textContent('#layer')), 'con MAPA2027 queda aplicado');
  await page.click('#layer [data-close]');
  t = await tenantBy('Marca Vieja');
  ok(t.fields.plan.stringValue === 'emprende' && t.fields.planStatus.stringValue === 'regalo' && !t.fields.trialEndsAt && t.fields.promo.mapValue.fields.via.stringValue === 'codigo', 'la cuenta existente pasa a Emprendé de regalo y reemplaza la prueba');
  await page.waitForSelector('.bz-uses'); ok(/Origen:\s*Regalo Mapa 2027/.test(await page.textContent('#main')), 'Plan muestra el origen del regalo');
  const again = await page.evaluate(async () => { try { await cuentaPost('codigo', { tenantId: S.company.tid, code: 'MAPA2027' }, await C.user.getIdToken()); return 'ok'; } catch (e) { return e.message; } });
  ok(/ya usó este código/.test(again), 'no se puede canjear dos veces');
  await page.context().close();

  console.log('5 · Cuenta existente que llega por el link: ofrece aplicarlo');
  await mkUser('u-l', 'link@codigos.test');
  await put('tenants/link-co', { name: 'Link Co', ownerUid: 'u-l', plan: 'gratis', planStatus: 'activo', country: 'Argentina' });
  await put('tenants/link-co/members/u-l', { uid: 'u-l', email: 'link@codigos.test', role: 'Dueño', status: 'Activo' });
  page = await ctx();
  await page.goto(BASE + '?emu=1&ref=mapa2027#/login'); await page.waitForSelector('#f');
  await page.fill('#em', 'link@codigos.test'); await page.fill('#pw', PW); await page.click('#f button.btn-primary'); await page.waitForSelector('.app', { timeout: 20000 });
  await page.waitForSelector('#bzpyes', { timeout: 10000 }).catch(() => {});
  ok(!!(await page.$('#bzpyes')) && /Link Co/.test(await page.textContent('#layer')), 'al entrar, ofrece aplicar el regalo a su empresa');
  if (await page.$('#bzpyes')) { await page.click('#bzpyes'); await page.waitForFunction(() => /tu regalo está activo/.test((document.querySelector('#layer') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {}); }
  ok((await getDoc('tenants/link-co')).fields.planStatus.stringValue === 'regalo', 'con un clic queda aplicado');
  await page.context().close();

  console.log('6 · Administración: aplicar a mano buscando por mail');
  await mkUser('u-a', 'admin@codigos.test'); await mkUser('u-g', 'gratis@codigos.test'); await mkUser('u-p', 'paga@codigos.test');
  await put('tenants/adm-co', { name: 'Brandazo Adm', ownerUid: 'u-a', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put('tenants/adm-co/members/u-a', { uid: 'u-a', email: 'admin@codigos.test', role: 'Dueño', status: 'Activo' });
  await put('tenants/gratis-co', { name: 'Gratis Co', ownerUid: 'u-g', plan: 'gratis', planStatus: 'activo', country: 'Argentina' });
  await put('tenants/gratis-co/members/u-g', { uid: 'u-g', email: 'gratis@codigos.test', role: 'Dueño', status: 'Activo' });
  await put('tenants/paga-co', { name: 'Paga Co', ownerUid: 'u-p', plan: 'equipo', planStatus: 'activo', country: 'Argentina' });
  page = await ctx(); await login(page, 'admin@codigos.test');
  await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('#acmail');
  ok(!(await page.$('#pcode')), 'una empresa con plan pago o de cortesía no ve el campo para canjear');
  await page.fill('#acmail', 'nadie@codigos.test'); await page.click('#acok'); await page.waitForSelector('#acres .alert', { timeout: 10000 });
  ok(/No hay ninguna cuenta/.test(await page.textContent('#acres')), 'un mail sin cuenta se informa');
  await page.fill('#acmail', 'paga@codigos.test'); await page.click('#acok'); await page.waitForFunction(() => /ya tiene el plan Equipo/.test(document.querySelector('#acres').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/ya tiene el plan Equipo/.test(await page.textContent('#acres')), 'a una cuenta con plan pago no se le aplica');
  await page.fill('#acmail', 'Gratis@Codigos.test'); await page.click('#acok'); await page.waitForFunction(() => /Listo/.test(document.querySelector('#acres').textContent), null, { timeout: 10000 }).catch(() => {});
  await page.emulateMedia({ colorScheme: 'dark' }); await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(page, '7-admin-oscuro'); ok(/Listo: Gratis Co tiene el plan Emprendé/.test(await page.textContent('#acres')), 'aplicado a mano: confirma empresa, plan y fecha');
  const g = (await getDoc('tenants/gratis-co')).fields;
  ok(g.planStatus.stringValue === 'regalo' && g.promo.mapValue.fields.via.stringValue === 'admin', 'queda registrado que lo aplicó la administración');
  ok(await noOverflow(page), 'Plan de la administración sin desbordes');
  await page.setViewportSize({ width: 390, height: 844 }); await page.reload(); await page.waitForSelector('#acmail', { timeout: 20000 });
  ok(await noOverflow(page), 'Plan de la administración sin desbordes en celular');
  const code = (await getDoc('promoCodes/MAPA2027')).fields; ok(code.redeemed.integerValue === '4', 'el código cuenta 4 canjes: ' + code.redeemed.integerValue);

  console.log('7 · Administración: crear, editar y reportar códigos');
  await page.setViewportSize({ width: 1280, height: 900 }); await page.reload(); await page.waitForSelector('#bzclist .bz-crow', { timeout: 20000 });
  let lt = await page.textContent('#bzclist');
  ok(/MAPA2027/.test(lt) && /Regalo Mapa 2027/.test(lt) && /Emprendé por 12 meses/.test(lt), 'la lista muestra MAPA2027 con su origen, plan y meses');
  const rowOf = async c => page.$eval(`[data-crep="${c}"]`, b => b.closest('.bz-crow').textContent.replace(/\s+/g, ' '));
  ok(/4\s*canjes/.test(await rowOf('MAPA2027')) && /Activo/.test(await rowOf('MAPA2027')), 'MAPA2027: activo con 4 canjes');
  ok(/Vencido/.test(await rowOf('VIEJO')), 'un código pasado de fecha figura como Vencido');
  await page.click('#bzcnew'); await page.waitForSelector('#kcode');
  await page.click('#kok'); ok(/3 a 30/.test(await page.textContent('#layer')), 'sin código no deja crear y explica el formato');
  await page.fill('#kcode', 'mapa2027'); await page.click('#kok'); await page.waitForFunction(() => /Ya existe/.test(document.querySelector('#layer').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/Ya existe un código MAPA2027/.test(await page.textContent('#layer')), 'no deja crear un código que ya existe (no se pisa)');
  await page.fill('#kcode', 'verano27'); await page.selectOption('#kplan', 'equipo'); await page.fill('#kmon', '3'); await page.fill('#kby', '2027-03-31'); await page.fill('#kcap', '10');
  await page.fill('#kcamp', 'Promo de verano'); await page.fill('#korig', 'Verano 2027');
  await page.click('#kok'); await page.waitForFunction(() => !document.querySelector('#kcode') && /VERANO27/.test((document.querySelector('#bzclist') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => {});
  const v = (await getDoc('promoCodes/VERANO27') || {}).fields || {};
  ok(v.plan && v.plan.stringValue === 'equipo' && v.months.integerValue === '3' && v.cap.integerValue === '10' && v.origin.stringValue === 'Verano 2027' && v.status.stringValue === 'activo' && v.redeemBy.timestampValue.startsWith('2027-04-01T02:59:59'), 'crea VERANO27: Equipo 3 meses, cupo 10, canje hasta el 31/03/2027 (fin del día en Córdoba)');
  ok(/de 10 canjes/.test(await rowOf('VERANO27')), 'la lista muestra el cupo');
  const vv = await fetch(FN + '/codigo-ver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'VERANO27' }) }); ok(vv.status === 200, 'el código nuevo ya se puede usar');
  await page.click('[data-cedit="VERANO27"]'); await page.waitForSelector('#kst');
  ok(await page.$eval('#kcode', i => i.disabled) && await page.inputValue('#kby') === '2027-03-31' && await page.inputValue('#kmon') === '3', 'Editar trae los datos y no deja cambiar el código');
  await page.selectOption('#kst', 'pausado'); await page.click('#kok'); await page.waitForFunction(() => !document.querySelector('#kst'), null, { timeout: 10000 }).catch(() => {});
  await page.waitForFunction(() => /Pausado/.test((document.querySelector('[data-crep="VERANO27"]') || { closest: () => ({ textContent: '' }) }).closest('.bz-crow').textContent), null, { timeout: 10000 }).catch(() => {});
  ok(/Pausado/.test(await rowOf('VERANO27')), 'pausar lo muestra Pausado');
  ok((await fetch(FN + '/codigo-ver', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'VERANO27' }) })).status === 409, 'pausado ya no se puede canjear');
  ok((await getDoc('promoCodes/MAPA2027')).fields.redeemed.integerValue === '4', 'editar otro código no toca los canjes de MAPA2027');
  // Reporte
  await page.click('[data-crep="MAPA2027"]'); await page.waitForSelector('#layer table.t', { timeout: 15000 });
  const rt = (await page.textContent('#layer')).replace(/\s+/g, ' ');
  ok(/Canjes\s*4/.test(rt) && /Con el regalo vigente\s*3/.test(rt) && /Ya pagan un plan\s*0/.test(rt) && /1 por el link · 2 escribieron el código · 1 los aplicó la administración/.test(rt) && /Terminó el regalo: plan Gratis/.test(rt), 'reporte: 4 canjes, 3 vigentes (a una ya se le terminó), 0 pagan, y cómo llegaron');
  ok(/Gratis Co/.test(rt) && /gratis@codigos\.test/.test(rt) && /Lo aplicó la administración/.test(rt) && /Link Co/.test(rt), 'reporte: cada cuenta con su mail y cómo llegó');
  await wait(500); await shot(page, '8-reporte');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bzrcsv')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  ok(dl.suggestedFilename() === 'codigo-mapa2027.csv' && csv.split('\n').length === 5 && /"Gratis Co";"gratis@codigos\.test";"Lo aplicó la administración"/.test(csv) && /Fecha de canje/.test(csv), 'Descargar CSV baja las 4 cuentas con sus datos');
  await page.setViewportSize({ width: 390, height: 844 }); await wait(300);
  ok(await noOverflow(page), 'reporte sin desbordes en celular'); await shot(page, '9-reporte-cel');
  await page.$eval('#layer .modal-foot [data-close]', x => x.click()); await page.$eval('[data-cedit="MAPA2027"]', x => x.click()); await page.waitForSelector('#kst');
  ok(await noOverflow(page), 'formulario del código sin desbordes en celular'); await shot(page, '10-form-cel');
  await page.$eval('#layer .modal-foot [data-close]', x => x.click()); await wait(300);
  ok(await noOverflow(page), 'lista de códigos sin desbordes en celular');
  await page.context().close();
  page = await ctx(); await login(page, 'gratis@codigos.test'); await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('.card', { timeout: 20000 }); await wait(800);
  ok(!(await page.$('#bzcodes')) && !(await page.$('#acmail')), 'una cuenta común no ve la administración de códigos');
  const forb = await page.evaluate(async () => { try { await cuentaPost('codigos-lista', {}, await C.user.getIdToken()); return 'pasó'; } catch (e) { return e.message; } });
  ok(/Solo la administración/.test(forb), 'y el servidor se lo rechaza aunque lo intente a mano');
  await page.context().close();

  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
