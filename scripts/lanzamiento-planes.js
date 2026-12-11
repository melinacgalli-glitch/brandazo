// Una vez, antes de publicar la etapa 2 de Planes: empresas existentes a Pro sin costo y datos del mail de Cafelito.
// Uso: GOOGLE_APPLICATION_CREDENTIALS=… node scripts/lanzamiento-planes.js [--escribir]   (sin --escribir solo muestra)
const admin = require('../functions/node_modules/firebase-admin');
admin.initializeApp({ projectId: 'brandazo' });
const db = admin.firestore(), TS = admin.firestore.Timestamp, write = process.argv.includes('--escribir');
const PRO = ['cafelito', 'cafelito-pruebas', 'mel-galli-n5pg'];
const MAIL = { cafelito: { brandName: 'Cafelito', tagline: 'Let coffee connect us.', instagram: 'cafelito.co' } };
(async () => {
  for (const tid of PRO) { const ref = db.doc(`tenants/${tid}`), s = await ref.get(); if (!s.exists) { console.log('NO EXISTE', tid); continue; }
    const d = s.data(); console.log(`${d.name}: ${d.plan || 'sin plan'} → Pro (cortesía)`);
    if (write && !(d.plan === 'pro' && d.planStatus === 'cortesia')) { await ref.update({ plan: 'pro', planStatus: 'cortesia', planUpdatedAt: TS.now() });
      await ref.collection('audit').doc().set({ at: TS.now(), by: 'plataforma', byName: 'Brandazo', action: 'plan-cambiado', from: d.plan || null, to: 'pro', status: 'cortesia' }); } }
  for (const [tid, m] of Object.entries(MAIL)) { console.log(`settings/mail de ${tid}:`, JSON.stringify(m)); if (write) await db.doc(`tenants/${tid}/settings/mail`).set({ ...m, updatedAt: TS.now() }, { merge: true }); }
  console.log(write ? 'Guardado.' : '(solo muestra: agregá --escribir para guardarlo)');
})();
