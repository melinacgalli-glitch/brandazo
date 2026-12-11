'use strict';
/* Roles y permisos de Brandazo (etapa de roles, 11/12/2026). Una sola tabla para el servidor y la app.
   La misma tabla está en public/js/35-roles.js (BZ_CAN): si cambia una, cambiar la otra (lo controla functions/test/roles.test.js).
   Valores guardados: 'Dueño', 'Admin', 'Marketing' (se muestra «Responsable de Marketing"), 'Contenido' («Creador/a de contenido»),
   'Ventas', 'Atención'. «Marketing» no se renombra en los datos: así nadie pierde permisos y las invitaciones pendientes siguen valiendo.
   Las mismas listas están escritas en firestore.rules (stateWriters, canCRM) y storage.rules. */
const D = 'Dueño', A = 'Admin', MK = 'Marketing', CT = 'Contenido', VE = 'Ventas', AT = 'Atención';
const ROLES = [D, A, MK, CT, VE, AT];
const LABEL = { [D]: 'Dueño', [A]: 'Admin', [MK]: 'Responsable de Marketing', [CT]: 'Creador/a de contenido', [VE]: 'Ventas', [AT]: 'Atención' };
const CAN = {
  estrategia:   [D, A, MK],          // objetivos, KPI, personas, posicionamiento, plan, presupuesto, funnels, campañas, cuentas de redes
  contenidos:   [D, A, MK, CT],      // ideas, planificaciones, piezas y kit de marca
  aprobar:      [D, A, MK],          // aprobar ideas y piezas (nunca lo propio, salvo Dueño/Admin)
  crm:          [D, A, MK, VE, AT],  // ver el CRM, cargar contactos, mover oportunidades, segmentos
  vender:       [D, A, VE, AT],      // cargar ventas, canjear cupones
  ventaEstado:  [D, A, VE],          // cambiar el estado de una venta, ganar una cotización
  catalogo:     [D, A, VE],          // precios: planes de suscripción, cursos, servicios
  salas:        [D, A, VE, AT],      // reservar, mover y cancelar salas
  salasBloqueo: [D, A],              // bloquear horarios y fechas
  mailArmar:    [D, A, MK, VE],      // armar un envío, ver la audiencia, mandarse la prueba
  mailEnviar:   [D, A, MK],          // enviar o cancelar un envío
  autoCfg:      [D, A],              // configurar automatizaciones
  autoPrueba:   [D, A, MK],          // mandarse la prueba de una automatización
  redes:        [D, A, MK],          // conectar redes y anuncios
  equipo:       [D, A],              // invitar, cambiar roles, quitar
  empresa:      [D, A],              // datos de la empresa, unidades de negocio, integraciones
};
const can = (role, cap) => !!(CAN[cap] && CAN[cap].includes(role));

/* Cada parte guardada de la empresa (tenants/{t}/state/{parte}) y quién la puede escribir. Leerlas: todo el equipo. */
const PARTS = {
  base: 'empresa', log: '*', x: 'crm', m_segments: 'crm',
  m_objectives: 'estrategia', m_kpis: 'estrategia', m_personas: 'estrategia', m_positioning: 'estrategia', m_mainBrand: 'estrategia',
  m_plan: 'estrategia', m_budget: 'estrategia', m_funnels: 'estrategia', m_campaigns: 'estrategia', m_accounts: 'estrategia',
  m_contents: 'contenidos', m_editorialPlans: 'contenidos', m_edV: 'contenidos', m_kits: 'contenidos',
  m_approvals: 'aprobar',
  m_plans: 'catalogo', m_courses: 'catalogo', m_services: 'catalogo', m_waNumber: 'catalogo',
};
const partCap = id => PARTS[id] || 'empresa';
const canWritePart = (role, id) => partCap(id) === '*' ? ROLES.includes(role) : can(role, partCap(id));

/* Pedidos al servidor (POST /api/v1/crm/manual) según su «kind». */
const KIND_CAP = {
  contact: 'crm', 'mail-audience': 'mailArmar', 'mail-test': 'mailArmar', 'mail-send': 'mailEnviar', 'mail-cancel': 'mailEnviar',
  order: 'vender', subscription: 'vender', enrollment: 'vender', 'coupon-redeem': 'vender', 'coupon-check': 'vender',
  'order-status': 'ventaEstado', 'sub-status': 'ventaEstado', 'enr-status': 'ventaEstado',
  'cw-reserve': 'salas', 'cw-cancel': 'salas', 'cw-move': 'salas',
  'auto-save': 'autoCfg', 'auto-test': 'autoPrueba',
};
const MSG = {
  crm: 'Tu rol no tiene acceso al CRM.', vender: 'Tu rol no puede cargar ventas. Pedíselo a alguien de Ventas o a un Admin.',
  ventaEstado: 'Solo Dueño, Admin o Ventas pueden cambiar el estado de una venta.', salas: 'Tu rol no puede tomar ni cambiar reservas de salas.',
  salasBloqueo: 'Solo Dueño o Admin pueden bloquear horarios de las salas.', mailArmar: 'Tu rol no puede armar envíos de mails.',
  mailEnviar: 'Solo Dueño, Admin o Responsable de Marketing pueden enviar o cancelar. Podés dejarlo armado y avisarles.',
  autoCfg: 'Solo Dueño o Admin pueden cambiar las automatizaciones.', autoPrueba: 'Solo Dueño, Admin o Responsable de Marketing pueden mandarse la prueba.',
};
function kindDenied(b, role) {
  const k = b.kind || 'contact';
  if (k === 'cw-reserve' && b.mode === 'bloqueo' && !can(role, 'salasBloqueo')) return MSG.salasBloqueo;
  const cap = KIND_CAP[k];
  if (!cap) return can(role, 'crm') ? '' : MSG.crm;
  return can(role, cap) ? '' : MSG[cap];
}

module.exports = { ROLES, LABEL, CAN, can, PARTS, partCap, canWritePart, KIND_CAP, kindDenied };
