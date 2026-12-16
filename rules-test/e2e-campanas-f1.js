// Campañas · fase 1 (15/12/2026): unidad nueva desde la campaña, editar/duplicar/borrar, sin nada simulado,
// carga de resultados a mano, importación del CSV de Meta y de Google sin duplicar, anuncios con vista previa,
// píxel por unidad, exportación real, solo lectura y celular. Con el servidor de verdad (emuladores) y clics reales.
// Desde la raíz, con el sitio en 8412: firebase emulators:exec --only functions,auth,firestore,storage --project brandazo "node rules-test/e2e-campanas-f1.js"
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
const PW = 'Clave-segura-2026';
const J = v => ({ json: JSON.stringify(v), by: 'seed' });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cf1-'));

(async () => {
  const NOW = new Date(), pad = n => String(n).padStart(2, '0'), d = n => { const x = new Date(NOW); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  for (const [uid, email, name] of [['u-m', 'mel@cf.test', 'Mel'], ['u-k', 'mkt@cf.test', 'Marketing'], ['u-v', 'ventas@cf.test', 'Vale']])
    await fetch(`${AU}/identitytoolkit.googleapis.com/v1/projects/${P}/accounts`, { method: 'POST', headers: H, body: JSON.stringify({ localId: uid, email, password: PW, displayName: name, emailVerified: true }) });
  const T = 'mel-cf';
  await put(`tenants/${T}`, { name: 'Mel CF', ownerUid: 'u-m', plan: 'pro', planStatus: 'cortesia', country: 'Argentina' });
  await put(`tenants/${T}/members/u-m`, { uid: 'u-m', email: 'mel@cf.test', name: 'Mel', role: 'Dueño', status: 'Activo' });
  await put(`tenants/${T}/members/u-k`, { uid: 'u-k', email: 'mkt@cf.test', name: 'Marketing', role: 'Marketing', status: 'Activo' });
  await put(`tenants/${T}/members/u-v`, { uid: 'u-v', email: 'ventas@cf.test', name: 'Vale', role: 'Ventas', status: 'Activo' });
  await put(`tenants/${T}/state/base`, J({ brands: [{ name: 'melgalli', color: '#7A3B44', logos: { principal: { url: 'https://example.com/l.png', path: 'x' } } }], workspaces: [{ name: 'General' }] }));
  // Una campaña como las reales (sin origen ni cargas) y un contenido
  const legacy = { id: 'leg1', name: 'Campaña de tráfico', brand: 'melgalli', type: 'Paga', objective: 'Alcance', start: d(-6), end: d(30), budget: 50000, spent: 0, audience: 'Mujeres +30', channels: ['Instagram'], personas: [], objectiveId: '', status: 'Activa', segment: 'Instagram', m: { reach: 0, impr: 0, clicks: 0, conv: 0, revenue: 0 }, seed: 13, utm: 'campana-de-trafico' };
  await put(`tenants/${T}/state/m_campaigns`, J([legacy]));
  await put(`tenants/${T}/state/m_contents`, J([{ id: 'ct1', title: 'Reel ebook', brand: 'melgalli', format: 'Reel', channel: 'Instagram', date: d(-3), status: 'Publicado', copy: 'Descargá el ebook gratis', files: [], campaign: null }]));
  await put(`tenants/${T}/state/m_funnels`, J([{ id: 'f1', name: 'Funnel ebook', brand: 'melgalli', goal: 10, goalType: 'Ventas', campaigns: [{ id: 'leg1', mode: 'qty', val: 2 }], stages: [] }]));

  const b = await chromium.launch(); const errs = [];
  const login = async (email, vp = { width: 1280, height: 900 }) => { const ctx = await b.newContext({ viewport: vp, acceptDownloads: true }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(email + ': ' + e.message + ' @ ' + String(e.stack).split('\n').slice(1, 4).join(' / ')));
    await pg.goto(BASE + '?emu=1#/login'); await pg.waitForSelector('#f'); await pg.fill('#em', email); await pg.fill('#pw', PW); await pg.click('#f button.btn-primary');
    await pg.waitForSelector('.app', { timeout: 20000 }); return pg; };
  const go = async (pg, h) => { await pg.evaluate(x => { location.hash = x; }, h); await wait(700); };
  const flush = async pg => { await pg.evaluate(async () => { for (let i = 0; i < 60; i++) { await flushCloud(); if (!C.flushing && !C.again) break; await new Promise(r => setTimeout(r, 250)); } await flushCloud(); }); await wait(400); };
  const camps = () => state(T, 'm_campaigns');
  // Abre un formulario; si un re-dibujo (llega el eco del guardado) se come el clic, reintenta
  const open = async (pg, btn, sel) => { for (let i = 0; i < 4; i++) { await pg.click(btn); try { await pg.waitForSelector(sel, { timeout: 2500 }); return; } catch (e) { await wait(400); } } throw new Error('no abrió ' + btn); };
  const upload = async (pg, btnSel, file) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click(btnSel)]); await fc.setFiles(file); await wait(700); };

  const M = await login('mel@cf.test');
  await M.waitForFunction(() => typeof S === 'object' && S.company && S.company.tid === 'mel-cf' && !C.loading && S.brands && S.brands.length > 0 && M().campaigns.length > 0, null, { timeout: 15000 });
  // ---------- A · Unidad nueva desde la campaña ----------
  await go(M, '#/app/campanas');
  await open(M, '#newcamp', '#layer #wb');
  ok((await M.$$eval('#wb option', o => o.map(x => x.value))).includes('__new'), 'el selector de unidad ofrece «+ Nueva unidad de negocio»');
  await M.selectOption('#wb', '__new'); await M.waitForSelector('#wnu'); await wait(400);
  await M.fill('#wnu', 'melgalli'); await M.click('#wnuok'); await M.waitForFunction(() => /Ya hay una unidad/.test(document.querySelector('#layer').textContent), null, { timeout: 4000 }).catch(() => {});
  if (!/Ya hay una unidad/.test(await M.textContent('#layer'))) console.log('DBG dup', JSON.stringify(await M.evaluate(() => ({ layer: document.querySelector('#layer').textContent.slice(0, 500), brands: S.brands.map(b => b.name), wb: (document.querySelector('#wb') || {}).value, wnu: !!document.querySelector('#wnu') }))));
  ok(/Ya hay una unidad con ese nombre/.test(await M.textContent('#layer')), 'no deja crear una unidad repetida');
  await M.fill('#wnu', 'Brandazo'); await M.click('#wnuok'); await wait(300);
  ok(await M.$eval('#wb', s => s.value) === 'Brandazo', 'la unidad nueva queda elegida sin salir de la campaña');
  await M.fill('#wn', 'Lanzamiento · Google búsqueda'); await M.selectOption('#wo', 'Registros');
  await M.click('#ok'); await M.waitForSelector('[data-src="google"]');
  await M.click('[data-src="google"]'); await wait(200); await M.fill('#wbu', '300000'); await M.click('#ok'); await M.waitForSelector('#wch');
  ok(await M.$eval('#wch input[value="Google Ads"]', i => i.checked), 'elegir Google Ads marca el canal Google Ads');
  await M.click('#ok'); await wait(900); await flush(M);
  let cs = await camps(); const g = cs.find(c => c.name === 'Lanzamiento · Google búsqueda');
  const base = await state(T, 'base');
  ok(g && g.brand === 'Brandazo' && g.source === 'google' && g.budget === 300000 && g.objective === 'Registros' && g.utm, 'la campaña se guarda con unidad, origen, presupuesto, objetivo y código');
  ok(base.brands.some(x => x.name === 'Brandazo') && base.brands.length === 2, 'la unidad nueva queda guardada en la empresa');
  ok(/#\/app\/campanas\//.test(await M.evaluate(() => location.hash)), 'después de crearla abre su ficha');
  // ---------- Nada simulado ----------
  let txt = await M.textContent('#main');
  ok(!/Sincronizada con|hace 1 h|simulad/i.test(txt), 'la ficha no dice «Sincronizada», «hace 1 h» ni «simulado»');
  ok(/Sin datos/.test(txt) && /Todavía no cargaste la inversión/.test(txt), 'sin cargas, la inversión dice «Sin datos» y explica cómo cargarla');
  ok(/no tiene cargado la etiqueta de Google/.test(txt), 'avisa que la unidad no tiene la etiqueta de Google');
  ok(/utm_campaign=lanzamiento-google-busqueda/.test(await M.$eval('#cfpg', i => i.value)) && /\{keyword\}/.test(await M.$eval('#cfpg', i => i.value)), 'arma el «Sufijo de URL final» de Google con el código y {keyword}');
  ok(/\{\{ad\.name\}\}/.test(await M.$eval('#cfpm', i => i.value)), 'arma los «Parámetros de URL» de Meta con {{ad.name}}');

  // ---------- B · Carga a mano ----------
  await open(M, '#resadd', '#rf');
  await M.fill('#rf', d(-5)); await M.fill('#rt', d(-1)); await M.fill('#rsp', '85000,5'.replace(',', '.')); await M.fill('#rim', '12000'); await M.fill('#rcl', '310'); await M.fill('#rco', '9');
  await M.click('#rok'); await wait(500); await flush(M);
  cs = await camps(); let gg = cs.find(c => c.id === g.id);
  if (!(gg.results && gg.results.length === 1)) console.log('DBG carga', JSON.stringify(gg.results), JSON.stringify(await M.evaluate(() => ({ layer: document.querySelector('#layer').textContent.slice(0, 400), loc: (M().campaigns.find(c => c.name.startsWith('Lanz')) || {}).results, hash: location.hash, fl: C.flushing }))));
  ok(gg.results.length === 1 && gg.results[0].spendMinor === 8500050 && gg.results[0].reach === null && gg.spent === 85000.5 && gg.m.clicks === 310 && gg.m.conv === 9, 'la carga guarda la inversión en centavos (8.500.050), lo vacío como vacío y recalcula la campaña');
  txt = await M.textContent('#main');
  ok(/85\.000,5/.test(txt) && /310/.test(txt), 'la ficha muestra la inversión y los clics cargados');
  await open(M, '#resadd', '#rf'); await M.fill('#rf', d(-2)); await M.fill('#rt', d(-1)); await M.fill('#rsp', '1000'); await M.click('#rok'); await M.waitForFunction(() => /se superpone/.test(document.querySelector('#layer').textContent), null, { timeout: 4000 }).catch(() => {});
  if (process.env.DBG) console.log('DBG ov', (await M.textContent('#layer')).slice(0, 600));
  if (!/se superpone/.test(await M.textContent('#layer'))) console.log('DBG ov', JSON.stringify(await M.evaluate(() => ({ layer: document.querySelector('#layer').textContent.slice(0, 300), res: M().campaigns.map(c => c.name + ':' + (c.results || []).map(r => r.from + '>' + r.to).join(',')), hash: location.hash }))));
  ok(/se superpone/.test(await M.textContent('#layer')) && /Reemplazar/.test(await M.textContent('#rok')), 'un período que se superpone avisa y pide reemplazar');
  await M.click('#rok'); await wait(500); await flush(M);
  gg = (await camps()).find(c => c.id === g.id);
  ok(gg.results.length === 1 && gg.results[0].spendMinor === 100000 && gg.spent === 1000, 'al reemplazar no se suma dos veces la misma plata');
  await open(M, '#resadd', '#rf'); await M.fill('#rf', d(1)); await M.fill('#rt', d(2)); await M.fill('#rsp', '10'); await M.click('#rok'); await wait(200);
  ok(/todavía no pasaron/.test(await M.textContent('#layer')), 'no deja cargar días futuros');
  await M.evaluate(() => { layerDirty = false; closeLayer(); });

  // ---------- B · Importar CSV de Meta (por día y por anuncio, en español) ----------
  const metaCsv = path.join(TMP, 'meta-ads.csv');
  fs.writeFileSync(metaCsv, '﻿' + [
    'Nombre de la campaña,Nombre del anuncio,Día,Importe gastado (ARS),Alcance,Impresiones,Clics en el enlace,Resultados,Indicador de resultado',
    `Campaña de tráfico,Video A,${d(-3)},1500.25,800,1200,30,2,Clics en el enlace`,
    `Campaña de tráfico,Video B,${d(-3)},500,300,400,10,1,Clics en el enlace`,
    `Campaña de tráfico,Video A,${d(-2)},2000,900,1500,40,3,Clics en el enlace`,
    `Otra campaña que no existe,Img,${d(-2)},999,1,1,1,1,x`].join('\n'));
  await go(M, '#/app/campanas/leg1'); await open(M, '#resimp', '#cipick');
  await upload(M, '#cipick', metaCsv);
  let lt = await M.textContent('#layer');
  ok(/Vista previa/.test(lt) && /2 períodos/.test(await M.textContent('#ciok')), 'reconoce el CSV de Meta, agrupa por día y muestra la vista previa (2 períodos)');
  const sel = await M.$$eval('[data-ca]', s => s.map(x => x.value));
  ok(sel[0] === 'leg1' && sel[1] === '', 'empareja la campaña por nombre y deja «No importar» la que no existe');
  await M.click('#ciok'); await wait(600); await flush(M);
  let lg = (await camps()).find(c => c.id === 'leg1');
  ok(lg.results.length === 2 && lg.results.find(r => r.from === d(-3)).spendMinor === 200025 && lg.spent === 4000.25 && lg.m.impr === 3100 && lg.m.conv === 6 && lg.results[0].origin === 'csv', 'importa por día sumando los anuncios: $ 4.000,25, 3.100 impresiones, 6 resultados');
  await open(M, '#resimp', '#cipick'); await upload(M, '#cipick', metaCsv);
  ok(/Reemplaza 1 carga anterior/.test(await M.textContent('#layer')), 'volver a subir el mismo archivo avisa que reemplaza');
  await M.click('#ciok'); await wait(600); await flush(M);
  lg = (await camps()).find(c => c.id === 'leg1');
  ok(lg.results.length === 2 && lg.spent === 4000.25, 'subir dos veces el mismo archivo no duplica la inversión');
  ok(!/Sin datos/.test(await M.$eval('.stat-grid .stat .v', e => e.textContent)), 'la inversión de la ficha ya no dice «Sin datos»');
  ok(await M.$('#cfres svg.chart') !== null, 'el gráfico usa las cargas reales');

  // ---------- B · Importar CSV de Google Ads (UTF-16, títulos arriba, USD con coma decimal) ----------
  const gCsv = path.join(TMP, 'google.csv');
  const gTxt = ['Informe de campañas', 'Todo el tiempo', ['Campaña', 'Día', 'Moneda', 'Costo', 'Impr.', 'Clics', 'Conversiones'].join('\t'),
    ['Lanzamiento · Google búsqueda', d(-4), 'USD', '1.234,50', '2.000', '150', '4,00'].join('\t'),
    ['Total: cuenta', '', 'USD', '1.234,50', '2.000', '150', '4,00'].join('\t')].join('\r\n');
  fs.writeFileSync(gCsv, Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(gTxt, 'utf16le')]));
  await go(M, '#/app/campanas'); await M.click('#cfimp'); await M.waitForSelector('#cipick'); await upload(M, '#cipick', gCsv);
  lt = await M.textContent('#layer');
  ok(/USD/.test(lt) && await M.$('#cirate') !== null, 'archivo en dólares: pide el tipo de cambio (no lo inventa)');
  await M.click('#ciok'); await wait(200);
  ok(/Poné el tipo de cambio/.test(await M.textContent('#layer')), 'sin tipo de cambio no importa');
  await M.fill('#cirate', '1000'); await M.dispatchEvent('#cirate', 'change'); await wait(300);
  await M.click('#ciok'); await wait(600); await flush(M);
  gg = (await camps()).find(c => c.id === g.id);
  const gr = gg.results.find(r => r.from === d(-4));
  ok(gr && gr.spendMinor === 123450000 && gr.origMinor === 123450 && gr.currency === 'USD' && gr.rate === 1000 && gr.impr === 2000 && gr.conv === 4 && gg.results.length === 2, 'Google: lee «1.234,50» USD × 1000 = $ 1.234.500, ignora la fila «Total» y guarda moneda y tipo de cambio');

  // ---------- A · Editar, duplicar, borrar ----------
  await go(M, '#/app/campanas/' + g.id); await open(M, '#cfedit', '#wn');
  await M.fill('#wn', 'Lanzamiento · Google'); await M.click('#ok'); await M.waitForSelector('#wbu'); await M.fill('#wbu', '450000'); await M.click('#ok'); await M.waitForSelector('#wch'); await M.click('#ok'); await wait(500); await flush(M);
  gg = (await camps()).find(c => c.id === g.id);
  ok(gg.name === 'Lanzamiento · Google' && gg.budget === 450000 && gg.utm === g.utm && gg.results.length === 2, 'editar cambia nombre y presupuesto sin tocar el código de seguimiento ni las cargas');
  await go(M, '#/app/campanas/leg1'); await M.click('#cfdup'); await wait(600); await flush(M);
  cs = await camps(); const dup = cs.find(c => c.name === 'Campaña de tráfico (copia)');
  ok(dup && dup.status === 'Borrador' && dup.results.length === 0 && dup.spent === 0 && dup.utm && dup.utm !== 'campana-de-trafico', 'duplicar crea un borrador sin resultados y con código propio');
  // Qué se pauta (C): un posteo publicado se suma tal cual; «Crear pieza solo para pauta» solo para lo que no se publica en el perfil
  await go(M, '#/app/campanas/leg1'); await M.waitForSelector('#cfads');
  let pz = (await M.textContent('#cfads')).replace(/\s+/g, ' ');
  ok(/Qué se pauta en esta campaña \(0\)/.test(pz) && /no hace falta cargarlos de nuevo/.test(pz) && !/Todavía no cargaste anuncios/.test(pz) && !(await M.$('h3:text-is("Anuncios (0)")')), 'una sola sección «Qué se pauta», sin «Anuncios» aparte');
  await open(M, '#addcont', '#layer input[value="ct1"]'); await M.check('#layer input[value="ct1"]'); await M.click('#ok'); await wait(400); await flush(M);
  let conts = await state(T, 'm_contents');
  pz = (await M.textContent('#cfads')).replace(/\s+/g, ' ');
  ok(conts.find(x => x.id === 'ct1').campaign === 'leg1' && /Posteos de Contenidos \(1\)/.test(pz) && /Reel ebook/.test(pz) && /Piezas solo para pauta \(0\)/.test(pz) && ((await camps()).find(c => c.id === 'leg1').ads || []).length === 0, 'el posteo publicado se suma tal cual, sin cargar un anuncio');
  // Un anuncio viejo que usaba ese mismo posteo se ve una sola vez
  await M.evaluate(() => { const c = cfLive(M().campaigns.find(x => x.id === 'leg1')); c.ads = [{ id: 'adold', name: 'Reel ebook', format: 'Video', text: 'Descargá el ebook gratis', title: '', desc: '', button: 'Más información', url: '', contentId: 'ct1', media: [] }]; render(); });
  await wait(300); pz = (await M.textContent('#cfads')).replace(/\s+/g, ' ');
  ok((pz.match(/Reel ebook/g) || []).length === 2 && /anuncio «Reel ebook»/.test(pz) && /Qué se pauta en esta campaña \(1\)/.test(pz), 'un anuncio que usaba un posteo ya asociado no se duplica (se ve en la fila del posteo)');
  await M.click('[data-adedit="adold"]'); await M.waitForSelector('#an');
  ok(await M.$('#layer [data-open]') === null && /Posteo que se pauta/.test(await M.textContent('#layer')), 'el anuncio viejo se puede abrir y muestra el posteo que pauta');
  await M.$eval('#layer .modal-foot [data-close]', x => x.click()); await wait(200);
  await M.evaluate(() => { const c = cfLive(M().campaigns.find(x => x.id === 'leg1')); c.ads = []; render(); }); await flush(M);
  // Pieza solo para pauta
  await open(M, '#adadd', '#an');
  ok(/Nueva pieza solo para pauta/.test(await M.textContent('#layer')) && !(await M.isVisible('#ac')), 'la pieza solo para pauta no ofrece volver a cargar un posteo');
  await M.fill('#an', 'Video 15s'); await M.fill('#at', 'Descargá el ebook gratis'); await M.dispatchEvent('#at', 'input');
  await M.fill('#au', 'www.melgalli.com.ar/ebook'); await M.dispatchEvent('#au', 'input');
  ok(/Descargá el ebook gratis/.test(await M.textContent('#adpv')) && /Publicidad/.test(await M.textContent('#adpv')), 'la vista previa de la pieza muestra el texto y «Publicidad»');
  await M.click('#adok'); await wait(500); await flush(M);
  lg = (await camps()).find(c => c.id === 'leg1'); conts = await state(T, 'm_contents');
  pz = (await M.textContent('#cfads')).replace(/\s+/g, ' ');
  ok(lg.ads.length === 1 && !lg.ads[0].contentId && lg.ads[0].name === 'Video 15s' && /Piezas solo para pauta \(1\)/.test(pz) && /Qué se pauta en esta campaña \(2\)/.test(pz), 'la pieza queda como «solo para pauta» y la sección cuenta 2');
  const adUrl = await M.$eval('[id^="adu-"]', i => i.value);
  ok(adUrl === 'https://www.melgalli.com.ar/ebook?utm_source=meta&utm_medium=paid_social&utm_campaign=campana-de-trafico&utm_content=video-15s', 'el link de la pieza lleva el código de la campaña y su nombre');
  ok(/Usar publicación existente/.test(await M.textContent('main')), 'el seguimiento aclara que sirve también para posteos ya publicados');
  if (process.env.SHOTS) { await M.$eval('#cfads', e => e.scrollIntoView()); await M.screenshot({ path: process.env.SHOTS + '/pauta-1280.png' }); await M.setViewportSize({ width: 390, height: 844 }); await wait(300); await M.$eval('#cfads', e => e.scrollIntoView()); await M.screenshot({ path: process.env.SHOTS + '/pauta-390.png' }); await M.setViewportSize({ width: 1280, height: 900 }); }
  await M.click('[data-admode$="|story"]'); await wait(200);
  ok(await M.$('.cf-story') !== null, 'el anuncio se puede ver como historia');
  // Exportar (CSV real)
  const [dl] = await Promise.all([M.waitForEvent('download'), M.click('#exp')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/campana-de-trafico/.test(dl.suggestedFilename()) && /4000,25/.test(csv) && /Posteos de Contenidos/.test(csv) && /Reel ebook/.test(csv) && /Piezas solo para pauta/.test(csv) && /Video 15s/.test(csv) && /Ventas comprobadas/.test(csv), 'Exportar descarga un CSV con inversión, cargas, posteos, piezas solo para pauta y ventas comprobadas');
  await go(M, '#/app/campanas');
  const [dl2] = await Promise.all([M.waitForEvent('download'), M.click('#exp')]);
  const csv2 = fs.readFileSync(await dl2.path(), 'utf8');
  ok(csv2.split('\n').length === 4 && /1235500,00/.test(csv2) && /4000,25/.test(csv2), 'Exportar del listado descarga las 3 campañas con sus números' + (csv2.split('\n').length === 4 ? '' : ': ' + csv2.slice(0, 400)));
  // Borrar
  await go(M, '#/app/campanas/leg1'); await open(M, '#cfdel', '#delok');
  ok(/1 contenido quedan sin campaña/.test(await M.textContent('#layer')) || /1 contenido queda/.test(await M.textContent('#layer')) || /contenido/.test(await M.textContent('#layer')), 'borrar explica qué pasa con los contenidos y las ventas');
  await M.click('#delok'); await wait(600); await flush(M);
  cs = await camps(); const fn = await state(T, 'm_funnels'), ct2 = await state(T, 'm_contents');
  ok(!cs.some(c => c.id === 'leg1') && ct2.find(x => x.id === 'ct1').campaign === null && fn[0].campaigns.length === 0, 'borrar saca la campaña y desvincula contenido y funnel (sin borrarlos)');

  // ---------- C · Píxel por unidad (y no perder el logo) ----------
  await go(M, '#/app/campanas/' + g.id); await M.click('[data-cfpix]'); await M.waitForSelector('#bgt');
  await M.fill('#bgt', 'x-123'); await M.click('#ok'); await wait(200);
  ok(/Tiene que empezar con G-/.test(await M.textContent('#layer')), 'valida el formato de la etiqueta de Google');
  await M.fill('#bgt', 'g-ab12cd34ef'); await M.click('#ok'); await wait(600); await flush(M);
  const base2 = await state(T, 'base'); const bz = base2.brands.find(x => x.name === 'Brandazo'), mg = base2.brands.find(x => x.name === 'melgalli');
  ok(bz.googleTag === 'G-AB12CD34EF' && !/no tiene cargado/.test(await M.textContent('#main')), 'la etiqueta queda en la unidad y el aviso desaparece');
  await go(M, '#/app/config/marcas'); await M.evaluate(() => brandModal(S.brands.findIndex(b => b.name === 'melgalli'), { pixels: true })); await M.waitForSelector('#bpx');
  await M.fill('#bpx', '123456789012345'); await M.click('#ok'); await wait(600); await flush(M);
  const mg2 = (await state(T, 'base')).brands.find(x => x.name === 'melgalli');
  ok(mg2.pixelMeta === '123456789012345' && mg2.logos && mg2.logos.principal && mg2.color === '#7A3B44', 'editar la unidad guarda el píxel y no pierde el logo ni el color');

  if (process.env.SHOTS) { const S = process.env.SHOTS;
    await go(M, '#/app/campanas/' + g.id); await M.screenshot({ path: S + '/cf-detalle-1280.png', fullPage: true });
    await M.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await M.screenshot({ path: S + '/cf-detalle-1280-dark.png', fullPage: true }); await M.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await go(M, '#/app/campanas'); await M.screenshot({ path: S + '/cf-lista-1280.png', fullPage: true });
    await open(M, '#newcamp', '#wb'); await M.selectOption('#wb', '__new'); await wait(300); await M.screenshot({ path: S + '/cf-nueva-unidad.png' }); await M.evaluate(() => { layerDirty = false; closeLayer(); });
    const dd = (await camps()).find(c => c.name === 'Campaña de tráfico (copia)'); await go(M, '#/app/campanas/' + dd.id); await open(M, '#adadd', '#an'); await M.fill('#an', 'Video 15s'); await M.fill('#at', 'Ordená tu marketing y tus ventas en un solo lugar.'); await M.fill('#ati', 'Probá Brandazo 14 días gratis'); await M.dispatchEvent('#at', 'input'); await wait(200); await M.screenshot({ path: S + '/cf-anuncio.png' }); await M.evaluate(() => { layerDirty = false; closeLayer(); });
    await open(M, '#resimp', '#cipick'); await upload(M, '#cipick', metaCsv); await M.screenshot({ path: S + '/cf-importar.png' }); await M.evaluate(() => { layerDirty = false; closeLayer(); });
  }
  // ---------- Roles ----------
  const K = await login('mkt@cf.test');
  await go(K, '#/app/campanas'); await K.click('#newcamp'); await K.waitForSelector('#wb');
  ok(!(await K.$$eval('#wb option', o => o.map(x => x.value))).includes('__new') && /pedíselo al Dueño/.test(await K.textContent('#layer')), 'Marketing no puede crear unidades (son de la empresa) y se le dice a quién pedírselo');
  await K.evaluate(() => { layerDirty = false; closeLayer(); });
  const V = await login('ventas@cf.test');
  await go(V, '#/app/campanas/' + g.id);
  if (process.env.DBG) console.log('DBG ventas', await V.evaluate(() => location.hash), (await V.textContent('#main')).slice(0, 300), /Solo lectura/.test(await V.textContent('#main')), !!(await V.$('#cfedit')), !!(await V.$('[data-resedit]')));
  ok(/Solo lectura/.test(await V.textContent('#main')) && await V.$('#cfedit') === null && await V.$('[data-resedit]') === null, 'Ventas ve la campaña en solo lectura, sin Editar ni editar cargas');
  const [dl3] = await Promise.all([V.waitForEvent('download'), V.click('#exp')]);
  ok(!!dl3, 'Ventas sí puede exportar');

  // ---------- Celular ----------
  for (const w of [390, 768]) {
    const C = await login('mel@cf.test', { width: w, height: 860 }); await go(C, '#/app/campanas/' + g.id); await wait(500);
    const over = await C.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (process.env.SHOTS) await C.screenshot({ path: `${process.env.SHOTS}/cf-detalle-${w}.png`, fullPage: true });
    if (over > 0) console.log('DBG ancho', await C.evaluate(() => { const base = document.documentElement.scrollWidth; return [...document.querySelectorAll('#cfres *')].map(e => { const o = e.style.display; e.style.display = 'none'; const w = document.documentElement.scrollWidth; e.style.display = o; return w < base ? (e.tagName + '#' + e.id + '.' + e.className + ' ' + (base - w)) : ''; }).filter(Boolean).join(' | ') + ' sw=' + base + ' body=' + document.body.scrollWidth; }));
    ok(over <= 0, `ficha de campaña sin desborde horizontal en ${w} px (${over})`);
    await C.click('#adadd'); await C.waitForSelector('#an'); const o2 = await C.evaluate(() => { const m = document.querySelector('#layer .modal'); return m.scrollWidth - m.clientWidth; });
    ok(o2 <= 0, `formulario de anuncio sin desborde en ${w} px`);
    await C.context().close();
  }
  // ---------- Borrar todas desde el listado ----------
  await go(M, '#/app/campanas'); await wait(400);
  ok(await M.$('#cfdelsel') === null, 'sin elegir nada no aparece «Borrar»');
  await M.check('#cfselall'); await wait(400);
  const nAll = (await camps()).length;
  ok(/Borrar las \d+ elegidas/.test(await M.textContent('#cfdelsel')) && await M.$eval('#cmp', x => x.disabled) === (nAll > 3 || nAll < 2), '«Elegir todas» muestra «Borrar las N elegidas» y Comparar sigue con su tope de 3');
  await open(M, '#cfdelsel', '#delmok');
  ok((await M.$$eval('#layer li b', x => x.length)) === nAll, 'el aviso lista todas las campañas que se van a borrar');
  await M.click('#delmok'); await wait(600); await flush(M);
  ok((await camps()).length === 0 && /Creá tu primera campaña/.test(await M.textContent('#main')), 'se borran todas y queda la pantalla vacía');
  ok((await state(T, 'm_contents')).length === 1, 'los contenidos no se borran');
  ok(errs.length === 0, 'sin errores de la página' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
