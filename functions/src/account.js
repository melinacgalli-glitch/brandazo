'use strict';
/* Mails de cuenta con la marca Brandazo (en vez de las plantillas de Firebase, que en este proyecto no se pueden editar).
   POST /api/v1/cuenta/recuperar  {email}            → mail «Creá una contraseña nueva»
   POST /api/v1/cuenta/verificar  (sesión de Firebase) → mail «Confirmá tu email»
   - El enlace lleva a https://www.brandazo.com.ar/accion?mode=…&oobCode=… (pantallas propias).
   - Se manda con Resend (secreto RESEND). Si no está configurado responde {fallback:true} y el navegador usa el mail de Firebase.
   - Recuperar responde igual exista o no la cuenta (no revela quién está registrado). Límite: 3 por email por hora. */
const crypto = require('node:crypto');
const { sendMail } = require('./mailer');
const { PromoError, ...promo } = require('./promo');
const APP = 'https://www.brandazo.com.ar';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
class HttpError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const emailOk = e => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function ownLink(firebaseLink) {
  const u = new URL(firebaseLink), mode = u.searchParams.get('mode'), code = u.searchParams.get('oobCode');
  if (!mode || !code) throw new Error('Enlace de Firebase sin código');
  return `${APP}/accion?` + new URLSearchParams({ mode, oobCode: code, lang: 'es' });
}
function mailHtml({ title, text, button, link, foot }) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#F4F4F5"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F4F5;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border-radius:12px;padding:28px">
   <tr><td style="font:800 22px Arial,sans-serif;color:#0E0E10"><span style="color:#FF2D87">/</span>brandazo</td></tr>
   <tr><td style="padding-top:20px;font:700 22px/28px Arial,sans-serif;color:#0E0E10">${esc(title)}</td></tr>
   <tr><td style="padding:8px 0 20px;font:15px/22px Arial,sans-serif;color:#3F3F46">${text}</td></tr>
   <tr><td><a href="${esc(link)}" style="display:inline-block;background:#FF2D87;color:#0E0E10;text-decoration:none;font:700 15px Arial,sans-serif;padding:12px 20px;border-radius:8px">${esc(button)}</a></td></tr>
   <tr><td style="padding-top:20px;font:13px/19px Arial,sans-serif;color:#5C5C66">Si el botón no funciona, copiá este enlace en el navegador:<br><a href="${esc(link)}" style="color:#C2005F;word-break:break-all">${esc(link)}</a></td></tr>
   <tr><td style="padding-top:20px;border-top:1px solid #E4E4E7;margin-top:20px;font:12px/18px Arial,sans-serif;color:#5C5C66">${foot}</td></tr>
  </table></td></tr></table></body></html>`;
}
async function send(deps, to, subject, html) { await sendMail(deps, deps.resend, { to, subject, html }); }
async function limit(deps, email) {
  const hour = Math.floor(deps.now() / 36e5), id = crypto.createHash('sha256').update(email).digest('hex').slice(0, 24) + '_' + hour;
  const ref = deps.db.doc(`accountMailLimits/${id}`);
  const n = await deps.db.runTransaction(async tx => { const s = await tx.get(ref); const v = (s.exists ? s.data().n : 0) + 1; tx.set(ref, { n: v, expireAt: deps.Timestamp.fromMillis((hour + 2) * 36e5) }); return v; });
  if (n > 3) throw new HttpError(429, 'RATE_LIMITED', 'Pediste varios enlaces seguidos. Esperá una hora o revisá los mails que ya te llegaron (también en spam).');
}

async function handleAccount(req, res, deps) {
  const m = req.path.match(/\/cuenta\/(recuperar|verificar|empresa|invitar|unirse|codigo-ver|codigo|codigo-admin|codigos-lista|codigos-guardar|codigos-reporte)\/?$/);
  try {
    if (m && /^codigo/.test(m[1])) { if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Usá POST.'); return res.status(200).json(await promoRoute(m[1], req, deps)); }
    if (m && m[1] === 'invitar') { if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Usá POST.'); return res.status(201).json(await invite(req, deps)); }
    if (m && m[1] === 'unirse') { if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Usá POST.'); return res.status(200).json(await join(req, deps)); }
    if (m && m[1] === 'empresa') { if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Usá POST.'); return res.status(201).json(await createCompany(req, deps)); }
    if (!m) throw new HttpError(404, 'NOT_FOUND', 'Ruta inexistente.');
    if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Usá POST.');
    const configured = !!(deps.resend && deps.resend.apiKey && deps.resend.from);
    if (m[1] === 'recuperar') {
      const email = String((req.body || {}).email || '').trim().toLowerCase();
      if (!emailOk(email)) throw new HttpError(400, 'BAD_EMAIL', 'Revisá el formato del email.');
      if (!configured) return res.json({ fallback: true });
      await limit(deps, email);
      let link; try { link = ownLink(await deps.auth.generatePasswordResetLink(email, { url: `${APP}/#/login` })); }
      catch (e) { if (e.code === 'auth/user-not-found' || e.code === 'auth/email-not-found') return res.json({ ok: true }); throw e; }
      await send(deps, email, 'Creá una contraseña nueva para Brandazo', mailHtml({ title: 'Creá una contraseña nueva', text: `Recibimos un pedido para cambiar la contraseña de <b>${esc(email)}</b> en Brandazo. Tocá el botón para elegir una nueva. El enlace sirve una sola vez y vence en una hora.`, button: 'Crear contraseña nueva', link, foot: 'Si no lo pediste vos, ignorá este mail: tu contraseña no cambia.' }));
      return res.json({ ok: true });
    }
    // verificar: necesita la sesión de la persona
    const h = req.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
    if (!tok) throw new HttpError(401, 'NO_SESSION', 'Iniciá sesión.');
    let user; try { user = await deps.auth.verifyIdToken(tok); } catch { throw new HttpError(401, 'NO_SESSION', 'La sesión venció. Volvé a iniciar sesión.'); }
    if (!user.email) throw new HttpError(400, 'BAD_EMAIL', 'La cuenta no tiene email.');
    if (user.email_verified) return res.json({ ok: true, alreadyVerified: true });
    if (!configured) return res.json({ fallback: true });
    await limit(deps, user.email);
    const link = ownLink(await deps.auth.generateEmailVerificationLink(user.email, { url: `${APP}/#/app/inicio` }));
    await send(deps, user.email, 'Confirmá tu email para entrar a Brandazo', mailHtml({ title: 'Confirmá tu email', text: `Para terminar de crear tu cuenta en Brandazo, confirmá que <b>${esc(user.email)}</b> es tuyo.`, button: 'Confirmar mi email', link, foot: 'Si no creaste una cuenta en Brandazo, ignorá este mail.' }));
    return res.json({ ok: true });
  } catch (e) {
    if (e instanceof PromoError) return res.status(e.status).json({ error: { code: e.code, message: e.message } });
    const err = e instanceof HttpError ? e : m && m[1] === 'empresa' ? new HttpError(500, 'CREATE_FAILED', 'No se pudo crear la empresa. Probá de nuevo en unos minutos.') : m && /^codigo/.test(m[1]) ? new HttpError(500, 'PROMO_FAILED', 'No pudimos aplicar el código. Probá de nuevo en unos minutos.') : m && m[1] === 'invitar' ? new HttpError(500, 'INVITE_FAILED', 'No se pudo crear la invitación. Probá de nuevo en unos minutos.') : new HttpError(502, 'SEND_FAILED', 'No pudimos mandar el mail. Probá de nuevo en unos minutos.');
    if (!(e instanceof HttpError)) console.error('[cuenta]', e.code || '', e.message);
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
}

