/* Tope de mails de prueba («Mandarme una prueba» de envíos y automatizaciones).
   Las pruebas salen por la misma cuenta de mails que todo lo demás (recuperar contraseña, recordatorios, envíos):
   sin tope, una sola persona podía agotar el cupo de toda la plataforma (auditoría de seguridad, 12/12/2026).
   Hasta 10 por persona y 20 por empresa por día. Se guarda en tenants/{t}/limits/mailTests-AAAAMMDD
   (el navegador no puede leer ni escribir ahí; se borra solo con el TTL de expireAt). */
const PER_USER = 10, PER_TENANT = 20;
async function takeTestQuota(deps, tenantRef, uid) {
  const now = typeof deps.now === 'function' ? +deps.now() : Date.now(), day = new Date(now).toISOString().slice(0, 10).replace(/-/g, '');
  const ref = tenantRef.collection('limits').doc('mailTests-' + day);
  return deps.db.runTransaction(async tx => {
    const s = await tx.get(ref), d = s.exists ? s.data() : {}, by = { ...(d.byUser || {}) };
    const n = d.n || 0, mine = by[uid] || 0;
    if (mine >= PER_USER || n >= PER_TENANT) return false;
    by[uid] = mine + 1;
    tx.set(ref, { n: n + 1, byUser: by, expireAt: deps.Timestamp.fromMillis(now + 2 * 864e5) });
    return true;
  });
}
const TEST_LIMIT_MSG = `Llegaste al máximo de mails de prueba por hoy (${PER_USER} por persona, ${PER_TENANT} por empresa). Mañana podés mandar más.`;
module.exports = { takeTestQuota, TEST_LIMIT_MSG, PER_USER, PER_TENANT };
