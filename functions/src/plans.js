'use strict';
/* Planes de Brandazo: límites y plan vigente de cada empresa (etapa 2 de Planes, 11/12/2026).
   Campos en tenants/{t} (solo los escribe el servidor o el script de altas; el navegador no puede):
     plan        'gratis' | 'emprende' | 'equipo' | 'pro'
     planStatus  'prueba'   → vale hasta trialEndsAt; después la empresa pasa a Gratis (no se borra nada)
                 'activo'   → plan pagado (cuando exista el cobro) o activado a mano
                 'cortesia' → sin costo (Cafelito, Mel Galli)
                 'regalo'   → código promocional (src/promo.js): vale hasta planEndsAt; después pasa a Gratis (no se borra nada)
     trialEndsAt Timestamp (solo en prueba)
     planEndsAt  Timestamp (solo en regalo)
   Sin «plan» (empresas viejas): Gratis. Las empresas existentes se pasan a Pro cortesía con scripts/plan-empresa.js.
   La misma tabla está en public/js/32-planes.js (BZ_LIM): si cambia una, cambiar la otra. */
const INF = 1e9;
const LIMITS = {
  gratis:   { users: 1,  units: 1,   companies: 1, contacts: 100,   contentsMonth: 20,  mailsMonth: 0,     automations: 0,   ventas: false, salas: false },
  emprende: { users: 2,  units: 2,   companies: 1, contacts: 1000,  contentsMonth: INF, mailsMonth: 500,   automations: 1,   ventas: true,  salas: false },
  equipo:   { users: 5,  units: 5,   companies: 1, contacts: 5000,  contentsMonth: INF, mailsMonth: 2000,  automations: INF, ventas: true,  salas: true },
  pro:      { users: 15, units: INF, companies: 3, contacts: 20000, contentsMonth: INF, mailsMonth: 10000, automations: INF, ventas: true,  salas: true },
};
const NAMES = { gratis: 'Gratis', emprende: 'Emprendé', equipo: 'Equipo', pro: 'Pro' };
const TRIAL_DAYS = 14;
const ms = v => v == null ? null : typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : Date.parse(v) || null;

/** Plan vigente de una empresa a partir de su documento tenants/{t}. */
function effectivePlan(t, nowMs) {
  t = t || {};
  const key = LIMITS[t.plan] ? t.plan : 'gratis', status = t.planStatus || (t.plan ? 'activo' : 'sin-plan');
  if (status === 'prueba') {
    const end = ms(t.trialEndsAt);
    if (end && nowMs < end) return { key, status, trialEndsAt: end, limits: LIMITS[key] };
    return { key: 'gratis', status: 'prueba-vencida', trialEndsAt: end, limits: LIMITS.gratis };
  }
  if (status === 'regalo') {
    const end = ms(t.planEndsAt);
    if (end && nowMs < end) return { key, status, planEndsAt: end, limits: LIMITS[key] };
    return { key: 'gratis', status: 'regalo-vencido', planEndsAt: end, limits: LIMITS.gratis };
  }
  if (status === 'sin-plan') return { key: 'gratis', status, limits: LIMITS.gratis };
  return { key, status, limits: LIMITS[key] };
}

async function planOf(tenantRef, nowMs) { const s = await tenantRef.get(); return effectivePlan(s.exists ? s.data() : {}, nowMs); }

/** Error estándar cuando algo supera el plan (la pantalla muestra el mensaje tal cual). */
function limitFail(message, p, feature) {
  return { status: 403, body: { error: { code: 'PLAN_LIMIT', message, details: [{ plan: p.key, planName: NAMES[p.key], feature }] } } };
}

/** Primer día del mes en Córdoba (UTC-3, sin horario de verano) en milisegundos. */
function monthStartMs(nowMs) {
  const d = new Date(nowMs - 3 * 36e5);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) + 3 * 36e5;
}

module.exports = { LIMITS, NAMES, TRIAL_DAYS, INF, effectivePlan, planOf, limitFail, monthStartMs };
