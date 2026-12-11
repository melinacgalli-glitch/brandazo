// Planes (etapa 2): registro → «Creá tu empresa» → 14 días de prueba de Equipo → vence → Gratis con límites.
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-planes.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const get = p => fetch(`${FS}/${p}`, { headers: H }).then(r => r.json());
const list = p => fetch(`${FS}/${p}?pageSize=100`, { headers: H }).then(r => r.json()).then(j => j.documents || []);
const patch = (p, fields, mask) => fetch(`${FS}/${p}?${mask.map(m => 'updateMask.fieldPaths=' + m).join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields }) });
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
(async () => {
  const EMAIL = 'nueva@estudio.test';
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '?emu=1#/registro'); await page.waitForSelector('#pw2');
  await page.fill('#em', EMAIL); await page.fill('#pw2', 'Clave-segura-2026'); await page.check('#tos'); await page.click('#f button.btn-primary'); await page.waitForSelector('#vok');
  let vc; for (let i = 0; i < 40 && !vc; i++) { vc = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(c => c.email === EMAIL); if (!vc) await new Promise(r => setTimeout(r, 250)); }
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: vc.oobCode }) });
  await page.click('#vok'); await page.waitForSelector('#cnew', { timeout: 20000 });
  ok(/Creá tu empresa/.test(await page.textContent('h1')) && /14 días de prueba del plan Equipo/.test(await page.textContent('#root')), 'sin empresa: ofrece crearla con 14 días de prueba de Equipo');

  await page.click('#cnew'); ok(/Escribí el nombre/.test(await page.textContent('#root')), 'pide el nombre');
  await page.fill('#cnn', 'Estudio Norte'); await page.click('#cnew'); await page.waitForSelector('.app', { timeout: 20000 });
  const ts = await list('tenants'); const t = ts.find(d => d.fields.name && d.fields.name.stringValue === 'Estudio Norte');
  ok(t && t.fields.plan.stringValue === 'equipo' && t.fields.planStatus.stringValue === 'prueba', 'la empresa queda en prueba del plan Equipo');
  const tid = t.name.split('/').pop();
  const endMs = Date.parse(t.fields.trialEndsAt.timestampValue); ok(Math.abs(endMs - Date.now() - 14 * 864e5) < 120e3, 'la prueba vence en 14 días');
  const mem = await get(`tenants/${tid}/members/${(await list(`tenants/${tid}/members`))[0].name.split('/').pop()}`);
  ok(mem.fields.role.stringValue === 'Dueño' && mem.fields.email.stringValue === EMAIL, 'quien la crea queda como Dueño');
  ok(/Prueba Equipo: 14 días/.test(await page.textContent('.app')), 'la barra muestra los días de prueba');
  await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('.bz-uses');
  ok(/te quedan\s*14 días/.test(await page.textContent('.app')), 'Plan y facturación muestra la prueba y el uso');

  // El navegador no puede cambiarse el plan
  const forged = await page.evaluate(async tid => { try { await fbDb.doc(`tenants/${tid}`).update({ plan: 'pro', planStatus: 'activo' }); return 'ok'; } catch (e) { return e.code; } }, tid);
  ok(forged === 'permission-denied', 'el navegador no puede cambiarse el plan');
  // Una segunda empresa no entra en Equipo
  const second = await page.evaluate(async () => { try { await cuentaPost('empresa', { name: 'Otra' }, await C.user.getIdToken()); return 'ok'; } catch (e) { return e.code; } });
  ok(second === 'PLAN_LIMIT', 'una segunda empresa pide plan Pro');

  // Vence la prueba → Gratis
  await patch(`tenants/${tid}`, { trialEndsAt: { timestampValue: new Date(Date.now() - 60e3).toISOString() } }, ['trialEndsAt']);
  await page.goto(BASE + '?emu=1#/app/inicio'); await page.reload(); await page.waitForSelector('.app', { timeout: 20000 });
  ok(/Terminó la prueba: plan Gratis/.test(await page.textContent('.app')), 'al vencer, la barra avisa que pasó a Gratis');
  await page.evaluate(() => inviteModal()); await page.waitForSelector('#layer .modal');
  ok(/Llegaste al límite de tu plan/.test(await page.textContent('#layer')) && /1 usuario/.test(await page.textContent('#layer')), 'Gratis: no deja invitar a una segunda persona');
  await page.evaluate(() => closeLayer());
  const units = await page.evaluate(() => { S.brands.push({ name: 'Unidad A', color: '#000' }); brandModal(); const t = document.querySelector('#layer').textContent; closeLayer(); S.brands.pop(); return t; });
  ok(/Llegaste al límite/.test(units), 'Gratis: no deja crear una segunda unidad');
  const contents = await page.evaluate(() => { const d = iso(new Date()), n = M().contents.length; for (let i = 0; i < 20; i++) M().contents.push({ id: 'x' + i, title: 'x', date: d, status: 'Idea' }); contentEditor(null, d); const t = document.querySelector('#layer').textContent; closeLayer(); M().contents.splice(n); return t; });
  ok(/20 contenidos por mes/.test(contents), 'Gratis: tope de 20 contenidos en el mes');
  const srv = await page.evaluate(async tid => { const tok = await C.user.getIdToken(); const call = async body => { const r = await fetch(MAN_API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ tenantId: tid, ...body }) }); return (await r.json()).error || {}; };
    return { mail: (await call({ kind: 'mail-test', draft: { subject: 'Hola', body: 'Hola' } })).code, venta: (await call({ kind: 'subscription', contact: { name: 'Ana', phone: '3515550000' } })).code,
      auto: (await call({ kind: 'auto-save', config: { enabled: true } })).code }; }, tid);
  ok(srv.mail === 'PLAN_LIMIT', 'Gratis: el servidor no deja mandar mails');
  ok(srv.venta === 'PLAN_LIMIT', 'Gratis: el servidor no deja cargar ventas');
  ok(srv.auto === 'PLAN_LIMIT', 'Gratis: el servidor no deja prender automatizaciones');
  const kept = await list(`tenants/${tid}/members`); ok(kept.length === 1, 'al pasar a Gratis no se borra nada');

  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(BASE + '#/app/config/plan'); await page.waitForSelector('.bz-uses');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 392), 'Plan y facturación sin desbordes en celular');
  // Pago con link de Mercado Pago (uno por plan)
  const pays = await page.$$eval('[data-bzpay]', x => x.map(b => b.dataset.bzpay));
  ok(pays.join('|') === 'emprende|equipo|pro', 'cada plan pago tiene su botón para pagar: ' + pays.join(', '));
  const links = {};
  for (const k of pays) { await page.click(`[data-bzpay="${k}"]`); await page.waitForSelector('#bzpgo'); links[k] = await page.getAttribute('#bzpgo', 'href');
    if (k === 'pro') { const m = decodeURIComponent(await page.getAttribute('#bzpmail', 'href')); ok(/Pagué el plan Pro/.test(m) && m.includes(tid) && /se activa a mano/.test(await page.textContent('#layer')), 'el aviso de pago lleva la empresa y el plan, y explica que se activa a mano'); }
    await page.evaluate(() => closeLayer()); }
  ok(links.emprende === 'https://mpago.la/265e8G4' && links.equipo === 'https://mpago.la/1Ge9xru' && links.pro === 'https://mpago.la/2K7f9nE', 'cada botón abre el link de su plan');
  ok(!/todavía no está habilitado/.test(await page.textContent('#main')), 'ya no dice que el pago no está habilitado');
  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
