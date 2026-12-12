// Seguridad (auditoría 12/12/2026), con el servidor de verdad (emuladores) y un navegador real:
// 1) textos guardados con código no se ejecutan (aunque ya estén en la base) y las reglas rechazan guardarlos;
// 2) una invitación sirve una sola vez: quien fue quitado no vuelve a entrar;
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-seguridad.js"
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo', T = 'seg-co';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); });
const exists = async p => (await fetch(`${FS}/${p}`, { headers: H })).ok;
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PW = 'Clave-segura-2026', J = v => ({ json: JSON.stringify(v), by: 'seed' });
const X = n => `<img src=x onerror="window.__x=(window.__x||[]).concat('${n}')">`;

(async () => {
  const PEOPLE = [['u-d', 'duena@seg.test', 'Dueña'], ['u-a', 'ati@seg.test', 'Ati'], ['u-i', 'inv@seg.test', 'Inés']];
  for (const [uid, email, name] of PEOPLE) await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid, email, password: PW, displayName: name, emailVerified: true }) });
  await put(`tenants/${T}`, { name: 'Seg Co', ownerUid: 'u-d', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put(`tenants/${T}/members/u-d`, { uid: 'u-d', email: 'duena@seg.test', name: 'Dueña', role: 'Dueño', status: 'Activo' });
  await put(`tenants/${T}/members/u-a`, { uid: 'u-a', email: 'ati@seg.test', name: 'Ati', role: 'Atención', status: 'Activo' });
  const D0 = new Date().toISOString().slice(0, 10);
  // Datos con código que ya estuvieran guardados (escritos por fuera de las reglas): el navegador no los ejecuta
  await put(`tenants/${T}/state/base`, J({ workspaces: [{ name: 'General' }], brands: [{ name: 'Unidad A', color: '#FF2D87' }], integrations: {}, demo: false }));
  await put(`tenants/${T}/state/log`, J({ activity: [{ t: 'Algo', when: X('log') }], audit: [] }));
  await put(`tenants/${T}/state/m_contents`, J([{ id: 'c1" onmouseover="window.__x=1', title: 'Pieza', format: 'Post', channel: 'Instagram', brand: 'Unidad A', status: 'Idea', owner: 'Ati', date: D0, time: X('time'), copy: 'Texto <b>negrita</b>', hashtags: '', cta: '', files: [{ n: 'a.png', s: X('file'), t: 'img', url: 'javascript:window.__x=9' }], comments: [{ who: 'Ati', text: 'hola', when: X('com') }], metrics: null }]));
  await put(`tenants/${T}/state/m_funnels`, J([{ id: 'f1', name: 'Funnel', brand: 'Unidad A', goal: '1" autofocus onfocus="window.__x=(window.__x||[]).concat(\'goal\')', goalType: 'Ventas', stages: [], scenarios: { cons: { rates: [] }, esp: { rates: [] }, opt: { rates: [] } }, active: 'esp', campaigns: [], history: [] }]));

  const b = await chromium.launch(); const errs = [];
  const login = async (email, sel = '.app') => { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(email + ': ' + e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' '))); pg.on('dialog', d => d.dismiss());
    await pg.goto(BASE + '?emu=1#/login'); await pg.waitForSelector('#f'); await pg.fill('#em', email); await pg.fill('#pw', PW); await pg.click('#f button.btn-primary');
    await pg.waitForSelector(sel, { timeout: 20000 }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await wait(700); };

  // ---------- 1. Textos con código ----------
  const Dn = await login('duena@seg.test');
  await go(Dn, '#/app/inicio'); await go(Dn, '#/app/contenidos/calendario'); await go(Dn, '#/app/contenidos/lista');
  await Dn.evaluate(() => { const c = M().contents[0]; if (c) contentEditor(c); }); await wait(600);
  await Dn.evaluate(() => closeLayer && closeLayer()); await go(Dn, '#/app/config/actividad'); await go(Dn, '#/app/estrategia/funnel'); await wait(500);
  const xs = await Dn.evaluate(() => window.__x);
  ok(xs === undefined, 'la Dueña abre Inicio, Contenidos, la pieza, la actividad y el funnel: no se ejecuta nada' + (xs !== undefined ? ' [' + JSON.stringify(xs) + ']' : ''));
  const c = await Dn.evaluate(() => M().contents[0]);
  ok(c && !/["<]/.test(c.id) && !/<img/.test(c.time) && c.files[0].url === '' && /‹b>negrita/.test(c.copy), 'los textos quedan neutralizados al leerlos (id sin comillas, sin etiquetas, link javascript: vacío): ' + JSON.stringify(c && { id: c.id, time: c.time, copy: c.copy }));
  // Atención intenta guardar código desde el navegador: las reglas lo rechazan
  const A = await login('ati@seg.test');
  const w = await A.evaluate(async () => { try { await fbDb.doc(`tenants/${S.company.tid}/state/log`).set({ json: JSON.stringify({ activity: [{ t: 'x', when: '<img src=x onerror=alert(1)>' }], audit: [] }), by: C.user.uid, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); return 'ok'; } catch (e) { return e.code; } });
  ok(w === 'permission-denied', 'Atención no puede guardar etiquetas HTML en los datos de la empresa (' + w + ')');
  const w2 = await A.evaluate(async () => { try { await fbDb.doc(`tenants/${S.company.tid}/state/log`).set({ json: JSON.stringify({ activity: [{ t: 'Hola «normal» <3', when: 'hoy' }], audit: [] }), by: C.user.uid, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); return 'ok'; } catch (e) { return e.code; } });
  ok(w2 === 'ok', 'un texto normal se sigue guardando (' + w2 + ')');
  // La app misma guarda sin problemas aunque la persona escriba algo con «<»
  await Dn.evaluate(() => { M().contents.push({ id: 'c2', title: 'Precio <USD 20', format: 'Post', channel: 'Instagram', brand: 'Unidad A', status: 'Idea', date: new Date().toISOString().slice(0, 10), files: [], comments: [] }); persist(); return flushCloud(); }); await wait(800);
  const saved = await (await fetch(`${FS}/tenants/${T}/state/m_contents`, { headers: H })).json();
  ok(saved.fields && /Precio ‹USD 20/.test(saved.fields.json.stringValue), 'si alguien escribe «<» seguido de letras, se guarda igual (como «‹»)');

  // ---------- 2. Invitación de un solo uso ----------
  await put(`invites/inv@seg.test__${T}`, { email: 'inv@seg.test', tenantId: T, tenantName: 'Seg Co', role: 'Admin', invitedBy: 'u-d', invitedByName: 'Dueña' });
  const I = await login('inv@seg.test'); await wait(800);
  ok(await exists(`tenants/${T}/members/u-i`) && !(await exists(`invites/inv@seg.test__${T}`)), 'al entrar, el servidor la suma al equipo y borra la invitación');
  ok(await I.evaluate(() => S.companies.some(c => c.name === 'Seg Co')), 'la invitada ve la empresa');
  // La Dueña la quita; ella intenta volver a entrar por su cuenta
  await fetch(`${FS}/tenants/${T}/members/u-i`, { method: 'DELETE', headers: H });
  const back = await I.evaluate(async t => { try { await fbDb.doc(`tenants/${t}/members/${C.user.uid}`).set({ uid: C.user.uid, email: C.user.email, role: 'Admin', status: 'Activo' }); return 'ok'; } catch (e) { return e.code; } }, T);
  ok(back === 'permission-denied', 'quitada del equipo, no puede volver a agregarse sola (' + back + ')');
  await I.reload(); await I.waitForSelector('.app, #cnew', { timeout: 20000 }); await wait(800);
  ok(!(await exists(`tenants/${T}/members/u-i`)), 'al volver a entrar a Brandazo tampoco vuelve al equipo');

  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