/* POST /api/v1/cuenta/empresa {name}  (sesión con email verificado) → crea la empresa y deja a la persona como Dueño.
   - Primera empresa: 14 días de prueba del plan Equipo; después pasa sola a Gratis (no se borra nada).
   - Más empresas: solo si alguna de las suyas tiene un plan que lo permite (Pro: 3); la nueva hereda ese plan.
   - Administradores de la plataforma (config/platform.admins): sin límite. */
async function createCompany(req, deps) {
  const P = require('./plans');
  const h = req.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw new HttpError(401, 'NO_SESSION', 'Iniciá sesión.');
  let user; try { user = await deps.auth.verifyIdToken(tok); } catch { throw new HttpError(401, 'NO_SESSION', 'La sesión venció. Volvé a iniciar sesión.'); }
  if (!user.email || !user.email_verified) throw new HttpError(403, 'NOT_VERIFIED', 'Primero confirmá tu email.');
  const b = req.body || {}, name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (name.length < 2) throw new HttpError(422, 'VALIDATION', 'Escribí el nombre de tu empresa o marca.');
  const industry = String(b.industry || '').trim().slice(0, 60), now = deps.now();
  const plat = await deps.db.doc('config/platform').get();
  const admin = plat.exists && (plat.data().admins || []).map(x => String(x).toLowerCase()).includes(user.email.toLowerCase());
  const owned = (await deps.db.collection('tenants').where('ownerUid', '==', user.uid).get()).docs.map(d => d.data());
  let plan = { plan: 'equipo', planStatus: 'prueba', trialEndsAt: deps.Timestamp.fromMillis(now + P.TRIAL_DAYS * 864e5) };
  if (owned.length) {
    const best = owned.map(t => ({ t, p: P.effectivePlan(t, now) })).sort((a, b2) => b2.p.limits.companies - a.p.limits.companies)[0];
    if (!admin && owned.length >= best.p.limits.companies) throw new HttpError(403, 'PLAN_LIMIT', `Tu plan ${P.NAMES[best.p.key]} permite ${best.p.limits.companies} empresa${best.p.limits.companies > 1 ? 's' : ''}. Para sumar otra, pasá al plan Pro.`);
    plan = best.p.status === 'prueba' ? { plan: best.t.plan, planStatus: 'prueba', trialEndsAt: best.t.trialEndsAt }
      : best.p.status === 'regalo' ? { plan: best.t.plan, planStatus: 'regalo', planEndsAt: best.t.planEndsAt } : { plan: best.p.key, planStatus: best.p.status === 'cortesia' ? 'cortesia' : best.p.key === 'gratis' ? 'activo' : best.p.status };
  }
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'empresa';
  const tid = slug + '-' + crypto.randomBytes(3).toString('hex'), at = deps.Timestamp.fromMillis(now), T = deps.db.collection('tenants').doc(tid);
  const batch = deps.db.batch();
  batch.set(T, { name, country: 'Argentina', industry, size: '1', ownerUid: user.uid, createdAt: at, selfSignup: true, ...plan });
  batch.set(T.collection('members').doc(user.uid), { uid: user.uid, email: user.email.toLowerCase(), name: user.name || '', role: 'Dueño', status: 'Activo', joinedAt: at });
  batch.set(T.collection('audit').doc(), { at, by: user.uid, byName: user.name || user.email, action: 'empresa-creada', plan: plan.plan, planStatus: plan.planStatus });
  await batch.commit();
  const out = { tenantId: tid, name, plan: plan.plan, planStatus: plan.planStatus, trialEndsAtMs: plan.trialEndsAt ? plan.trialEndsAt.toMillis() : null };
  // Código promocional (link ?ref=… o «¿Tenés un código?»): reemplaza la prueba. Si no sirve, la empresa queda creada igual con la prueba.
  const code = String(b.code || '').trim();
  if (code) {
    try { out.promo = await promo.redeem(deps, { tid, uid: user.uid, email: user.email, raw: code, via: b.via === 'link' ? 'link' : 'codigo', byName: user.name || user.email });
      Object.assign(out, { plan: out.promo.plan, planStatus: 'regalo', trialEndsAtMs: null }); }
    catch (e) { if (!(e instanceof PromoError)) console.error('[codigo]', e.message); out.promoError = e instanceof PromoError ? e.message : 'No pudimos aplicar el código. Probá cargarlo en Configuración › Plan.'; }
  }
  return out;
}

