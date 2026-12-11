// Revisa que una empresa cargada desde un plan (partes de estado en un JSON) se vea sin errores en cada pantalla.
// Uso: PARTES=/ruta/partes.json firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-carga-plan.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const put = (p, f) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) });
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
(async () => {
  const parts = JSON.parse(require('fs').readFileSync(process.env.PARTES, 'utf8')), EMAIL = 'mel@prueba.test', TID = 'melprueba';
  await put(`tenants/${TID}`, { plan: { stringValue: 'pro' }, planStatus: { stringValue: 'cortesia' }, name: { stringValue: 'Mel Galli' } });
  await put(`invites/${EMAIL}__${TID}`, { email: { stringValue: EMAIL }, tenantId: { stringValue: TID }, tenantName: { stringValue: 'Mel Galli' }, role: { stringValue: 'Dueño' }, invitedBy: { stringValue: 'alta' } });
  for (const [k, j] of Object.entries(parts)) await put(`tenants/${TID}/state/${k}`, { json: { stringValue: j }, by: { stringValue: 'alta' } });
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 4).join(' | ')));
  await page.goto(BASE + '?emu=1#/registro'); await page.waitForSelector('#pw2');
  await page.fill('#em', EMAIL); await page.fill('#pw2', 'Clave-segura-2026'); await page.check('#tos'); await page.click('#f button.btn-primary'); await page.waitForSelector('#vok');
  let vc; for (let i = 0; i < 40 && !vc; i++) { vc = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(c => c.email === EMAIL); if (!vc) await new Promise(r => setTimeout(r, 250)); }
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: vc.oobCode }) });
  await page.click('#vok'); await page.waitForSelector('.app', { timeout: 20000 });
  const pages = [['estrategia/resumen', /consultorías/i], ['estrategia/okr', /Consultorías vendidas/], ['estrategia/personas', /La que está por arrancar/], ['estrategia/posicionamiento', /experiencia real/], ['estrategia/funnel', /Descarga del ebook/],
    ['estrategia/planes', /ebook/i], ['estrategia/presupuesto', /900\.000/], ['campanas', /Visitas al perfil/], ['marca', /melgalli|Plan_Q1/i]];
  for (const [r, re] of pages) { await page.goto(BASE + '#/app/' + r); await page.waitForTimeout(1500); const t = await page.textContent('#root');
    ok(re.test(t), `${r}: se ve (${re})`); if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/mel-${r.replace('/', '-')}.png`, fullPage: true }); }
  ok(!errs.length, 'sin errores en la página ' + errs.join(' | '));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
