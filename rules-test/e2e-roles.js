// Roles (11/12/2026): qué ve y qué puede hacer cada rol, con el servidor de verdad (emuladores) y clics reales.
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only functions,auth,firestore --project brandazo "node rules-test/e2e-roles.js"
const { chromium } = require('playwright');
const { apHash } = require('../scripts/roles-migracion.js');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo', T = 'rol-co';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const val = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { integerValue: String(v) };
const put = (p, o) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)])) }) }).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); });
const state = async part => { const d = await (await fetch(`${FS}/tenants/${T}/state/${part}`, { headers: H })).json(); return d.fields ? JSON.parse(d.fields.json.stringValue) : null; };
const PW = 'Clave-segura-2026';
const PEOPLE = [['u-d', 'duena@rol.test', 'Dueña', 'Dueño'], ['u-m', 'mica@rol.test', 'Mica', 'Marketing'], ['u-c', 'caro@rol.test', 'Caro', 'Contenido'], ['u-v', 'vale@rol.test', 'Vale', 'Ventas']];
const D0 = new Date().toISOString().slice(0, 10);
const piece = (id, title, status, owner) => ({ id, title, format: 'Post', channel: 'Instagram', brand: 'Unidad A', status, owner, date: D0, time: '12:00', copy: 'Texto de ' + title, hashtags: '', cta: '', files: [], comments: [], campaign: '', objective: 'o1', metrics: null });

