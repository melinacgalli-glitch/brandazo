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

/* ===== Etapa 2: administración de códigos, reporte y avisos de vencimiento ===== */
const DAY = 864e5;
const isoDay = t => new Date(t - TZ).toISOString().slice(0, 10);
const cleanTxt = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

/** Lista de códigos para la administración, con su contador. */
async function adminList(db, nowMs) {
  const snap = await db.collection('promoCodes').get();
  return { codes: snap.docs.map(d => { const c = d.data(), by = ms(c.redeemBy);
    const state = c.status !== 'activo' ? 'pausado' : by && nowMs > by ? 'vencido' : c.cap != null && (c.redeemed || 0) >= c.cap ? 'agotado' : 'activo';
    return { code: d.id, campaign: c.campaign || '', origin: c.origin || '', plan: c.plan, planName: P.NAMES[c.plan] || c.plan, months: c.months,
      redeemByMs: by, redeemBy: by ? isoDay(by) : '', cap: c.cap ?? null, status: c.status, state, redeemed: c.redeemed || 0,
      createdAtMs: ms(c.createdAt), lastRedeemedAtMs: ms(c.lastRedeemedAt) }; })
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0) || a.code.localeCompare(b.code)) };
}

/** Alta o cambio de un código. No cambia el contador ni los canjes ya hechos (los meses nuevos valen para los canjes que vengan). */
async function adminSave(deps, b, by) {
  const db = deps.db, code = norm(b.code), isNew = !!b.isNew;
  if (!codeOk(code)) throw new PromoError(400, 'PROMO_BAD_CODE', 'El código va con letras sin tilde, números, - o _, de 3 a 30 caracteres.');
  const plan = String(b.plan || ''); if (!P.LIMITS[plan] || plan === 'gratis') throw new PromoError(400, 'PROMO_BAD_PLAN', 'Elegí el plan que regala el código.');
  const months = Math.round(+b.months); if (!(months >= 1 && months <= 36)) throw new PromoError(400, 'PROMO_BAD_MONTHS', 'Los meses van de 1 a 36.');
  const redeemBy = String(b.redeemBy || ''); if (redeemBy && !/^\d{4}-\d{2}-\d{2}$/.test(redeemBy)) throw new PromoError(400, 'PROMO_BAD_DATE', 'Revisá la fecha.');
  const cap = b.cap === '' || b.cap == null ? null : Math.round(+b.cap); if (cap != null && !(cap >= 1)) throw new PromoError(400, 'PROMO_BAD_CAP', 'El cupo tiene que ser 1 o más, o vacío para sin límite.');
  const campaign = cleanTxt(b.campaign, 120), origin = cleanTxt(b.origin, 120) || campaign || code;
  const status = b.status === 'pausado' ? 'pausado' : 'activo';
  const ref = db.doc(`promoCodes/${code}`), now = deps.Timestamp.fromMillis(deps.now());
  return db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (isNew && s.exists) throw new PromoError(409, 'PROMO_EXISTS', `Ya existe un código ${code}. Elegí otro nombre o editá ese.`);
    if (!isNew && !s.exists) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe.');
    const cur = s.exists ? s.data() : {};
    if (cap != null && cap < (cur.redeemed || 0)) throw new PromoError(400, 'PROMO_BAD_CAP', `Ya se canjeó ${cur.redeemed} veces: el cupo no puede ser menor.`);
    const upd = { code, plan, months, campaign: campaign || code, origin, redeemBy: redeemBy ? deps.Timestamp.fromMillis(Date.parse(redeemBy + 'T23:59:59.999-03:00')) : null,
      cap, status, redeemed: cur.redeemed || 0, updatedAt: now, updatedBy: by, ...(s.exists ? {} : { createdAt: now, createdBy: by }) };
    tx.set(ref, upd, { merge: true });
    return { code, saved: true, created: !s.exists };
  });
}

