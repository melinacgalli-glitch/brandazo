// Campañas: crear campañas desde el archivo de Meta (Ads Manager) o Google Ads, sin duplicar, y asignarles el objetivo de venta después.
// El archivo de prueba copia las columnas del export real de Meta en español (resumen por campaña, sin desglose por día).
// Desde la raíz, con el sitio en 8412: firebase emulators:exec --only functions,auth,firestore,storage --project brandazo "node rules-test/e2e-campanas-importar.js"
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.BASE || 'http://localhost:8412/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) }).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); });
const getDoc = async p => { const d = await (await fetch(`${FS}/${p}`, { headers: H })).json(); return d.fields ? d : null; };
const state = async (t, part) => { const d = await getDoc(`tenants/${t}/state/${part}`); return d ? JSON.parse(d.fields.json.stringValue) : null; };
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PW = 'Clave-segura-2026', J = v => ({ json: JSON.stringify(v), by: 'seed' });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cimp-'));
const shot = (pg, n) => process.env.SHOTS ? pg.screenshot({ path: `${process.env.SHOTS}/${n}.png` }) : null;

(async () => {
  const NOW = new Date(), pad = n => String(n).padStart(2, '0'), d = n => { const x = new Date(NOW); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: 'u-i', email: 'mel@imp.test', password: PW, displayName: 'Mel', emailVerified: true }) });
  const T = 'mel-imp';
  await put(`tenants/${T}`, { name: 'Mel Imp', ownerUid: 'u-i', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put(`tenants/${T}/members/u-i`, { uid: 'u-i', email: 'mel@imp.test', name: 'Mel', role: 'Dueño', status: 'Activo' });
  await put(`tenants/${T}/state/base`, J({ brands: [{ name: 'melgalli', color: '#7A3B44' }, { name: 'Estudio Lunar', color: '#FF6A00' }], workspaces: [{ name: 'General' }] }));
  await put(`tenants/${T}/state/m_objectives`, J([{ id: 'ob1', title: 'Vender 40 ebooks', period: 'Q1 2027', brand: 'melgalli', krs: [] }, { id: 'ob2', title: 'Clientas de consultoría', period: 'Q1 2027', brand: 'melgalli', krs: [] }]));
  await put(`tenants/${T}/state/m_campaigns`, J([]));

  // Mismas columnas que el export de Ads Manager en español (resumen del período, sin día)
  const head = '"Inicio del informe","Fin del informe","Nombre de la campaña","Entrega de la campaña","Configuración de atribución",Resultados,"Indicador de resultado",Alcance,Frecuencia,"Costo por resultados","Presupuesto del conjunto de anuncios","Tipo de presupuesto del conjunto de anuncios","Monto gastado (ARS)",Finalización,Impresiones,"CPM (costo por mil impresiones) (ARS)","Clics en el enlace",shop_clicks,"CPC (costo por clic en el enlace) (ARS)","CTR (porcentaje de clics en el enlace)","Clics (todos)","CTR (todos)","CPC (todos) (ARS)","Visitas a la página de destino","Costo por visita a la página de destino (ARS)","Resultados (iniciales)","Indicador de resultados (iniciales)"';
  const F = d(-30), TO = d(-1);
  const rows = [
    `${F},${TO},"Visitas al perfil · Reel",inactive,"7 días",336,profile_visit_view,6121,1.08,40.37,42723,Total,13564.94,${d(-10)},6666,2034.9,343,,39.5,5.1,341,5.1,39.7,,,,`,
    `${F},${TO},"Ebook por mensaje directo",inactive,"7 días",76,actions:onsite_conversion.messaging_conversation_started_7d,3428,1.52,411.03,"Con el presupuesto del conjunto de anuncios",0,31239.01,${d(-4)},5229,5974.1,185,,168.8,3.5,233,4.4,134.0,13,2403.0,,`,
    `${F},${TO},"Interacción con el posteo",inactive,"7 días",465,actions:post_engagement,1133,1.46,35.82,8000,Diario,16659.96,${d(20)},1658,10048.2,2,,8329.9,0.12,3,0.18,5553.3,,,,`,
    `${F},${TO},"Tráfico de diciembre",active,"1 día tras clic",23,profile_visit_view,759,1.05,41.07,"Con el presupuesto del conjunto de anuncios",0,944.68,${d(15)},797,1185.2,22,,42.9,2.7,22,2.7,42.9,,,,`,
    `${F},${TO},"Publicación de Instagram: Este tramo de mi camino...",inactive,"7 días",,,0,0,,16995,Diario,0,"En curso",0,0,,,,,0,0,0,,,,`,
    `${F},${TO},"Publicación de Instagram: Este tramo de mi camino...",inactive,"7 días",,,0,0,,17004,Diario,0,"En curso",0,0,,,,,0,0,0,,,,`,
    `${F},${TO},"Skin Care",inactive,"7 días",,,0,0,,"Con el presupuesto del conjunto de anuncios",0,0,${d(-50)},0,0,,,,,0,0,0,,,,`];
  const csv = path.join(TMP, 'campanas-meta.csv'); fs.writeFileSync(csv, [head, ...rows, ''].join('\n'));

  const b = await chromium.launch(); const errs = [];
  const login = async (email, vp = { width: 1280, height: 900 }) => { const ctx = await b.newContext({ viewport: vp }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' / ')));
    await pg.goto(BASE + '?emu=1#/login'); await pg.waitForSelector('#f'); await pg.fill('#em', email); await pg.fill('#pw', PW); await pg.click('#f button.btn-primary');
    await pg.waitForSelector('.app', { timeout: 20000 }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await wait(700); };
  const flush = async pg => { await pg.evaluate(async () => { for (let i = 0; i < 60; i++) { await flushCloud(); if (!C.flushing && !C.again) break; await new Promise(r => setTimeout(r, 250)); } await flushCloud(); }); await wait(400); };
  const camps = () => state(T, 'm_campaigns');
  const open = async (pg, btn, sel) => { for (let i = 0; i < 4; i++) { await pg.click(btn); try { await pg.waitForSelector(sel, { timeout: 2500 }); return; } catch (e) { await wait(400); } } throw new Error('no abrió ' + btn); };
  const upload = async (pg, btnSel, file) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click(btnSel)]); await fc.setFiles(file); await pg.waitForSelector('#ciok, #layer .alert-err', { timeout: 8000 }).catch(() => {}); await wait(300); };

  const M = await login('mel@imp.test'); if (process.env.DBG) M.on('console', m => console.log('CONSOLE', m.type(), m.text().slice(0, 300)));
  await M.waitForFunction(() => typeof S === 'object' && S.company && S.company.tid === 'mel-imp' && !C.loading && S.brands && S.brands.length === 2, null, { timeout: 15000 });

  console.log('1 · Lista vacía y «Nueva campaña» llevan a importar');
  await go(M, '#/app/campanas');
  ok(!!(await M.$('#main #cfimp')) && /importá las que ya tenés en Meta o Google/.test(await M.textContent('#main')), 'con la lista vacía se puede importar desde Meta o Google');
  await open(M, '#main [data-newcamp]', '#wimp');
  ok(/¿Ya la tenés en Meta o Google\?/.test(await M.textContent('#layer')), '«Nueva campaña» ofrece importarla desde el archivo');
  await M.click('#wimp'); await M.waitForSelector('#cipick');
  ok(/Importar campañas desde Meta o Google/.test(await M.textContent('#layer')) && /Identificador de la campaña/.test(await M.textContent('#layer')) && /«Inicio»/.test(await M.textContent('#layer')), 'abre la importación y recomienda sumar el identificador de la campaña');

  console.log('2 · El archivo crea las campañas');
  if (process.env.DBG) await M.evaluate(() => { const _p = pickFiles; pickFiles = async (...a) => { console.log('pick called'); const r = await _p(...a); console.log('picked', r.length, r[0] && r[0].name, r[0] && r[0].size); return r; }; const _d = cfDecode; cfDecode = b => { console.log('decode'); try { const t = _d(b); console.log('decoded', t.length); return t; } catch (e) { console.log('dec err', e.message); throw e; } }; });
  if (process.env.DBG) console.log('DBG pre', await M.evaluate(() => ({ on: !!document.querySelector('#cipick').onclick, n: document.querySelectorAll('#cipick').length })));
  await upload(M, '#cipick', csv);
  let lt = await M.textContent('#layer'); if (process.env.DBG) console.log('DBG', JSON.stringify(lt.slice(0, 900)), JSON.stringify(errs));
  ok(/7 campañas · 7 filas/.test(lt), 'reconoce 7 campañas en 7 filas (las dos con el mismo nombre por separado)');
  const sel = await M.$$eval('[data-ca]', s => s.map(x => x.value));
  ok(sel.slice(0, 4).every(v => v === '__new') && sel.slice(4).every(v => v === ''), 'las 4 que gastaron se crean; las 3 en cero quedan en «No importar»: ' + sel.join(','));
  ok(/3 campañas del archivo no tuvieron inversión ni resultados/.test(lt), 'explica que las que están en cero no se importan');
  ok((lt.match(/Hay otra campaña con el mismo nombre/g) || []).length === 2, 'avisa que las dos con el mismo nombre quedan separadas');
  ok(/Crear 4 campañas/.test(await M.textContent('#ciok')), 'el botón dice «Crear 4 campañas»');
  ok(await M.$eval('#ciunit', s => s.value) === 'melgalli' && await M.$eval('#cisrc', s => s.value) === 'meta', 'elige la unidad y detecta que es de Meta');
  const objs = await M.$$eval('[data-co]', s => s.map(x => x.value));
  ok(objs.join('|') === 'Tráfico|Mensajes|Interacción|Tráfico', 'sugiere el objetivo según lo que midió Meta: ' + objs.join(', '));
  ok(/no trae cuándo empezó cada campaña: como inicio va el del informe/.test(lt), 'avisa que el inicio es el del informe porque el archivo no lo trae');
  ok(/visitas al perfil/.test(lt) && /\$\s?13\.564,94/.test(lt), 'muestra la inversión y el resultado en castellano');
  await M.selectOption('[data-co="1"]', 'Leads'); await wait(100);
  await shot(M, 'imp-1280');
  await M.click('#ciok'); await wait(900); await flush(M);
  let cs = await camps();
  ok(cs.length === 4, 'se crearon 4 campañas');
  const by = n => cs.find(c => c.name === n);
  const v = by('Visitas al perfil · Reel'), e = by('Ebook por mensaje directo'), i = by('Interacción con el posteo'), t = by('Tráfico de diciembre');
  ok(v && v.spent === 13564.94 && v.results.length === 1 && v.results[0].spendMinor === 1356494 && v.m.conv === 336 && v.m.reach === 6121 && v.m.clicks === 343, 'guarda inversión en centavos, alcance, clics y resultados del período');
  ok(v.results[0].from === F && v.results[0].to === TO && v.results[0].convLabel === 'visitas al perfil', 'la carga queda con el período del informe y el resultado en castellano');
  ok(v.source === 'meta' && v.channels.includes('Meta Ads') && v.brand === 'melgalli' && v.type === 'Paga' && v.utm, 'origen Meta Ads, unidad, tipo pago y código de seguimiento');
  ok(v.status === 'Finalizada' && v.end === d(-10) && v.start === F, 'inactiva y ya terminada → Finalizada, con su fecha de fin');
  ok(i.status === 'Pausada' && i.end === d(20), 'inactiva con fin futuro → Pausada');
  ok(t.status === 'Activa', 'activa en Meta → Activa');
  ok(v.budget === 42723 && i.budget === 0 && e.budget === 0, 'presupuesto total se guarda; el diario o el de conjunto no se inventan');
  ok(e.objective === 'Leads' && i.objective === 'Interacción', 'respeta el objetivo que cambiaste');
  ok(cs.every(c => !c.objectiveId), 'el objetivo de venta queda para asignarlo a mano');
  const total = cs.reduce((a, c) => a + Math.round(c.spent * 100), 0); ok(total === 1356494 + 3123901 + 1665996 + 94468, 'la inversión total suma exacto: ' + total);

  await go(M, '#/app/campanas'); await M.waitForSelector('#main table.t');
  const rowT = async n => M.$$eval('#main table.t tbody tr', (rs, n) => (rs.find(r => r.textContent.includes(n)) || { textContent: '' }).textContent.replace(/\s+/g, ' '), n);
  const ebook = await rowT('Ebook por mensaje directo'), reel = await rowT('Visitas al perfil');
  ok(!/Orgánica/.test(await M.textContent('#main table.t tbody')), 'el listado no llama «Orgánica» a ninguna campaña paga');
  ok(/\$\s?31\.239/.test(ebook) && /sin presupuesto total/.test(ebook), 'paga sin presupuesto total: muestra lo invertido y que no tiene presupuesto total');
  ok(/\$\s?13\.565/.test(reel) && /32% de \$\s?42\.723/.test(reel), 'con presupuesto total: lo invertido y el % usado');
  ok(/sin ventas aún/.test(ebook), 'el retorno dice «sin ventas aún» si no hay ventas con el código de la campaña');
  console.log('3 · Volver a subir el mismo archivo no duplica');
  await go(M, '#/app/campanas'); await open(M, '#cfimp', '#cipick'); await upload(M, '#cipick', csv);
  lt = await M.textContent('#layer');
  const sel2 = await M.$$eval('[data-ca]', s => s.map(x => x.value));
  ok(sel2.slice(0, 4).every(x => cs.some(c => c.id === x)) && !sel2.includes('__new'), 'reconoce las 4 campañas que ya existen');
  ok((lt.match(/Reemplaza 1 carga anterior/g) || []).length === 4 && /Importar 4 períodos/.test(await M.textContent('#ciok')), 'avisa que reemplaza la carga del mismo período');
  await M.click('#ciok'); await wait(900); await flush(M);
  cs = await camps();
  ok(cs.length === 4 && cs.every(c => c.results.length === 1) && cs.reduce((a, c) => a + Math.round(c.spent * 100), 0) === total, 'sigue habiendo 4 campañas con la misma inversión');

  console.log('4 · Crear también las que están en cero y nombres repetidos');
  await open(M, '#cfimp', '#cipick'); await upload(M, '#cipick', csv);
  await M.click('#ciidle'); await wait(300);
  ok(/Crear 3 y actualizar 4/.test(await M.textContent('#ciok')), '«Crearlas igual» suma las 3 en cero');
  await M.click('#ciok'); await wait(900); await flush(M);
  cs = await camps();
  const tramo = cs.filter(c => /^Publicación de Instagram: Este tramo de mi camino\.\.\./.test(c.name)).map(c => c.name).sort();
  ok(cs.length === 7 && tramo.length === 2 && tramo[0] !== tramo[1], 'las dos con el mismo nombre quedan como dos campañas: ' + tramo.join(' / '));
  const sk = cs.find(c => c.name === 'Skin Care'); ok(sk && sk.status === 'Finalizada' && sk.start <= sk.end && sk.spent === 0, 'una en cero queda con inversión $ 0 cargada desde el archivo y fechas coherentes');

  console.log('5 · Con el identificador de la campaña');
  const csvId = path.join(TMP, 'meta-id.csv');
  fs.writeFileSync(csvId, ['Nombre de la campaña,Identificador de la campaña,Inicio,Día,Importe gastado (ARS),Impresiones,Resultados,Indicador de resultado', `Tráfico de diciembre (nombre nuevo),120200000000001,${d(-9)},${d(-2)},1000,500,10,profile_visit_view`].join('\n'));
  await open(M, '#cfimp', '#cipick'); await upload(M, '#cipick', csvId);
  ok((await M.$$eval('[data-ca]', s => s.map(x => x.value)))[0] === '__new', 'una campaña con un ID que no conoce se crea nueva');
  await M.click('#ciok'); await wait(900); await flush(M);
  cs = await camps(); const withId = cs.find(c => c.extId === '120200000000001');
  ok(withId && withId.name === 'Tráfico de diciembre (nombre nuevo)' && withId.start === d(-9), 'guarda el identificador de Meta y la fecha de inicio de la columna «Inicio»');
  fs.writeFileSync(csvId, ['Nombre de la campaña,Identificador de la campaña,Día,Importe gastado (ARS),Impresiones,Resultados,Indicador de resultado', `Le cambiaron el nombre en Meta,120200000000001,${d(-1)},2000,700,5,profile_visit_view`].join('\n'));
  ok(/#\/app\/campanas\//.test(await M.evaluate(() => location.hash)), 'si crea una sola, abre su ficha');
  await go(M, '#/app/campanas');
  await open(M, '#cfimp', '#cipick'); await upload(M, '#cipick', csvId);
  ok((await M.$$eval('[data-ca]', s => s.map(x => x.value)))[0] === withId.id, 'aunque cambie el nombre, la reconoce por el identificador');
  await M.click('#ciok'); await wait(900); await flush(M);
  cs = await camps(); ok(cs.length === 8 && cs.find(c => c.id === withId.id).spent === 3000, 'suma el día nuevo a la misma campaña, sin crear otra');

  console.log('6 · Objetivo de venta a mano');
  await go(M, '#/app/campanas/' + v.id);
  ok(/todavía no está conectada a un objetivo de venta/.test(await M.textContent('#main')), 'la ficha avisa que falta el objetivo de venta');
  await M.click('.alert [data-campobj]'); await M.waitForSelector('#cobj'); await M.selectOption('#cobj', 'ob1'); await M.click('#cobok'); await wait(500); await flush(M);
  ok((await camps()).find(c => c.id === v.id).objectiveId === 'ob1' && !/todavía no está conectada/.test(await M.textContent('#main')), 'se elige desde el aviso y el aviso desaparece');
  await go(M, '#/app/campanas');
  await M.check(`[data-sel="${e.id}"]`); await wait(500); await M.check(`[data-sel="${i.id}"]`); await wait(500);
  await open(M, '#cfobjsel', '#cmobj');
  ok(/Asignar objetivo a 2 campañas/.test(await M.textContent('#layer')), 'con varias elegidas, «Asignar objetivo» las toma juntas');
  await M.click('#cmobok'); ok(/Elegí un objetivo/.test(await M.textContent('#layer')), 'pide elegir el objetivo');
  await M.selectOption('#cmobj', 'ob2'); await M.click('#cmobok'); await wait(500); await flush(M);
  cs = await camps(); ok(cs.find(c => c.id === e.id).objectiveId === 'ob2' && cs.find(c => c.id === i.id).objectiveId === 'ob2', 'las dos quedan con el objetivo');

  console.log('7 · Celular');
  const P2 = await login('mel@imp.test', { width: 390, height: 844 });
  await P2.waitForFunction(() => S.company && S.company.tid === 'mel-imp' && !C.loading, null, { timeout: 15000 });
  await go(P2, '#/app/campanas'); await shot(P2, 'lista-390'); const vis = await P2.$eval('#cfimp', b => { const r = b.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { r: [r.x, r.y, r.width, r.height].map(Math.round), top: at === b || b.contains(at), cover: at && (at.className || at.tagName) }; }); if (process.env.DBG) console.log('DBG vis', JSON.stringify(vis));
  await P2.$eval('#cfimp', b => b.scrollIntoView({ block: 'center' })); await wait(300); await P2.$eval('#cfimp', b => b.click()); await wait(800); if (process.env.DBG) console.log('DBG p2', JSON.stringify(await P2.evaluate(() => ({ pick: (() => { const b = document.querySelector('#cipick'); const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, getComputedStyle(b).visibility, getComputedStyle(b).display]; })(), hash: location.hash, on: !!document.querySelector('#cfimp').onclick, n: M().campaigns.length }))), JSON.stringify(errs)); await P2.waitForSelector('#cipick', { state: 'attached' }); await wait(600);
  { const [fc] = await Promise.all([P2.waitForEvent('filechooser'), P2.$eval('#cipick', b => b.click())]); await fc.setFiles(csv); await P2.waitForSelector('#ciok', { state: 'attached', timeout: 8000 }); await wait(400); }
  await P2.$eval('#ciidle', b => b.click()).catch(() => {}); await wait(500);
  const over = await P2.evaluate(() => { const m = document.querySelector('#layer .modal'); return document.documentElement.scrollWidth > innerWidth + 1 || (m && m.getBoundingClientRect().right > innerWidth + 1); });
  ok(!over, 'la importación no se desborda en 390 px'); await shot(P2, 'imp-390');
  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