/* Códigos promocionales (src/promo.js)
   POST /api/v1/cuenta/codigo-ver   {code}                    → qué da el código (sin sesión; no canjea)
   POST /api/v1/cuenta/codigo       {tenantId, code}          → canje desde Configuración › Plan (Dueño o Admin)
   POST /api/v1/cuenta/codigo-admin {email, code, tenantId?}  → la administradora de la plataforma lo aplica a la empresa de esa persona
   POST /api/v1/cuenta/codigos-lista {}                        → códigos con su contador (administración)
   POST /api/v1/cuenta/codigos-guardar {code, isNew, plan, months, redeemBy, cap, campaign, origin, status} → alta o cambio (administración)
   POST /api/v1/cuenta/codigos-reporte {code}                  → canjes del código y en qué está cada cuenta hoy (administración) */
async function promoRoute(kind, req, deps) {
  const b = req.body || {};
  if (kind === 'codigo-ver') return promo.info(deps.db, b.code, deps.now());
  const h = req.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw new HttpError(401, 'NO_SESSION', 'Iniciá sesión.');
  let user; try { user = await deps.auth.verifyIdToken(tok); } catch { throw new HttpError(401, 'NO_SESSION', 'La sesión venció. Volvé a iniciar sesión.'); }
  if (!user.email || !user.email_verified) throw new HttpError(403, 'NOT_VERIFIED', 'Primero confirmá tu email.');
  if (kind === 'codigo') {
    const R = require('./roles'), tid = String(b.tenantId || '');
    if (!/^[a-z0-9-]{1,100}$/.test(tid)) throw new HttpError(400, 'BAD_TENANT', 'Falta la empresa.');
    const me = await deps.db.doc(`tenants/${tid}/members/${user.uid}`).get();
    if (!me.exists || !R.can(me.data().role, 'empresa')) throw new HttpError(403, 'FORBIDDEN', 'Solo el Dueño o un Admin pueden cargar un código.');
    return promo.redeem(deps, { tid, uid: user.uid, email: user.email, raw: b.code, via: 'codigo', byName: me.data().name || user.email });
  }
  // Desde acá, solo la administración de la plataforma (config/platform.admins)
  const plat = await deps.db.doc('config/platform').get();
  if (!(plat.exists && (plat.data().admins || []).map(x => String(x).toLowerCase()).includes(user.email.toLowerCase()))) throw new HttpError(403, 'FORBIDDEN', 'Solo la administración de Brandazo puede hacer esto.');
  if (kind === 'codigos-lista') return promo.adminList(deps.db, deps.now());
  if (kind === 'codigos-guardar') return promo.adminSave(deps, b, user.email);
  if (kind === 'codigos-reporte') return promo.report(deps.db, b.code, deps.now());
  // codigo-admin
  const email = String(b.email || '').trim().toLowerCase();
  if (!emailOk(email)) throw new HttpError(400, 'BAD_EMAIL', 'Revisá el formato del email.');
  let target; try { target = await deps.auth.getUserByEmail(email); } catch { throw new HttpError(404, 'NO_USER', 'No hay ninguna cuenta de Brandazo con ese email.'); }
  const owned = (await deps.db.collection('tenants').where('ownerUid', '==', target.uid).get()).docs;
  if (!owned.length) throw new HttpError(404, 'NO_TENANT', 'Esa persona creó su usuario pero todavía no creó su empresa. Pedile que la cree y volvé a aplicarlo.');
  const tid = String(b.tenantId || '') || (owned.length === 1 ? owned[0].id : '');
  if (!tid) return { choose: owned.map(d => ({ tenantId: d.id, name: d.data().name || d.id })) };
  if (!owned.some(d => d.id === tid)) throw new HttpError(400, 'BAD_TENANT', 'Esa empresa no es de esa persona.');
  const r = await promo.redeem(deps, { tid, uid: target.uid, email, raw: b.code, via: 'admin', byName: user.email });
  return { ...r, tenantId: tid, tenantName: (owned.find(d => d.id === tid).data().name) || tid };
}