(async () => {
  for (const [uid, email, name] of PEOPLE) await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid, email, password: PW, displayName: name, emailVerified: true }) });
  await put(`tenants/${T}`, { name: 'Rol Co', ownerUid: 'u-d', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  for (const [uid, email, name, role] of PEOPLE) await put(`tenants/${T}/members/${uid}`, { uid, email, name, role, status: 'Activo' });
  const r1 = piece('r1', 'En revisión de Caro', 'Revisión', 'Caro'), a1 = piece('a1', 'Aprobado de verdad', 'Aprobado', 'Caro'), f1 = piece('f1', 'Aprobado trucho', 'Aprobado', 'Caro');
  const J = v => ({ json: JSON.stringify(v), by: 'seed' });
  await put(`tenants/${T}/state/base`, J({ workspaces: [{ name: 'General' }], brands: [{ name: 'Unidad A', color: '#FF2D87' }], integrations: {}, plan: 'Pro', demo: false, activity: [{ t: 'Vieja', when: 'antes' }] }));
  await put(`tenants/${T}/state/m_contents`, J([r1, a1, f1]));
  await put(`tenants/${T}/state/m_approvals`, J([{ id: 'ap1', at: new Date().toISOString(), by: 'Dueña', kind: 'pieza', decision: 'aprobada', targetId: 'a1', hash: apHash(a1) }]));
  await put(`tenants/${T}/state/m_objectives`, J([{ id: 'o1', name: 'Objetivo 1', brand: 'Unidad A', kpis: [] }]));

  const b = await chromium.launch(); const errs = [];
  const login = async email => { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(email + ': ' + e.message));
    await pg.goto(BASE + '?emu=1#/login'); await pg.waitForSelector('#f'); await pg.fill('#em', email); await pg.fill('#pw', PW); await pg.click('#f button.btn-primary');
    await pg.waitForSelector('.app', { timeout: 20000 }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await wait(500); };
  const toasts = pg => pg.textContent('#toasts').catch(() => '');

  // ---------- Creador/a de contenido ----------
  const C = await login('caro@rol.test');
  ok(!(await C.$('.side a[href="#/app/crm"]')), 'Creador/a de contenido: no ve CRM en el menú');
  await go(C, '#/app/crm'); ok(/Sin acceso/.test(await C.textContent('#main')), 'Creador/a de contenido: si entra al CRM por la dirección, ve «Sin acceso»');
  await go(C, '#/app/contenidos/lista');
  const st = await C.evaluate(() => Object.fromEntries(M().contents.map(c => [c.id, c.status])));
  ok(st.a1 === 'Aprobado' && st.f1 === 'Revisión', `un «Aprobado» sin aprobación registrada se ve en revisión; el aprobado de verdad sigue aprobado (${JSON.stringify(st)})`);
  await C.evaluate(() => contentEditor(M().contents.find(c => c.id === 'r1'))); await C.waitForSelector('#layer [data-act]');
  ok(!(await C.$('#layer [data-act="approve"]')) && /Esperando la aprobación/.test(await C.textContent('#layer')), 'Creador/a de contenido: no puede aprobar (no ve «Aprobar»)');
  await C.evaluate(() => closeLayer());
  await go(C, '#/app/estrategia'); ok(!!(await C.$('.bz-ro-note')), 'Creador/a de contenido: la estrategia se ve en solo lectura');
  const objBefore = JSON.stringify(await state('m_objectives'));
  await C.evaluate(() => { M().objectives.push({ id: 'trucho', name: 'Lo cambio igual', brand: 'Unidad A' }); return flushCloud(); }); await wait(600);
  ok(JSON.stringify(await state('m_objectives')) === objBefore && !(await C.evaluate(() => M().objectives.some(o => o.id === 'trucho'))), 'aunque lo intente por fuera de la pantalla, la estrategia no cambia (y se descarta en su pantalla)');
  const tc = await toasts(C); ok(/no puede cambiar la estrategia/.test(tc), 'le avisa que su rol no puede cambiar la estrategia' + (/no puede cambiar la estrategia/.test(tc) ? '' : ' [' + tc + ']'));
  // Cambia una pieza aprobada: vuelve a revisión
  await go(C, '#/app/contenidos/lista');
  await C.evaluate(() => { const c = M().contents.find(x => x.id === 'a1'); c.copy = 'Texto cambiado por Caro'; persist(); render(); return flushCloud(); }); await wait(600);
  const a1s = (await state('m_contents')).find(c => c.id === 'a1');
  ok(a1s.copy === 'Texto cambiado por Caro' && a1s.status === 'Revisión', `si cambia una pieza aprobada, queda guardada «En revisión» (${a1s.status})`);
  const log0 = await state('m_approvals');
  ok(log0.length === 1, 'Creador/a de contenido no escribe en el registro de aprobaciones');

  // ---------- Ventas ----------
  const V = await login('vale@rol.test');
  ok(!!(await V.$('.side a[href="#/app/crm"]')), 'Ventas: ve el CRM');
  await go(V, '#/app/contenidos/lista'); ok(!!(await V.$('.bz-ro-note')), 'Ventas: contenidos en solo lectura');
  const n0 = await V.evaluate(() => M().contents.length);
  const nb = await V.$('#newc'); if (nb) await nb.click(); await wait(300);
  ok((await V.evaluate(() => M().contents.length)) === n0 && !(await V.$('#layer .modal')), 'Ventas: «Nuevo contenido» no hace nada');
  const tv = await toasts(V); ok(/Solo lectura/.test(tv), 'Ventas: le explica que es solo lectura' + (nb ? '' : ' (no encontró el botón)') + (/Solo lectura/.test(tv) ? '' : ' [' + tv + ']'));

  // ---------- Responsable de Marketing ----------
  const M_ = await login('mica@rol.test');
  await go(M_, '#/app/estrategia'); ok(!(await M_.$('.bz-ro-note')), 'Responsable de Marketing: edita la estrategia');
  await go(M_, '#/app/contenidos/lista');
  await M_.evaluate(() => contentEditor(M().contents.find(c => c.id === 'r1'))); await M_.waitForSelector('#layer [data-act="approve"]');
  await M_.click('#layer [data-act="approve"]'); await wait(300); await M_.evaluate(() => flushCloud()); await wait(800);
  const [cs, log] = [await state('m_contents'), await state('m_approvals')];
  const e = log.find(x => x.targetId === 'r1' && x.kind === 'pieza');
  ok(cs.find(c => c.id === 'r1').status === 'Aprobado' && e && e.decision === 'aprobada' && e.hash === apHash(cs.find(c => c.id === 'r1')) && e.byUid === 'u-m',
    'Responsable de Marketing aprueba: queda el contenido aprobado y la aprobación anotada con la huella de esa versión');
  // Caro lo ve aprobado (en vivo)
  let live = false; for (let i = 0; i < 20 && !live; i++) { live = await C.evaluate(() => (M().contents.find(c => c.id === 'r1') || {}).status === 'Aprobado'); if (!live) await wait(300); }
  ok(live, 'quien lo creó lo ve aprobado sin recargar');

  // ---------- Dueño ----------
  const Dn = await login('duena@rol.test');
  await go(Dn, '#/app/config/usuarios'); await wait(800);
  const usr = await Dn.textContent('#main');
  ok(/Creador\/a de contenido/.test(usr) && /Responsable de Marketing/.test(usr), 'Configuración → Usuarios muestra los nombres nuevos de los roles');
  await go(Dn, '#/app/config/roles'); ok(/Creador\/a de contenido/.test(await Dn.textContent('#main')) && !/Crear rol/.test(await Dn.textContent('#main')), 'Configuración → Roles muestra la tabla real, sin «Crear rol»');
  await Dn.evaluate(() => inviteModal()); await Dn.waitForSelector('#layer .invite-row');
  await Dn.fill('#layer .invite-row input', 'nuevo@rol.test'); await Dn.selectOption('#layer .invite-row select', 'Contenido'); await Dn.click('#ok'); await wait(1500);
  const inv = await (await fetch(`${FS}/invites/nuevo@rol.test__${T}`, { headers: H })).json();
  ok(inv.fields && inv.fields.role.stringValue === 'Contenido', 'invitar pasa por el servidor y guarda el rol nuevo');
  await Dn.evaluate(() => flushCloud()); await wait(500);
  const lg = await state('log'); ok(lg && lg.activity.some(a => /Invitaste a nuevo@rol\.test como Creador\/a de contenido/.test(a.t)), 'la actividad se guarda aparte (parte «log»)');

  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
