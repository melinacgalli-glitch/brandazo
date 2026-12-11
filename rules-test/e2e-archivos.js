// Recorrido en navegador: Marca → logos y biblioteca con archivos reales (emuladores de Auth, Firestore y Storage).
// Desde la raíz, con el sitio en 8410: firebase emulators:exec --only auth,firestore,storage --project brandazo "node rules-test/e2e-archivos.js"
const { chromium } = require('playwright');
const os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const BASE = process.env.BASE || 'http://localhost:8410/', P = 'brandazo';
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`, AU = 'http://127.0.0.1:9099';
const H = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const enc = v => v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
const put = (p, d) => fetch(`${FS}/${p}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: enc(d).mapValue.fields }) });
const get = p => fetch(`${FS}/${p}`, { headers: H }).then(r => r.json());
const objs = () => fetch(`http://127.0.0.1:9199/v0/b/${P}.firebasestorage.app/o?prefix=tenants/cafelito/`, { headers: { Authorization: 'Bearer owner' } }).then(r => r.json()).then(j => (j.items || []).map(i => i.name));
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bz-arch-'));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  fs.writeFileSync(path.join(dir, 'logo-cafelito.png'), PNG); fs.writeFileSync(path.join(dir, 'foto barra.png'), PNG);
  fs.writeFileSync(path.join(dir, 'Manual de marca.pdf'), Buffer.from('%PDF-1.4\n%prueba\n'));
  const EMAIL = 'duena@cafelito.test';
  await put('tenants/cafelito', { plan: 'pro', planStatus: 'cortesia', name: 'Cafelito Coffee House' });
  await put(`invites/${EMAIL}__cafelito`, { email: EMAIL, tenantId: 'cafelito', tenantName: 'Cafelito Coffee House', role: 'Dueño', invitedBy: 'alta' });
  await put('tenants/cafelito/state/base', { json: JSON.stringify({ brands: [{ name: 'Cafelito Ambulante', color: '#FF2D87' }], workspaces: [{ name: 'General' }] }), by: 'alta' });
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon|status of 400|status of 502|ERR_CONNECTION_REFUSED/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + '?emu=1#/registro'); await page.waitForSelector('#pw2');
  await page.fill('#em', EMAIL); await page.fill('#pw2', 'Clave-segura-2026'); await page.check('#tos'); await page.click('#f button.btn-primary');
  await page.waitForSelector('#vok'); let c; for (let i = 0; i < 40 && !c; i++) { c = (await (await fetch(`${AU}/emulator/v1/projects/${P}/oobCodes`)).json()).oobCodes.find(x => x.email === EMAIL); if (!c) await new Promise(r => setTimeout(r, 250)); } await fetch(c.oobLink); await page.click('#vok');
  await page.waitForSelector('.app', { timeout: 20000 });
  await page.evaluate(() => { S.brand = 0; }); await page.goto(BASE + '#/app/marca/identidad'); await page.waitForSelector('[data-logo=principal]', { timeout: 15000 });
  ok(/Sin logo/.test(await page.textContent('.kit-grid')), 'sin logos cargados dice «Sin logo» (no un dibujo inventado)');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-logo=principal]')]); await fc.setFiles(path.join(dir, 'logo-cafelito.png'));
  await page.waitForSelector('.logo-card img', { timeout: 20000 }); ok(true, 'logo principal subido y visible');
  { const o = await objs(); console.log('   objetos:', JSON.stringify(o)); ok(o.some(n => /marcas\/[a-z-]+\/\d+-logo-cafelito\.png$/.test(n)), 'el archivo quedó en la carpeta de la empresa y la marca'); }
  // Biblioteca
  await page.goto(BASE + '#/app/marca/biblioteca'); await page.waitForSelector('#upl2'); await page.click('#upl2'); await page.waitForSelector('#udrop');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#udrop')]); await fc2.setFiles([path.join(dir, 'foto barra.png'), path.join(dir, 'Manual de marca.pdf')]);
  await page.waitForFunction(() => [...document.querySelectorAll('#ulist li span')].filter(s => s.textContent === 'listo').length === 2, null, { timeout: 20000 }).catch(async e => { console.log('   lista:', await page.evaluate(() => (document.querySelector('#ulist') || {}).innerText), '· capa:', await page.evaluate(() => document.querySelector('#layer').innerText.slice(0, 200)), errs); throw e; }); ok(true, 'dos archivos subidos con progreso');
  await page.click('#layer .modal-foot button[data-close]'); await page.waitForTimeout(1500);
  await page.waitForSelector('.lib', { timeout: 8000 }).catch(async () => console.log('   pantalla:', page.url(), (await page.evaluate(() => document.querySelector('#root').innerText)).slice(-400).replace(/\n/g, ' | '), '· capa:', await page.evaluate(() => document.querySelector('#layer').children.length), errs));
  const t = await page.textContent('.lib'); ok(/foto barra\.png/.test(t) && /Manual de marca\.pdf/.test(t) && /Fotos/.test(t) && /Documentos/.test(t), 'la biblioteca muestra los archivos con su categoría automática');
  // Archivos de un contenido (planificación / contenidos)
  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => { const c = { id: 'cont1', title: 'Reel de prueba', format: 'Reel', channel: 'Instagram', brand: S.brands[0].name, status: 'Borrador', campaign: '', objective: '', owner: S.user.name, date: '2026-12-01', time: '10:00', copy: '', hashtags: '', cta: '', files: [], comments: [] }; M().contents.push(c); persist(); contentEditor(M().contents.find(x => x.id === 'cont1')); });
  await page.waitForSelector('#addfile');
  ok(!/biblioteca de marca/.test(await page.textContent('#addfile')) && /tocá para elegirlos/.test(await page.textContent('#addfile')), 'el recuadro de archivos dice lo que hace (sin promesas falsas)');
  const [fc3] = await Promise.all([page.waitForEvent('filechooser'), page.click('#addfile')]); await fc3.setFiles([path.join(dir, 'foto barra.png')]);
  await page.waitForFunction(() => /foto barra\.png/.test((document.querySelector('#files') || {}).textContent || ''), null, { timeout: 20000 }).catch(() => {});
  ok(/foto barra\.png/.test(await page.textContent('#files')) && !!(await page.$('#files a[href*="contenidos"]')), 'la imagen se sube de verdad y aparece con su link');
  ok((await objs()).some(n => /contenidos\/cont1\/\d+-foto-barra\.png$/.test(n)), 'el archivo quedó en la carpeta del contenido');
  await page.click('#layer [data-act="save"], #layer #csave, #layer .dr-foot .btn-primary'); await page.waitForTimeout(1500);
  const saved = await page.evaluate(() => (M().contents.find(x => x.id === 'cont1') || {}).files || []);
  ok(saved.length === 1 && /^https?:/.test(saved[0].url) && saved[0].t === 'image', 'al guardar, el contenido conserva el archivo: ' + JSON.stringify(saved.map(f => f.n)));
  await page.keyboard.press('Escape').catch(() => {});
  // persistencia
  await page.reload(); await page.waitForSelector('.app', { timeout: 20000 }); await page.evaluate(() => { S.brand = 0; render(); }); await page.goto(BASE + '#/app/marca/biblioteca'); await page.waitForSelector('.lib', { timeout: 15000 });
  ok(/Manual de marca\.pdf/.test(await page.textContent('.lib')), 'al recargar los archivos siguen ahí');
  const kits = JSON.parse((await get('tenants/cafelito/state/m_kits')).fields.json.stringValue); const k = kits['__marca'];
  ok(k.logos.principal && k.files.length === 2 && k.files.every(f => f.path && f.url && f.size > 0), 'datos de los archivos guardados en la nube (sin el contenido)');
  // borrar
  const pdfId = k.files.find(f => /pdf$/.test(f.name)).id; await page.click(`[data-fdel="${pdfId}"]`); await page.click('#fok'); await page.waitForTimeout(1500);
  ok(!(await objs()).some(n => /Manual-de-marca|manual-de-marca/i.test(n)), 'borrar quita el archivo de la nube');
  // celular
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 392), 'sin desborde en celular');
  await page.screenshot({ path: path.join(os.tmpdir(), 'e2e-biblioteca-movil.png') });
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto(BASE + '#/app/marca/identidad'); await page.waitForSelector('.logo-card img'); await page.screenshot({ path: path.join(os.tmpdir(), 'e2e-logos.png') });
  // Enlaces a carpetas (Drive, Dropbox…)
  await page.goto(BASE + '#/app/marca/biblioteca'); await page.waitForSelector('#lnk2'); await page.click('#lnk2'); await page.waitForSelector('#lkurl');
  await page.fill('#lkurl', 'esto no es un link'); await page.click('#lkok'); ok(/no parece válido/.test(await page.textContent('#layer')), 'un enlace inválido se rechaza con explicación');
  await page.fill('#lkurl', 'drive.google.com/drive/folders/abc123'); await page.fill('#lkname', 'Fotos de la barra móvil 2026'); await page.click('#lkok'); await page.waitForTimeout(800);
  const libt = await page.textContent('.lib'); ok(/Fotos de la barra móvil 2026/.test(libt) && /Google Drive/.test(libt), 'el enlace aparece en la biblioteca como «Google Drive»');
  ok(await page.getAttribute('.lib a[href^="https://drive.google.com/drive/folders/abc123"]', 'target') === '_blank', 'se abre en otra pestaña con https agregado');
  await page.waitForTimeout(1500); const kl = JSON.parse((await get('tenants/cafelito/state/m_kits')).fields.json.stringValue)['__marca'].files.find(f => f.link);
  ok(kl && kl.url === 'https://drive.google.com/drive/folders/abc123', 'el enlace quedó guardado en la nube');
  await page.click(`[data-fdel="${kl.id}"]`); ok(/no se toca/.test(await page.textContent('#layer')), 'quitar un enlace aclara que la carpeta original no se toca'); await page.click('#fok'); await page.waitForTimeout(500);
  // Guardado claro: Marca → Información general
  await page.goto(BASE + '#/app/marca/general'); await page.waitForSelector('#fbr');
  ok(!(await page.$('[data-roedit]')), 'sin datos, el formulario arranca abierto para completar');
  await page.fill('#bd', 'En Cafelito creemos que los grandes momentos empiezan con una taza de café.'); await page.fill('#bw', 'www.cafelito.com.ar'); await page.click('#fbr button.btn-primary');
  await page.waitForSelector('#fbr .form-saved', { timeout: 5000 }); ok(/Cambios guardados/.test(await page.textContent('#fbr')), 'al guardar aparece «Cambios guardados»');
  ok(await page.isVisible('[data-roedit]') && !(await page.isVisible('#bd')) && /www\.cafelito\.com\.ar/.test(await page.textContent('#fbr')), 'el formulario se cierra y muestra los datos con «Editar»');
  await page.waitForSelector('#syncst:has-text("Guardado"), #syncst:has-text("En la nube")', { timeout: 8000 }); ok(true, 'arriba se ve el estado del guardado en la nube');
  await page.click('[data-roedit]'); await page.waitForSelector('#bd'); ok(await page.isVisible('[data-rocancel]'), '«Editar» abre el formulario con «Cancelar»');
  await page.fill('#bw', 'cambio-que-no-se-guarda'); await page.click('[data-rocancel]'); await page.waitForTimeout(300);
  ok(/www\.cafelito\.com\.ar/.test(await page.textContent('#fbr')) && !/cambio-que-no-se-guarda/.test(await page.textContent('#fbr')), '«Cancelar» descarta lo que no se guardó');
  await page.waitForTimeout(1500); const kk = JSON.parse((await get('tenants/cafelito/state/m_kits')).fields.json.stringValue); ok(kk['__marca'].info.web === 'www.cafelito.com.ar', 'la información de la marca quedó en la nube');
  // Nueva unidad de negocio: usa la identidad de la marca (sin logo propio)
  await page.evaluate(() => { S.brand = -1; location.hash = '#/app/estrategia/mapa'; render(); }); await page.waitForSelector('[data-newunit]'); await page.click('[data-newunit]'); await page.waitForSelector('#bnm');
  ok(!(await page.$('#layer .upload')) && /usa la identidad de/.test(await page.textContent('#layer')), 'una unidad nueva no pide logo: usa la identidad de la marca');
  await page.fill('#bnm', 'Cafelito Cakes'); await page.click('#ok'); await page.waitForTimeout(1500);
  ok(JSON.parse((await get('tenants/cafelito/state/base')).fields.json.stringValue).brands.some(b => b.name === 'Cafelito Cakes'), 'la unidad nueva quedó guardada');
  // Configuración → Empresa: logo y nombre
  await page.goto(BASE + '#/app/config/empresa'); await page.waitForSelector('#logo');
  const [fc4] = await Promise.all([page.waitForEvent('filechooser'), page.click('#logo')]); await fc4.setFiles(path.join(dir, 'logo-cafelito.png'));
  await page.waitForSelector('#fe img', { timeout: 20000 }); ok(true, 'logo de la empresa subido y visible');
  ok(await page.isVisible('.side img.mark'), 'el logo aparece en el menú lateral');
  await page.click('#fe [data-roedit]'); await page.waitForSelector('#en'); await page.fill('#en', 'Cafelito Coffee House SRL'); await page.click('#fe button.btn-primary'); await page.waitForSelector('#fe .form-saved', { timeout: 5000 }); await page.waitForTimeout(1500);
  const ten = await get('tenants/cafelito'); ok(ten.fields.name.stringValue === 'Cafelito Coffee House SRL', 'el nombre de la empresa se guarda en la nube');
  const base = JSON.parse((await get('tenants/cafelito/state/base')).fields.json.stringValue); ok(base.logo && /empresa\//.test(base.logo.path), 'el logo de la empresa quedó guardado');
  ok(!errs.length, 'sin errores de JavaScript' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); console.log(fails.length ? `\n${fails.length} FALLAS` : '\nTODO OK'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
