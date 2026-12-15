/* =====================================================================
   PLANES · ETAPA 2: límites por plan y prueba de 14 días (11/12/2026)
   - El plan de cada empresa está en tenants/{t} (plan, planStatus, trialEndsAt). Solo lo escribe el servidor.
   - En el navegador se controlan: usuarios, unidades y contenidos por mes. El servidor controla contactos,
     ventas, mails, automatizaciones y salas (functions/src/plans.js tiene la misma tabla: si cambia una, cambiar la otra).
   - Empresas que no están en la nube (demo, solo en este navegador): sin límites.
   - Nunca se borra nada al bajar de plan: solo no se puede sumar más de lo que el plan permite.
   ===================================================================== */
const BZ_INF=1e9;
const BZ_LIM={
  gratis:  {users:1, units:1,     companies:1,contacts:100,  contentsMonth:20,    mailsMonth:0,    automations:0,     ventas:false,salas:false},
  emprende:{users:2, units:2,     companies:1,contacts:1000, contentsMonth:BZ_INF,mailsMonth:500,  automations:1,     ventas:true, salas:false},
  equipo:  {users:5, units:5,     companies:1,contacts:5000, contentsMonth:BZ_INF,mailsMonth:2000, automations:BZ_INF,ventas:true, salas:true},
  pro:     {users:15,units:BZ_INF,companies:3,contacts:20000,contentsMonth:BZ_INF,mailsMonth:10000,automations:BZ_INF,ventas:true, salas:true}};
const BZ_PNAME={gratis:'Gratis',emprende:'Emprendé',equipo:'Equipo',pro:'Pro'};
const BZ_CONTACTO='melinacgalli@gmail.com'; // el mismo contacto publicado en /terminos y /privacidad

/* Plan vigente de la empresa abierta (null = sin límites) */
function bzPlan(){
  const c=S.company; if(!c||!c.cloud||typeof C==='undefined') return null;
  const t=(C.tenants||[]).find(x=>x.tid===c.tid); const d=(t&&t.data)||{};
  const ms=v=>v==null?null:typeof v.toMillis==='function'?v.toMillis():typeof v==='number'?v:(Date.parse(v)||null);
  const key=BZ_LIM[d.plan]?d.plan:'gratis', st=d.planStatus||(d.plan?'activo':'sin-plan'), now=Date.now();
  if(st==='prueba'){ const end=ms(d.trialEndsAt);
    if(end&&now<end) return {key,status:st,end,days:Math.max(1,Math.ceil((end-now)/864e5)),lim:BZ_LIM[key]};
    return {key:'gratis',status:'prueba-vencida',end,lim:BZ_LIM.gratis}; }
  if(st==='regalo'){ const end=ms(d.planEndsAt);
    if(end&&now<end) return {key,status:st,end,days:Math.max(1,Math.ceil((end-now)/864e5)),lim:BZ_LIM[key],promo:d.promo||null};
    return {key:'gratis',status:'regalo-vencido',end,lim:BZ_LIM.gratis,promo:d.promo||null}; }
  if(st==='sin-plan') return {key:'gratis',status:st,lim:BZ_LIM.gratis};
  return {key,status:st,lim:BZ_LIM[key]};
}
const bzMonth=d=>String(d||'').slice(0,7);
function bzUsage(){
  const ym=iso(new Date()).slice(0,7);
  return {users:(S.members||[]).length, units:(S.brands||[]).length,
    contents:(M().contents||[]).filter(c=>bzMonth(c.date)===ym).length};
}
const bzN=n=>n>=BZ_INF?'sin límite':n.toLocaleString('es-AR');

