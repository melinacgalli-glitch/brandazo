'use strict';
/* Códigos promocionales (etapa 1, 15/12/2026). El primero: MAPA2027 (regalo del ebook «Tus objetivos para 2027» de melgalli).
   promoCodes/{CÓDIGO}  (solo servidor; firestore.rules no deja leerlo ni escribirlo desde el navegador)
     code, campaign (nombre de la campaña), origin (etiqueta que queda en la cuenta), plan, months,
     redeemBy (Timestamp: último momento para canjear), cap (null = sin cupo), status 'activo' | 'pausado', redeemed (contador)
   promoRedemptions/{CÓDIGO}__{uid}  un canje por persona y código (la misma persona no lo usa en dos empresas)
   En la empresa (tenants/{t}) el canje deja:
     plan, planStatus 'regalo', planEndsAt (fin del día del vencimiento, en Córdoba), trialEndsAt borrado
     promo { code, campaign, origin, plan, months, redeemedAt, endsAt, via 'link'|'codigo'|'admin', uid }
   Al vencer, plans.effectivePlan la trata como Gratis sin tocar nada (no se borra ningún dato).
   Reglas: una promoción por empresa (no se suman), no sirve si la empresa ya tiene un plan pago o de cortesía,
   reemplaza la prueba de 14 días. */
const P = require('./plans');
const TZ = 3 * 36e5; // Córdoba: UTC-3, sin horario de verano

const norm = c => String(c || '').trim().toUpperCase().replace(/\s+/g, '');
const codeOk = c => /^[A-Z0-9_-]{3,30}$/.test(c);
class PromoError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

/** Fin del día (23:59:59 en Córdoba) del mismo día del mes, `months` meses después de `fromMs`. */
function endAfterMonths(fromMs, months) {
  const d = new Date(fromMs - TZ), y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // 29/02 o 31 → último día de ese mes
  return Date.UTC(y, m, Math.min(day, last), 23, 59, 59, 999) + TZ;
}
const ms = v => v == null ? null : typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : Date.parse(v) || null;
const dmy = t => { const d = new Date(t - TZ); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };

/** Valida el código (sin canjearlo). Devuelve el documento del código o lanza PromoError con el mensaje para la persona. */
function checkCode(snap, nowMs) {
  if (!snap.exists) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe. Revisá que esté bien escrito.');
  const c = snap.data();
  if (c.status !== 'activo') throw new PromoError(409, 'PROMO_PAUSED', 'Este código no está disponible en este momento.');
  if (ms(c.redeemBy) && nowMs > ms(c.redeemBy)) throw new PromoError(410, 'PROMO_EXPIRED', 'Este código ya venció.');
  if (c.cap != null && (c.redeemed || 0) >= c.cap) throw new PromoError(409, 'PROMO_FULL', 'Ya se usaron todos los canjes de este código.');
  if (!P.LIMITS[c.plan] || !(c.months > 0)) throw new PromoError(500, 'PROMO_BAD', 'Este código está mal configurado. Escribinos y lo resolvemos.');
  return c;
}

/** Info pública de un código para mostrar antes de canjearlo. */
async function info(db, raw, nowMs) {
  const code = norm(raw);
  if (!codeOk(code)) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe. Revisá que esté bien escrito.');
  const c = checkCode(await db.doc(`promoCodes/${code}`).get(), nowMs);
  return { code, plan: c.plan, planName: P.NAMES[c.plan], months: c.months, origin: c.origin || c.campaign || code, redeemByMs: ms(c.redeemBy) };
}

/** Canjea el código en la empresa tid para la persona uid. Todo en una transacción (sin canjes dobles). */
async function redeem(deps, { tid, uid, email, raw, via, byName }) {
  const db = deps.db, now = deps.now(), code = norm(raw);
  if (!codeOk(code)) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe. Revisá que esté bien escrito.');
  const CR = db.doc(`promoCodes/${code}`), T = db.doc(`tenants/${tid}`), RR = db.doc(`promoRedemptions/${code}__${uid}`);
  return db.runTransaction(async tx => {
    const [cs, ts, rs] = await Promise.all([tx.get(CR), tx.get(T), tx.get(RR)]);
    const c = checkCode(cs, now);
    if (!ts.exists) throw new PromoError(404, 'NO_TENANT', 'No encontramos la empresa.');
    const t = ts.data();
    if (t.promo && t.promo.code === code) throw new PromoError(409, 'PROMO_USED', 'Esta cuenta ya usó este código.');
    if (t.promo) throw new PromoError(409, 'PROMO_OTHER', 'Esta cuenta ya tiene una promoción y no se pueden sumar.');
    if (rs.exists) throw new PromoError(409, 'PROMO_USED', 'Ya usaste este código en otra empresa: vale uno por persona.');
    const p = P.effectivePlan(t, now);
    if (p.key !== 'gratis' && (p.status === 'activo' || p.status === 'cortesia')) throw new PromoError(409, 'PROMO_HAS_PLAN', `Tu cuenta ya tiene el plan ${P.NAMES[p.key]}. Este código es para cuentas en prueba o en el plan Gratis.`);
    const end = endAfterMonths(now, c.months), at = deps.Timestamp.fromMillis(now), endsAt = deps.Timestamp.fromMillis(end);
    const promo = { code, campaign: c.campaign || code, origin: c.origin || c.campaign || code, plan: c.plan, months: c.months, redeemedAt: at, endsAt, via, uid };
    tx.update(T, { plan: c.plan, planStatus: 'regalo', planEndsAt: endsAt, trialEndsAt: deps.FieldValue.delete(), planUpdatedAt: at, promo });
    tx.set(RR, { code, uid, email: email || '', tenantId: tid, tenantName: t.name || tid, via, at, endsAt, from: { plan: t.plan || null, planStatus: t.planStatus || null } });
    tx.update(CR, { redeemed: (c.redeemed || 0) + 1, lastRedeemedAt: at });
    tx.set(T.collection('audit').doc(), { at, by: via === 'admin' ? 'plataforma' : uid, byName: byName || email || '', action: 'codigo-canjeado', code, plan: c.plan, endsAt, via });
    return { code, plan: c.plan, planName: P.NAMES[c.plan], months: c.months, origin: promo.origin, endsAtMs: end, endsAtText: dmy(end) };
  });
}

module.exports = { PromoError, norm, endAfterMonths, info, redeem, checkCode };
