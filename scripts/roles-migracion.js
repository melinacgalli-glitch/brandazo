// Una vez, antes de publicar los roles nuevos (11/12/2026): deja anotada en el registro de aprobaciones (state/m_approvals)
// la aprobación de cada contenido que HOY figura aprobado, programado o publicado, con la huella de su versión actual.
// Así nada de lo ya aprobado vuelve a «En revisión» cuando la app empieza a exigir la aprobación registrada.
// No toca los contenidos ni los roles (el rol guardado «Marketing» queda igual: se muestra como «Responsable de Marketing»).
// Uso: GOOGLE_APPLICATION_CREDENTIALS=… node scripts/roles-migracion.js [--escribir] [--empresa=<id>]   (sin --escribir solo muestra)
const admin = require('../functions/node_modules/firebase-admin');
if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'brandazo' });
const db = admin.firestore(), write = process.argv.includes('--escribir');
const only = (process.argv.find(a => a.startsWith('--empresa=')) || '').slice(10);
const AP_DONE = ['Aprobado', 'Programado', 'Publicado'], AP_DEC = ['aprobada', 'ajustes', 'cambios'];
// La misma huella que public/js/35-roles.js (apHash)
function apHash(c) {
  const files = (c.files || []).map(x => [x.path || x.url || x.n || '', x.t || ''].join(':')).join('|');
  const s = [c.title, c.channel, c.brand, c.format, c.copy, c.hashtags, c.cta, files].map(v => String(v == null ? '' : v).trim()).join('␞');
  let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36) + '.' + s.length.toString(36);
}
const last = (log, id, kind) => log.find(e => e && e.targetId === id && (e.kind || 'idea') === kind && AP_DEC.includes(e.decision)) || null;
// cNorm de la app: lo que no era «Idea» antes del flujo de aprobación cuenta como idea aprobada
const legacy = c => c.ideaLegacy || (!c.ideaSt && c.status !== 'Idea');
async function migrate(tid) {
  const st = db.collection(`tenants/${tid}/state`);
  const [cs, as] = await Promise.all([st.doc('m_contents').get(), st.doc('m_approvals').get()]);
  if (!cs.exists) return { tid, piezas: 0, ideas: 0 };
  const contents = JSON.parse(cs.data().json || '[]'), log = as.exists ? JSON.parse(as.data().json || '[]') : [];
  const at = new Date().toISOString(), add = [];
  let rnd = 0; const id = () => 'mig' + Date.now().toString(36) + (rnd++).toString(36);
  for (const c of contents) {
    if (c.planId && c.ideaSt === 'aprobada' && !legacy(c)) { const e = last(log, c.id, 'idea'); if (!e || e.decision !== 'aprobada') add.push({ id: id(), at, by: 'Migración de roles', byUid: null, kind: 'idea', decision: 'aprobada', targetId: c.id, migrated: true }); }
    if (AP_DONE.includes(c.status)) { const e = last(log, c.id, 'pieza'); if (!e || e.decision !== 'aprobada' || e.hash !== apHash(c)) add.push({ id: id(), at, by: 'Migración de roles', byUid: null, kind: 'pieza', decision: 'aprobada', targetId: c.id, hash: apHash(c), migrated: true }); }
  }
  const r = { tid, piezas: add.filter(x => x.kind === 'pieza').length, ideas: add.filter(x => x.kind === 'idea').length };
  if (write && add.length) await st.doc('m_approvals').set({ json: JSON.stringify([...add, ...log]), updatedAt: admin.firestore.Timestamp.now(), by: 'migracion-roles' });
  return r;
}
module.exports = { apHash, migrate };
if (require.main === module) (async () => {
  const ts = only ? [only] : (await db.collection('tenants').get()).docs.map(d => d.id);
  for (const t of ts) { const r = await migrate(t); console.log(`${r.tid}: ${r.piezas} pieza(s) y ${r.ideas} idea(s) aprobadas para anotar`); }
  console.log(write ? 'Guardado.' : '(solo muestra: agregá --escribir para guardarlo)');
})().catch(e => { console.error(e); process.exit(1); });
