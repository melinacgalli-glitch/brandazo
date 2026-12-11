// Trabajo en equipo: dos pestañas de la misma empresa cargan a la vez y no se pisan; los cambios se ven en vivo.
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-equipo.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const get = p => fetch(`${FS}/${p}`, { headers: H }).then(r => r.json());
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const EMAIL = 'equipo@estudio.test', PW = 'Clave-segura-2026';
  const b = await chromium.launch(); const errs = [];
  const A = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); A.on('pageerror', e => errs.push(e.message));
  await A.goto(BASE + '?emu=1#/registro'); await A.waitForSelector('#pw2');
  await A.fill('#em', EMAIL); await A.fill('#pw2', PW); await A.check('#tos'); await A.click('#f button.btn-primary'); await A.waitForSelector('#vok');
  let vc; for (let i = 0; i < 40 && !vc; i++) { vc = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(c => c.email === EMAIL); if (!vc) await wait(250); }
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:update?key=x`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oobCode: vc.oobCode }) });
  await A.click('#vok'); await A.waitForSelector('#cnew', { timeout: 20000 }); await A.fill('#cnn', 'Estudio Equipo'); await A.click('#cnew'); await A.waitForSelector('.app', { timeout: 20000 });
  const tid = await A.evaluate(() => S.company.tid);
  // Contenido inicial guardado por A
  await A.evaluate(() => { const d = iso(new Date()); M().contents.push({ id: 'base1', title: 'Base', date: d, status: 'Idea', format: 'Post', channel: 'Instagram', brand: '' }); return flushCloud(); });

  const B = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); B.on('pageerror', e => errs.push(e.message));
  await B.goto(BASE + '?emu=1#/login'); await B.waitForSelector('#f'); await B.fill('#em', EMAIL); await B.fill('#pw', PW); await B.click('#f button.btn-primary');
  await B.waitForSelector('.app', { timeout: 20000 }); await B.goto(BASE + '?emu=1#/app/contenidos/lista'); await B.waitForSelector('.app');
  ok(await B.evaluate(() => M().contents.some(c => c.id === 'base1')), 'la segunda pestaña ve lo que guardó la primera');

  // A suma uno: B (sin cambios propios) lo recibe en vivo, sin recargar
  await A.evaluate(() => { M().contents.push({ id: 'deA', title: 'De A', date: iso(new Date()), status: 'Idea', format: 'Post', channel: 'Instagram', brand: '' }); return flushCloud(); });
  let live = false; for (let i = 0; i < 30 && !live; i++) { live = await B.evaluate(() => M().contents.some(c => c.id === 'deA')); if (!live) await wait(300); }
  ok(live, 'los cambios de otra persona se ven solos, sin recargar');

  // Las dos cargan a la vez sobre una copia vieja: B no se entera de C antes de guardar
  await B.evaluate(() => { watchState = () => {}; if (C.watchUnsub) C.watchUnsub(); C.watchUnsub = null; });
  await A.evaluate(() => { M().contents.push({ id: 'deA2', title: 'De A (2)', date: iso(new Date()), status: 'Idea', format: 'Post', channel: 'Instagram', brand: '' }); M().contents.find(c => c.id === 'base1').title = 'Base editada por A'; return flushCloud(); });
  await B.evaluate(() => { M().contents.push({ id: 'deB', title: 'De B', date: iso(new Date()), status: 'Idea', format: 'Post', channel: 'Instagram', brand: '' }); M().contents.find(c => c.id === 'deA').status = 'Borrador'; return flushCloud(); });
  const saved = JSON.parse((await get(`tenants/${tid}/state/m_contents`)).fields.json.stringValue);
  const ids = saved.map(c => c.id);
  ok(['base1', 'deA', 'deA2', 'deB'].every(x => ids.includes(x)), 'no se pierde nada: quedan los contenidos de las dos personas (' + ids.join(', ') + ')');
  ok(saved.find(c => c.id === 'base1').title === 'Base editada por A', 'queda el cambio de A en un contenido que B no tocó');
  ok(saved.find(c => c.id === 'deA').status === 'Borrador', 'queda el cambio de B en otro contenido');
  ok(await B.evaluate(() => M().contents.some(c => c.id === 'deA2')), 'la pestaña de B suma lo de A al guardar');
  ok(/otra persona del equipo/.test(await B.textContent('#toasts')), 'avisa que se sumaron cambios de otra persona');

  // Borrar en una pestaña no revive en la otra
  await A.reload(); await A.waitForSelector('.app', { timeout: 20000 });
  await A.evaluate(() => { const a = M().contents; a.splice(a.findIndex(c => c.id === 'deB'), 1); return flushCloud(); });
  await B.evaluate(() => { M().contents.find(c => c.id === 'base1').owner = 'B'; return flushCloud(); });
  const after = JSON.parse((await get(`tenants/${tid}/state/m_contents`)).fields.json.stringValue).map(c => c.id);
  ok(!after.includes('deB') && after.includes('base1'), 'lo que una persona borró no vuelve por el guardado de la otra (' + after.join(', ') + ')');
  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