/* Aviso de límite: explica qué pasó y qué hacer (el pago es por link de Mercado Pago, en Configuración → Plan) */
function bzUpgrade(msg){
  const p=bzPlan();
  modal('Llegaste al límite de tu plan',`<p>${esc(msg)}</p><p class="small muted" style="margin-top:12px">Tu plan es <b>${p?BZ_PNAME[p.key]:'Gratis'}</b>. Podés pasar a un plan más grande y pagarlo con Mercado Pago.</p>`,
    `<button class="btn" data-close>Cerrar</button><a class="btn btn-primary" href="#/app/config/plan" data-close>Ver planes y pagar</a>`);
}
/* ¿Se puede sumar uno más? Si no, muestra el aviso y devuelve false */
function bzCanAdd(k,opts={}){
  const p=bzPlan(); if(!p) return true;
  const u=bzUsage(), L=p.lim;
  if(k==='users'){ const n=u.users+(opts.n||1); if(n>L.users){ bzUpgrade(`Tu plan permite ${bzN(L.users)} usuario${L.users>1?'s':''} (contando invitaciones pendientes). Ya hay ${u.users}.`); return false; } }
  if(k==='units'&&u.units+1>L.units){ bzUpgrade(`Tu plan permite ${bzN(L.units)} unidad${L.units>1?'es':''} de negocio. Ya tenés ${u.units}.`); return false; }
  if(k==='contents'){ const ym=bzMonth(opts.date||iso(new Date())); const n=(M().contents||[]).filter(c=>bzMonth(c.date)===ym).length;
    if(n+(opts.n||1)>L.contentsMonth){ bzUpgrade(`Tu plan permite ${bzN(L.contentsMonth)} contenidos por mes y ese mes ya tiene ${n}.`); return false; } }
  return true;
}

