// Alta o cambio de un código promocional (mientras no exista la pantalla de alta en la administración).
// Uso: GOOGLE_APPLICATION_CREDENTIALS=… node scripts/codigo-promo.js <CÓDIGO> --plan emprende --meses 12 --hasta 2027-01-31
//        [--campana "Ebook Tus objetivos para 2027"] [--origen "Regalo Mapa 2027"] [--cupo N] [--pausar|--activar] [--escribir]
// --hasta es el último día para canjearlo (inclusive, hora de Córdoba). Sin --escribir solo muestra lo que haría.
const admin = require('../functions/node_modules/firebase-admin');
const { LIMITS, NAMES } = require('../functions/src/plans');
const a = process.argv.slice(2), arg = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; }, write = a.includes('--escribir');
const code = String(a[0] || '').toUpperCase();
if (!/^[A-Z0-9_-]{3,30}$/.test(code)) { console.error('Falta el código (letras, números, - o _).'); process.exit(1); }
admin.initializeApp({ projectId: 'brandazo' });
const db = admin.firestore(), TS = admin.firestore.Timestamp;
(async () => {
  const ref = db.doc(`promoCodes/${code}`), s = await ref.get(), cur = s.exists ? s.data() : {};
  const plan = arg('plan') || cur.plan, months = +(arg('meses') || cur.months), hasta = arg('hasta');
  if (!LIMITS[plan] || !(months > 0)) { console.error('Indicá --plan (gratis|emprende|equipo|pro) y --meses.'); process.exit(1); }
  if (hasta && !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) { console.error('--hasta va como AAAA-MM-DD'); process.exit(1); }
  const upd = { code, plan, months,
    campaign: arg('campana') || cur.campaign || code, origin: arg('origen') || cur.origin || arg('campana') || cur.campaign || code,
    redeemBy: hasta ? TS.fromMillis(Date.parse(hasta + 'T23:59:59.999-03:00')) : (cur.redeemBy || null),
    cap: arg('cupo') != null ? +arg('cupo') : (cur.cap ?? null),
    status: a.includes('--pausar') ? 'pausado' : a.includes('--activar') || !s.exists ? 'activo' : cur.status,
    redeemed: cur.redeemed || 0, updatedAt: TS.now(), ...(s.exists ? {} : { createdAt: TS.now() }) };
  console.log(`${s.exists ? 'Cambia' : 'Crea'} ${code}: ${NAMES[plan]} por ${months} meses · canje hasta ${upd.redeemBy ? upd.redeemBy.toDate().toISOString() : 'sin fecha'} · cupo ${upd.cap ?? 'sin límite'} · ${upd.status} · origen «${upd.origin}» · canjes ${upd.redeemed}`);
  if (!write) return console.log('(solo muestra: agregá --escribir para guardarlo)');
  await ref.set(upd, { merge: true }); console.log('Guardado.');
})();
