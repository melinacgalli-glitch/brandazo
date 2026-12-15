// Cambia el plan de una empresa (lo usa la administradora de la plataforma mientras no exista el cobro online).
// Uso: GOOGLE_APPLICATION_CREDENTIALS=… node scripts/plan-empresa.js <tenantId> <gratis|emprende|equipo|pro> <activo|cortesia|prueba> [días de prueba] [--escribir]
// Sin --escribir solo muestra lo que haría. Deja constancia en tenants/{t}/audit.
const admin = require('../functions/node_modules/firebase-admin');
const { LIMITS, NAMES } = require('../functions/src/plans');
const [tid, plan, status, daysArg] = process.argv.slice(2).filter(a => !a.startsWith('--')), write = process.argv.includes('--escribir');
if (!tid || !LIMITS[plan] || !['activo', 'cortesia', 'prueba'].includes(status)) { console.error('Uso: node scripts/plan-empresa.js <tenantId> <gratis|emprende|equipo|pro> <activo|cortesia|prueba> [días] [--escribir]'); process.exit(1); }
admin.initializeApp({ projectId: 'brandazo' });
const db = admin.firestore(), TS = admin.firestore.Timestamp, FV = admin.firestore.FieldValue;
(async () => {
  const ref = db.doc(`tenants/${tid}`), s = await ref.get(); if (!s.exists) { console.error('No existe la empresa', tid); process.exit(1); }
  const d = s.data(), upd = { plan, planStatus: status, trialEndsAt: status === 'prueba' ? TS.fromMillis(Date.now() + (+daysArg || 14) * 864e5) : FV.delete(), planEndsAt: FV.delete(), planUpdatedAt: TS.now() };
  console.log(`${d.name} (${tid}): ${d.plan || 'sin plan'}/${d.planStatus || '-'} → ${NAMES[plan]}/${status}${status === 'prueba' ? ' por ' + (+daysArg || 14) + ' días' : ''}`);
  if (!write) return console.log('(solo muestra: agregá --escribir para guardarlo)');
  await ref.update(upd);
  await ref.collection('audit').doc().set({ at: TS.now(), by: 'plataforma', byName: 'Brandazo', action: 'plan-cambiado', from: d.plan || null, to: plan, status });
  console.log('Guardado.');
})();