(function(){
  /* Contenidos por mes */
  if(typeof edNewIdea==='function'){ const _en=edNewIdea; edNewIdea=function(p,afterDate){ return bzCanAdd('contents',{date:afterDate||p.start})?_en(p,afterDate):null; }; }
  if(typeof contentEditor==='function'){ const _ce=contentEditor; contentEditor=function(c,date){ if(!c&&!bzCanAdd('contents',{date})) return; return _ce(c,date); }; }
  /* Unidades de negocio */
  if(typeof brandModal==='function'){ const _bm=brandModal; brandModal=function(i){ if(i==null&&!bzCanAdd('units')) return; return _bm(i); }; }
  /* Usuarios: se controla al confirmar (puede invitar a varias personas juntas) */
  if(typeof inviteModal==='function'){ const _im=inviteModal; inviteModal=function(){ if(!bzCanAdd('users')) return; _im();
    const ok=$('#ok'); if(!ok) return; const h=ok.onclick;
    ok.onclick=e=>{ const n=$$('#layer .invite-row input').filter(i=>i.value.trim()).length; if(n&&!bzCanAdd('users',{n})) return; return h&&h.call(ok,e); }; }; }

  /* Personas sin empresa de la nube y que no administran la plataforma: la empresa nueva se crea en el servidor */
  if(typeof companyModal==='function'&&typeof CLOUD!=='undefined'&&CLOUD.on){ const _cm=companyModal; companyModal=function(){
    if(!C.user||C.admin) return _cm();
    _cm(); const b=$('#layer .modal-body p'); if(b) b.textContent='La empresa se crea en la nube y quedás como Dueño. Tu plan define cuántas empresas podés tener (Pro: hasta 3).';
    $('#ok').onclick=async e=>{ const i=$('#nc'); if(!fieldErr(i,!i.value.trim()?'Ingresá un nombre':'')) return; const btn=e.currentTarget; btn.classList.add('is-loading');
      try{ const j=await cuentaPost('empresa',{name:i.value.trim()},await C.user.getIdToken()); closeLayer(); try{ localStorage.setItem('bz-cur',j.tenantId); }catch(x){} await loadCloud(); toast(`Empresa ${j.name} creada`); }
      catch(err){ btn.classList.remove('is-loading'); fieldErr(i,err.message||'No se pudo crear la empresa.'); } }; }; }

  /* Aviso de la prueba en la barra superior */
  if(typeof shell==='function'){ const _sh=shell; shell=function(active,title,inner){ const h=_sh(active,title,inner); const p=bzPlan(); if(!p) return h;
    let tag='';
    if(p.status==='prueba') tag=`<a class="desk badge ${p.days<=3?'badge-warn':'badge-brand'}" href="#/app/config/plan" title="Ver planes">Prueba ${BZ_PNAME[p.key]}: ${p.days} día${p.days>1?'s':''}</a>`;
    else if(p.status==='regalo'&&p.days<=15) tag=`<a class="desk badge ${p.days<=3?'badge-warn':'badge-brand'}" href="#/app/config/plan" title="Ver planes">Tu regalo ${BZ_PNAME[p.key]} vence en ${p.days} día${p.days>1?'s':''}</a>`;
    else if(p.status==='regalo-vencido') tag=`<a class="desk badge badge-warn" href="#/app/config/plan" title="Ver planes">Terminó tu regalo: plan Gratis</a>`;
    else if(p.status==='prueba-vencida') tag=`<a class="desk badge badge-warn" href="#/app/config/plan" title="Ver planes">Terminó la prueba: plan Gratis</a>`;
    return tag?h.replace('<button class="search" id="cmdk">',tag+'<button class="search" id="cmdk">'):h; }; }

  /* Plan y facturación: plan real, uso y límites */
  if(typeof cfgPlan==='function'){ const _cp=cfgPlan; cfgPlan=function(){ const p=bzPlan(); if(!p) return _cp();
    const u=bzUsage(), L=p.lim, cur=BZ_PLANES.find(x=>x.k===p.key);
    const st=p.status==='prueba'?`Prueba gratis: te quedan <b>${p.days} día${p.days>1?'s':''}</b> (hasta el ${new Date(p.end).toLocaleDateString('es-AR')}). Después pasás al plan Gratis: no se borra nada, solo no vas a poder sumar más de lo que permite.`
      :p.status==='prueba-vencida'?'Terminó tu prueba del plan Equipo y ahora estás en Gratis. Tus datos siguen todos; para sumar más, pedí otro plan.'
      :p.status==='regalo'?`${esc((p.promo&&p.promo.origin)||'Regalo')}: tenés el plan <b>${BZ_PNAME[p.key]}</b> sin costo hasta el <b>${new Date(p.end).toLocaleDateString('es-AR',{timeZone:'America/Argentina/Cordoba'})}</b> (te quedan ${p.days} día${p.days>1?'s':''}). Antes de esa fecha te avisamos para que elijas: pagar el plan o pasar al Gratis. No se borra nada.`
      :p.status==='regalo-vencido'?`Terminó tu regalo del plan ${BZ_PNAME[(p.promo&&p.promo.plan)||'emprende']} y ahora estás en Gratis. Tus datos siguen todos: lo que supera el plan Gratis se puede ver pero no sumar más. Para seguir con todo, elegí un plan abajo.`
      :p.status==='cortesia'?'Plan sin costo (cortesía).':p.status==='sin-plan'?'Esta empresa todavía no tiene un plan asignado: funciona como Gratis.':'Plan activo.';
    const row=(t,used,max)=>{ const over=max<BZ_INF&&used>max; return `<div class="bz-use"><span>${t}</span><b style="${over?'color:var(--danger)':''}">${used==null?'':used.toLocaleString('es-AR')+' de '}${bzN(max)}</b></div>`; };
    const usage=`<section class="card" style="margin-bottom:24px"><div class="card-head"><div><h3>Plan actual</h3><p class="small muted">${esc(S.company.name)}</p></div><span class="badge badge-brand">${esc(cur.n)}</span></div>
      <p class="small" style="margin-bottom:12px">${st}</p>
      <div class="bz-uses">${row('Usuarios (con invitaciones)',u.users,L.users)}${row('Unidades de negocio',u.units,L.units)}${row('Contenidos este mes',u.contents,L.contentsMonth)}${row('Contactos en el CRM',null,L.contacts)}${row('Mails por mes',null,L.mailsMonth)}</div>
      <p class="small muted" style="margin-top:12px">¿Necesitás más? Elegí un plan abajo y pagalo con Mercado Pago. Si tenés dudas, <a href="mailto:${BZ_CONTACTO}?subject=${encodeURIComponent('Consulta sobre planes de Brandazo · '+S.company.name)}">escribinos</a>.</p></section>`;
    const h=_cp();
    // Reemplaza el aviso «sin costo» y la tarjeta «Plan actual» de la etapa 1 por el plan real
    return h.replace(/^\s*<div class="alert alert-info"[\s\S]*?<\/div><\/div>/,'').replace(/<section class="card" style="margin-bottom:24px">[\s\S]*?<\/section>/,usage); }; }
})();
