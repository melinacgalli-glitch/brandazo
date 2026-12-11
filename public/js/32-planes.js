/* =====================================================================
   PLANES Y PRECIOS (definidos por la dueña el 11/12/2026)
   Gratis · Emprendé (USD 20) · Equipo (USD 40) · Pro (USD 70). Anual: 2 meses gratis.
   Prueba: 14 días de Equipo al registrarse. Cobro: Mercado Pago en pesos (al tipo de cambio del día).
   Etapa 1 (esto): se muestran los planes. Todavía NO se aplican los límites ni se cobra: la pantalla lo dice.
   ===================================================================== */
const BZ_PLANES=[
  {k:'gratis',n:'Gratis',usd:0,para:'Para probar y ordenar una marca.',f:['1 usuario','1 empresa y 1 unidad de negocio','Estrategia completa','20 contenidos por mes','CRM hasta 100 contactos']},
  {k:'emprende',n:'Emprendé',usd:20,para:'Para emprendedoras y marcas personales.',f:['2 usuarios','1 empresa y 2 unidades','Contenidos ilimitados con aprobaciones','CRM hasta 1.000 contactos','Ventas: tienda, servicios, suscripciones y cursos','500 mails por mes','1 automatización','1 red conectada (próximamente)','Soporte por mail']},
  {k:'equipo',n:'Equipo',usd:40,para:'Para pymes con equipo y varias líneas de negocio.',top:true,f:['5 usuarios','1 empresa y 5 unidades','Todo lo de Emprendé','CRM hasta 5.000 contactos','2.000 mails por mes','Todas las automatizaciones','Formularios y tienda de tu web conectados (los conectamos nosotros)','Reservas de salas','3 redes conectadas (próximamente)']},
  {k:'pro',n:'Pro',usd:70,para:'Para varios negocios o agencias chicas.',f:['15 usuarios','3 empresas y unidades sin límite','Todo lo de Equipo','CRM hasta 20.000 contactos','10.000 mails por mes','10 redes conectadas (próximamente)','Soporte prioritario por WhatsApp']}];
const bzAnual=p=>p.usd*10;
(function(){
  if(typeof cfgPlan!=='function') return;
  cfgPlan=function(){ const d=D(), cur=String(d.plan||'');
    const bp=typeof bzPlan==='function'?bzPlan():null, curK=bp?bp.key:/^pro/i.test(cur)?'pro':/^equipo/i.test(cur)?'equipo':/^emprend/i.test(cur)?'emprende':/^gratis/i.test(cur)?'gratis':null;
    return `<div class="alert alert-info" style="margin-bottom:16px">${ic('info')}<div><b>El pago online todavía no está habilitado.</b> Mientras tanto usás Brandazo sin costo y con todas las funciones. Te vamos a avisar antes de que empiece cualquier cobro.</div></div>
    <section class="card" style="margin-bottom:24px"><div class="card-head"><div><h3>Plan actual</h3><p class="small muted">${esc(S.company.name)}</p></div><span class="badge badge-brand">${esc(curK?BZ_PLANES.find(p=>p.k===curK).n:(cur||'Gratis'))}</span></div>
      <p class="small muted">Cuando se habilite el cobro, cada empresa nueva va a tener <b>14 días de prueba del plan Equipo</b>. Los precios son en dólares y se van a cobrar en pesos por Mercado Pago, al tipo de cambio del día. Pagando el año, 2 meses son gratis.</p></section>
    <h2 style="margin-bottom:12px">Planes</h2>
    <div class="plans bz-plans">${BZ_PLANES.map(p=>`<article class="card plan ${p.k===curK?'current':''} ${p.top?'bz-top':''}">
      ${p.top?'<span class="badge badge-brand bz-rec">Recomendado</span>':''}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>${p.n}</h3>${p.k===curK?'<span class="badge">Tu plan</span>':''}</div>
      <p class="small muted">${p.para}</p>
      <div class="price">${p.usd?`USD ${p.usd}<span class="small muted" style="font-weight:400"> /mes</span>`:'Gratis'}</div>
      ${p.usd?`<p class="small muted" style="margin:-4px 0 8px">o USD ${bzAnual(p)} por año (2 meses gratis)</p>`:'<p class="small muted" style="margin:-4px 0 8px">Para siempre</p>'}
      <ul>${p.f.map(x=>`<li>${ic('check')}${esc(x)}</li>`).join('')}</ul>${typeof bzPayBtn==='function'?bzPayBtn(p,curK,bp):''}</article>`).join('')}</div>`; };
})();