/* POST /api/v1/cuenta/invitar {tenantId, invites:[{email, role}]}  (Dueño o Admin de la empresa)
   Crea las invitaciones controlando el límite de usuarios del plan: personas del equipo + invitaciones pendientes
   (sin contar dos veces a quien ya entró). El navegador ya no puede crear invitaciones directo (firestore.rules). */
async function invite(req, deps) {
  const P = require('./plans'), R = require('./roles');
  const h = req.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw new HttpError(401, 'NO_SESSION', 'Iniciá sesión.');
  let user; try { user = await deps.auth.verifyIdToken(tok); } catch { throw new HttpError(401, 'NO_SESSION', 'La sesión venció. Volvé a iniciar sesión.'); }
  const b = req.body || {}, tid = String(b.tenantId || '');
  if (!/^[a-z0-9-]{1,100}$/.test(tid)) throw new HttpError(400, 'BAD_TENANT', 'Falta la empresa.');
  const T = deps.db.collection('tenants').doc(tid);
  const [me, tenant] = await Promise.all([T.collection('members').doc(user.uid).get(), T.get()]);
  if (!me.exists || !R.can(me.data().role, 'equipo')) throw new HttpError(403, 'FORBIDDEN', 'Solo el Dueño o un Admin pueden invitar.');
  const list = (Array.isArray(b.invites) ? b.invites : []).slice(0, 10).map(x => ({ email: String((x && x.email) || '').trim().toLowerCase(), role: String((x && x.role) || '') }));
  if (!list.length) throw new HttpError(422, 'VALIDATION', 'Escribí al menos un email.');
  const bad = list.filter(x => !emailOk(x.email) || !R.ROLES.includes(x.role) || x.role === 'Dueño');
  if (bad.length) throw new HttpError(422, 'VALIDATION', 'Revisá los emails y los roles.');
  if (new Set(list.map(x => x.email)).size !== list.length) throw new HttpError(422, 'VALIDATION', 'Hay emails repetidos.');
  const [ms, inv] = await Promise.all([T.collection('members').get(), deps.db.collection('invites').where('tenantId', '==', tid).get()]);
  const inTeam = new Set(ms.docs.map(d => String(d.data().email || '').toLowerCase()));
  const pending = new Set(inv.docs.map(d => String(d.data().email || '').toLowerCase()).filter(e => !inTeam.has(e)));
  if (list.some(x => inTeam.has(x.email))) throw new HttpError(409, 'ALREADY_MEMBER', 'Alguno de esos emails ya está en el equipo.');
  const fresh = list.filter(x => !pending.has(x.email));
  const p = P.effectivePlan(tenant.exists ? tenant.data() : {}, deps.now()), max = p.limits.users;
  if (inTeam.size + pending.size + fresh.length > max) throw new HttpError(403, 'PLAN_LIMIT', `Tu plan ${P.NAMES[p.key]} permite ${max} usuario${max > 1 ? 's' : ''} (contando invitaciones pendientes). Hoy hay ${inTeam.size + pending.size}.`);
  const at = deps.Timestamp.fromMillis(deps.now()), batch = deps.db.batch(), tname = (tenant.exists && tenant.data().name) || tid;
  list.forEach(x => batch.set(deps.db.collection('invites').doc(`${x.email}__${tid}`), { email: x.email, tenantId: tid, tenantName: tname, role: x.role, invitedBy: user.uid, invitedByName: me.data().name || user.email || '', createdAt: at }));
  batch.set(T.collection('audit').doc(), { at, by: user.uid, byName: me.data().name || user.email || '', action: 'invitaciones', emails: list.map(x => x.email) });
  await batch.commit();
  return { ok: true, created: list.length };
}