/** Reporte de un código: cada canje con la empresa, cómo llegó y en qué está hoy. */
async function report(db, raw, nowMs) {
  const code = norm(raw); if (!codeOk(code)) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe.');
  const cs = await db.doc(`promoCodes/${code}`).get(); if (!cs.exists) throw new PromoError(404, 'PROMO_NOT_FOUND', 'Ese código no existe.');
  const rs = (await db.collection('promoRedemptions').where('code', '==', code).get()).docs.map(d => d.data());
  const tenants = await Promise.all(rs.map(r => db.doc(`tenants/${r.tenantId}`).get()));
  const rows = rs.map((r, i) => { const t = tenants[i].exists ? tenants[i].data() : null, end = ms(r.endsAt), p = t ? P.effectivePlan(t, nowMs) : null;
    const now = !t ? 'Empresa borrada' : t.promo && t.promo.code === code && p.status === 'regalo' ? 'Regalo vigente' : p.status === 'regalo-vencido' ? 'Terminó el regalo: plan Gratis' : p.status === 'activo' ? `Paga el plan ${P.NAMES[p.key]}` : p.status === 'cortesia' ? `Cortesía ${P.NAMES[p.key]}` : `Plan ${P.NAMES[p.key] || 'Gratis'}`;
    return { tenantId: r.tenantId, tenantName: (t && t.name) || r.tenantName || r.tenantId, email: r.email || '', via: r.via, atMs: ms(r.at), endsAtMs: end,
      daysLeft: end && end > nowMs ? Math.ceil((end - nowMs) / DAY) : 0, now, paying: !!(p && p.status === 'activo') }; })
    .sort((a, b) => (b.atMs || 0) - (a.atMs || 0));
  const c = cs.data();
  return { code, campaign: c.campaign || '', origin: c.origin || '', planName: P.NAMES[c.plan], months: c.months, redeemed: c.redeemed || 0, rows,
    totals: { total: rows.length, vigentes: rows.filter(r => r.now === 'Regalo vigente').length, pagan: rows.filter(r => r.paying).length,
      porLink: rows.filter(r => r.via === 'link').length, porCodigo: rows.filter(r => r.via === 'codigo').length, porAdmin: rows.filter(r => r.via === 'admin').length } };
}

/** Avisos por mail 15 y 3 días antes de que termine el regalo, al Dueño de la empresa. Uno por aviso (se registra en tenants/{t}/planAlerts). */
async function sendExpiryAlerts(deps) {
  const { sendMail } = require('./mailer'), { mailHtml } = require('./planAlerts');
  const now = deps.now(), cfg = deps.resend || {}, configured = !!(cfg.apiKey && cfg.from), out = [];
  const snap = await deps.db.collection('tenants').where('planStatus', '==', 'regalo').get();
  for (const d of snap.docs) {
    try {
      const t = d.data(), end = ms(t.planEndsAt); if (!t.promo || !end || end <= now) continue;
      const left = Math.ceil((end - now) / DAY), which = left <= 3 ? 'd3' : left <= 15 ? 'd15' : null; if (!which) continue;
      const ref = deps.db.doc(`tenants/${d.id}/planAlerts/promo-${norm(t.promo.code)}-${which}`);
      if ((await ref.get()).exists) { out.push({ tid: d.id, which, skipped: 'ya enviado' }); continue; }
      const mem = (await deps.db.collection(`tenants/${d.id}/members`).get()).docs.map(x => ({ uid: x.id, ...x.data() })).filter(m => m.email);
      const to = mem.find(m => m.uid === t.ownerUid) || mem.find(m => m.role === 'Dueño');
      if (!to) { out.push({ tid: d.id, which, skipped: 'sin mail del Dueño' }); continue; }
      if (!configured) { out.push({ tid: d.id, which, to: to.email, skipped: 'falta configurar el envío' }); continue; }
      const plan = P.NAMES[t.plan] || t.plan, date = dmy(end), dias = left === 1 ? 'mañana' : `en ${left} días`, nombre = String(to.name || '').trim().split(/\s+/)[0] || '';
      const subject = left === 1 ? `Tu regalo ${plan} termina mañana` : `Tu regalo ${plan} termina ${dias}`;
      const html = mailHtml({ title: `${nombre ? 'Hola ' + nombre + ', t' : 'T'}u regalo ${plan} termina ${dias}`,
        sub: `${t.name || 'Tu empresa'} · ${t.promo.origin || t.promo.code}`,
        box: `El plan <b>${esc(plan)}</b> que activaste con el código <b>${esc(t.promo.code)}</b> vale hasta el <b>${date}</b>. Después tu cuenta pasa al plan Gratis: no se borra nada, pero vuelven sus límites. Si querés seguir igual, elegí tu plan antes de esa fecha.`,
        rows: [], button: 'Elegir mi plan', link: 'https://www.brandazo.com.ar/#/app/config/plan',
        note: `Te llega porque sos ${t.ownerUid === to.uid ? 'quien creó' : 'Dueño/a de'} esta cuenta de Brandazo. Te avisamos 15 y 3 días antes de que termine el regalo.` });
      let id; try { id = (await sendMail(deps, cfg, { to: to.email, subject, html, idempotencyKey: `${d.id}-promo-${which}-${t.promo.code}` })).id; }
      catch (e) { out.push({ tid: d.id, which, error: e.message.replace(/^(Resend|SendGrid) /, '') }); continue; }
      await ref.set({ at: deps.Timestamp.fromMillis(now), to: to.email, subject, providerId: id || null, kind: 'regalo-' + which, code: t.promo.code, endsAt: t.planEndsAt });
      out.push({ tid: d.id, which, sent: to.email });
    } catch (e) { console.error('[avisosRegalo] empresa', d.id, e && e.message); }
  }
  return out;
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = { PromoError, norm, endAfterMonths, info, redeem, checkCode, adminList, adminSave, report, sendExpiryAlerts };