/* POST /api/v1/cuenta/unirse  (la persona invitada, con email confirmado)
   Acepta sus invitaciones en el servidor: crea el miembro y borra la invitación en la misma transacción.
   Así una invitación sirve una sola vez: quien fue quitado del equipo o cambiado de rol no puede volver a usarla
   (antes el navegador creaba el miembro y la borraba después; ahora las reglas no dejan crear miembros desde el navegador). */
async function join(req, deps) {
  const h = req.get('authorization') || ''; const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw new HttpError(401, 'NO_SESSION', 'Iniciá sesión.');
  let user; try { user = await deps.auth.verifyIdToken(tok); } catch { throw new HttpError(401, 'NO_SESSION', 'La sesión venció. Volvé a iniciar sesión.'); }
  if (!user.email || !user.email_verified) throw new HttpError(403, 'NOT_VERIFIED', 'Primero confirmá tu email.');
  const email = user.email.toLowerCase(), R = require('./roles');
  const inv = await deps.db.collection('invites').where('email', '==', email).limit(20).get();
  const joined = [];
  for (const d of inv.docs) {
    const i = d.data(), tid = String(i.tenantId || '');
    if (!/^[a-z0-9-]{1,100}$/.test(tid) || d.id !== `${email}__${tid}`) continue;
    const T = deps.db.collection('tenants').doc(tid), M = T.collection('members').doc(user.uid);
    const ok = await deps.db.runTransaction(async tx => {
      const [cur, iv, t] = await Promise.all([tx.get(M), tx.get(d.ref), tx.get(T)]);
      if (!iv.exists) return false;
      const role = iv.data().role;
      tx.delete(d.ref);
      if (cur.exists || !t.exists || !R.ROLES.includes(role)) return false; // «Dueño» solo llega en invitaciones que crea la plataforma al dar de alta una empresa
      const at = deps.Timestamp.fromMillis(deps.now());
      tx.set(M, { uid: user.uid, email, name: user.name || '', role, status: 'Activo', joinedAt: at, invitedBy: iv.data().invitedByName || '' });
      tx.set(T.collection('audit').doc(), { at, by: user.uid, byName: user.name || email, action: 'invitacion-aceptada', role });
      return true;
    });
    if (ok) joined.push(tid);
  }
  return { ok: true, joined: joined.length, tenants: joined };
}

module.exports = { handleAccount, createCompany, invite, join, ownLink, mailHtml };
