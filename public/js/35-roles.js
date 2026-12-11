/* =====================================================================
   ROLES Y PERMISOS EN LA PANTALLA (11/12/2026)
   La tabla de permisos está en 1-base.js (BZ_CAN, BZ_PARTS). Todo lo que se oculta o se frena acá
   también lo frena el servidor: firestore.rules, storage.rules y functions/src/roles.js.
   - Creador/a de contenido ('Contenido'): no ve el CRM; crea, planifica y presenta contenidos; no aprueba.
   - Estrategia y campañas: solo las editan Dueño, Admin y Responsable de Marketing; el resto las ve.
   - Aprobación de piezas: vale solo si la registró un aprobador para ESA versión (huella del texto y los archivos).
     Si alguien cambia una pieza aprobada, vuelve sola a «En revisión».
   ===================================================================== */
const bzCloud=()=>!!(S.company&&S.company.cloud);
const bzMe=()=>String(S.user.name||'').trim().toLowerCase();
const bzBoss=()=>['Dueño','Admin'].includes(bzRole());

/* ---------- 1) Aprobaciones con huella ---------- */
const AP_DONE=['Aprobado','Programado','Publicado'];
/* Huella de una pieza: lo que se aprueba (no la fecha, la hora ni el responsable, que se pueden mover sin volver a aprobar).
   La misma función está en scripts/roles-migracion.js. */
function apHash(c){
  const files=(c.files||[]).map(x=>[x.path||x.url||x.n||'',x.t||''].join(':')).join('|');
  const s=[c.title,c.channel,c.brand,c.format,c.copy,c.hashtags,c.cta,files].map(v=>String(v==null?'':v).trim()).join('␞');
  let h=0x811c9dc5; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; }
  return h.toString(36)+'.'+s.length.toString(36);
}
const AP_DEC=['aprobada','ajustes','cambios'];
function apLast(log,id,kind){ for(const e of (log||[])) if(e&&e.targetId===id&&(e.kind||'idea')===kind&&AP_DEC.includes(e.decision)) return e; return null; }
const apPieceOK=(c,log)=>{ const e=apLast(log,c.id,'pieza'); return !!e&&e.decision==='aprobada'&&e.hash===apHash(c); };
const apIdeaOK=(c,log)=>{ if(c.ideaLegacy) return true; const e=apLast(log,c.id,'idea'); return !!e&&e.decision==='aprobada'; };
const AP={pend:new Map()}; // aprobaciones que acaba de dar esta persona y todavía no se anotaron
function apEntry(kind,decision,c,extra){ return {id:uid(),at:new Date().toISOString(),by:S.user.name||'Vos',byUid:C.user?C.user.uid:null,kind,decision,targetId:c.id,...(kind==='pieza'?{hash:apHash(c)}:{}),...(extra||{})}; }
/* Muestra cada contenido con el estado que de verdad tiene. No cambia nada guardado por sí sola:
   el estado original queda aparte (no se guarda) y se vuelve a mirar cada vez. */
function apSanitize(m,mine){
  if(!m||!Array.isArray(m.contents)) return;
  if(!Array.isArray(m.approvals)) m.approvals=[];
  const log=m.approvals;
  m.contents.forEach(c=>{
    if(c._apRaw){ if(c._apRaw.status!==undefined) c.status=c._apRaw.status; if(c._apRaw.ideaSt!==undefined) c.ideaSt=c._apRaw.ideaSt; delete c._apRaw; }
    const raw={};
    const p=mine&&AP.pend.get(c.id);
    if(c.planId&&c.ideaSt==='aprobada'&&!apIdeaOK(c,log)){
      if(p&&p.idea&&bzCan('aprobar')) log.unshift(apEntry('idea','aprobada',c,{direct:!!p.direct}));
      else { raw.ideaSt=c.ideaSt; c.ideaSt='presentada'; } }
    if(AP_DONE.includes(c.status)&&!apPieceOK(c,log)){
      if(p&&p.piece&&bzCan('aprobar')) log.unshift(apEntry('pieza','aprobada',c,{direct:!!p.direct}));
      else { raw.status=c.status; c.status='Revisión'; } }
    if(p) AP.pend.delete(c.id);
    if(Object.keys(raw).length) Object.defineProperty(c,'_apRaw',{value:raw,enumerable:false,writable:true,configurable:true});
  });
}
/* Para comparar con lo guardado en el servidor, se mira con el mismo criterio (si no, parecería un cambio sin guardar) */
{ const _pv=partView; partView=function(id,json,c){ const v=_pv(id,json); if(id!=='m_contents'||v===undefined||!c) return v;
    try{ const st=STORE.get(c), list=JSON.parse(v); apSanitize({contents:list,approvals:st&&st.m?st.m.approvals:[]},false); return J(list); }catch(e){ return v; } }; }
/* Antes de dibujar: estado real de los contenidos de la empresa abierta (solo en la nube; la demo no tiene registro) */
{ const _r=render; render=function(){ try{ if(bzCloud()&&STORE.has(S.company)) apSanitize(D().m,true); }catch(e){ console.warn('[roles] aprobaciones',e); } return _r.apply(this,arguments); }; }
/* Quién puede aprobar un contenido: aprobadores, nunca lo propio (Dueño y Admin sí, si no hay otra persona) */
const apOwn=c=>!!c&&(String(c.owner||'').trim().toLowerCase()===bzMe()||(!!c.createdBy&&C.user&&c.createdBy===C.user.uid));
const apCanApprove=c=>bzCan('aprobar')&&(bzBoss()||!apOwn(c));
/* Las decisiones (aprobar, pedir ajustes) van al registro de aprobaciones; presentar y comentar, a la planificación */
if(typeof edRecord==='function'){ const _er=edRecord; edRecord=function(entry){
  if(bzCan('aprobar')) return _er({...entry,byUid:C.user?C.user.uid:null});
  const p=entry.planId&&edPlans().find(x=>x.id===entry.planId); if(!p) return;
  p.history=p.history||[]; p.history.unshift({id:uid(),at:new Date().toISOString(),by:S.user.name||'Vos',...entry}); p.history=p.history.slice(0,200); }; }
if(typeof edCanApprove==='function'){ const _ca=edCanApprove; edCanApprove=function(p){ if(!bzCloud()) return _ca(p); return !!p&&bzCan('aprobar')&&(bzBoss()||String(p.owner||'').trim().toLowerCase()!==bzMe()); }; }
/* Botones del editor de un contenido según el rol */
if(typeof flowActions==='function'){ const _fa=flowActions; flowActions=function(c){ const h=_fa(c); if(!bzCloud()) return h;
  if(c.status==='Revisión'&&!apCanApprove(c)){
    const why=bzCan('aprobar')?'Es tuyo: lo tiene que aprobar otra persona (Dueño, Admin u otra persona Responsable de Marketing).':'Esperando la aprobación de Dueño, Admin o Responsable de Marketing.';
    return `<span class="small muted ed-flow-note">${why}</span><button class="btn" data-act="draft">Volver a borrador</button>`; }
  if(AP_DONE.includes(c.status)&&c.status!=='Publicado'&&!bzCan('aprobar')) return `<span class="small muted ed-flow-note">Si cambiás el texto, los archivos o el canal, vuelve a revisión.</span>`+h;
  return h; }; }
document.addEventListener('click',e=>{ if(!bzCloud()||!e.target.closest) return;
  const cur=typeof pdCur!=='undefined'?pdCur:null;
  const ap=e.target.closest('#layer [data-act="approve"]');
  if(ap&&cur){ if(!apCanApprove(cur)){ e.preventDefault(); e.stopImmediatePropagation(); toast('No podés aprobar este contenido'); return; } AP.pend.set(cur.id,{piece:true}); return; }
  const pd=e.target.closest('#layer [data-pdok]');
  if(pd&&cur&&bzBoss()){ AP.pend.set(cur.id,{idea:true,piece:pd.dataset.act==='publish',direct:true}); return; }
  const ch=e.target.closest('#layer #whyok');
  if(ch&&cur&&bzCan('aprobar')){ const v=($('#why')||{}).value; if(v&&v.trim()){ const m=M(); if(!Array.isArray(m.approvals)) m.approvals=[]; m.approvals.unshift(apEntry('pieza','cambios',cur,{comment:v.trim()})); } return; }
  const del=e.target.closest('#layer #delc');
  if(del&&cur&&!bzCan('aprobar')&&(!apOwn(cur)||AP_DONE.includes(cur.status))){ e.preventDefault(); e.stopImmediatePropagation(); toast('Solo podés borrar contenidos tuyos que todavía no estén aprobados'); return; }
  const pdel=e.target.closest('#pdel');
  if(pdel&&!bzCan('aprobar')){ const m=location.hash.match(/planificaciones\/([^/?]+)/), p=m&&edPlans().find(x=>x.id===m[1]);
    if(!p||String(p.owner||'').trim().toLowerCase()!==bzMe()||edIdeas(p).some(c=>c.ideaSt==='aprobada'&&!c.ideaLegacy)){ e.preventDefault(); e.stopImmediatePropagation(); toast('Solo podés borrar planificaciones tuyas sin ideas aprobadas'); } }
},true);
/* Planificación: el aprobador tiene que poder aprobar (Dueño, Admin o Responsable de Marketing) */
if(typeof edPlanForm==='function'){ const _pf=edPlanForm; edPlanForm=function(p){ _pf(p); if(!bzCloud()) return; const ap=$('#pap'); if(!ap) return;
  const roleOf=n=>{ const m=S.members.find(x=>String(x.name||x.email||'').toLowerCase()===String(n||'').toLowerCase()); return m?m.role:''; };
  [...ap.options].forEach(o=>{ if(!bzCan('aprobar',roleOf(o.value))) o.remove(); });
  if(!ap.options.length) ap.insertAdjacentHTML('beforeend','<option value="">Nadie puede aprobar: falta Dueño, Admin o Responsable de Marketing</option>');
  if(p&&!bzCan('aprobar')){ ap.disabled=true; const f=ap.closest('.field'); if(f&&!f.querySelector('.hint')) f.insertAdjacentHTML('beforeend','<span class="hint">Lo cambian Dueño, Admin o Responsable de Marketing.</span>'); }
}; }

/* ---------- 2) Botones que el rol no puede usar: ocultos (y frenados si igual aparecen) ---------- */
const BZ_HIDE={
  vender:'[data-regsale],[data-mansale],[data-vnnew],[data-csvsale],[data-lcnewsub],[data-lcnewenr],[data-aucoupon],[data-mannew]:not([data-mannew="contacto"])',
  ventaEstado:'[data-shst],[data-svccancel],[data-lcs],[data-lce],[data-evmove="ganada"],[data-evpay]',
  catalogo:'[data-lcplan],[data-lccourse],[data-cnewpl],[data-cnewsv],[data-csv]',
  salas:'[data-cwnew],[data-cwmove],[data-cwcancel]',
  salasBloqueo:'[data-cwblock],[data-unblock],.blk-add',
  mailArmar:'[data-vnb="send"],[data-envseg]',
  crm:'[data-mannew="contacto"]',
  empresa:'[data-newunit],[data-newbrand],#newbrand,#nbr,#nbr2,[data-eb],[data-new="marca"]'
};
(function(){ const css=Object.entries(BZ_HIDE).map(([k,s])=>s.split(',').map(x=>`.bz-no-${k} ${x}`).join(',')+'{display:none!important}').join('\n');
  const st=document.createElement('style'); st.textContent=css+`
  .bz-ro #layer [data-act],.bz-ro #layer #delc,.bz-ro #layer .modal-foot .btn-primary,.bz-ro #layer .modal-foot .btn-danger{display:none!important}
  .bz-ro-note{margin:0 0 16px}`; document.head.appendChild(st); })();
function bzPaintCaps(){ const b=document.body; if(!b) return; Object.keys(BZ_CAN).forEach(k=>b.classList.toggle('bz-no-'+k,bzCloud()&&!bzCan(k))); b.classList.toggle('bz-ro',!!bzRoCap()); }
document.addEventListener('click',e=>{ if(!bzCloud()||!e.target.closest) return;
  for(const [k,s] of Object.entries(BZ_HIDE)){ if(bzCan(k)) continue; if(e.target.closest(s)){ e.preventDefault(); e.stopImmediatePropagation(); toast(`Tu rol (${roleLabel(bzRole())}) no puede hacer esto`); return; } } },true);
if(typeof brandModal==='function'){ const _bm=brandModal; brandModal=function(i){ if(bzCloud()&&!bzCan('empresa')) return toast('Las unidades de negocio las crean y cambian Dueño o Admin'); return _bm(i); }; }
if(typeof envForm==='function'){ const _ef=envForm; envForm=function(){ if(bzCloud()&&!bzCan('mailArmar')) return toast('Tu rol no puede armar envíos de mails'); return _ef.apply(this,arguments); }; }

/* ---------- 3) Creador/a de contenido: sin CRM ---------- */
const BZ_CRM_VIEWS=['crm','automatizaciones','comunicaciones'];
if(typeof shell==='function'){ const _sh=shell; shell=function(){ if(!bzCloud()||bzCan('crm')) return _sh.apply(this,arguments);
  const keep=NAV.slice(); NAV.splice(0,NAV.length,...keep.filter(n=>!BZ_CRM_VIEWS.includes(n[0])));
  try{ return _sh.apply(this,arguments); } finally { NAV.splice(0,NAV.length,...keep); } }; }
BZ_CRM_VIEWS.forEach(k=>{ const v=VIEWS[k]; if(!v) return; const _v=v.view, _b=v.bind;
  v.view=function(){ if(bzCloud()&&!bzCan('crm')) return `<div class="card empty"><div class="eico">${ic('lock')}</div><h3>Sin acceso</h3><p class="muted small">Tu rol (${esc(roleLabel(bzRole()))}) no tiene acceso a esta parte. Si lo necesitás, pedíselo al Dueño o a un Admin.</p><a class="btn" href="#/app/contenidos">Ir a Contenidos</a></div>`; return _v.apply(this,arguments); };
  v.bind=function(){ if(bzCloud()&&!bzCan('crm')) return; return _b.apply(this,arguments); }; });
['evListen','shListen','lcListen','auListen','envListen','cwListen'].forEach(n=>{ const f=window[n]; if(typeof f!=='function') return;
  window[n]=function(){ if(bzCloud()&&!bzCan('crm')) return; return f.apply(this,arguments); }; });
if(typeof ensureEV==='function'){ const _e=ensureEV; ensureEV=function(){ if(bzCloud()&&!bzCan('crm')) return false; return _e.apply(this,arguments); }; }
if(typeof ensureSH==='function'){ const _e=ensureSH; ensureSH=function(){ if(bzCloud()&&!bzCan('crm')) return false; return _e.apply(this,arguments); }; }

/* ---------- 4) Solo lectura: estrategia y campañas (y contenidos / marca para quien no los crea) ---------- */
const BZ_RO={estrategia:['estrategia','la estrategia'],campanas:['estrategia','las campañas'],contenidos:['contenidos','los contenidos'],marca:['contenidos','el kit de marca']};
const BZ_WHO={estrategia:'Dueño, Admin o Responsable de Marketing',contenidos:'Dueño, Admin, Responsable de Marketing o Creador/a de contenido'};
function bzRoCap(){ if(!bzCloud()) return null; const m=location.hash.match(/^#\/app\/([a-z]+)/), r=m&&BZ_RO[m[1]]; return r&&!bzCan(r[0])?r:null; }
Object.keys(BZ_RO).forEach(k=>{ const v=VIEWS[k]; if(!v) return; const _v=v.view, _b=v.bind;
  v.view=function(){ const h=_v.apply(this,arguments), r=bzRoCap(); if(!r) return h;
    return `<div class="alert alert-info bz-ro-note" role="status">${ic('lock')}<div><b>Solo lectura.</b> Tu rol (${esc(roleLabel(bzRole()))}) puede ver ${r[1]} pero no cambiarlos. Los editan ${BZ_WHO[r[0]]}.</div></div>`+h; };
  v.bind=function(){ const out=_b.apply(this,arguments); if(bzRoCap()) bzLockInputs($('#main')); return out; }; });
const BZ_RO_OK='.tabs,.page-head,[data-close],[data-ro-ok],.bz-ro-note,.toolbar [role="tablist"]';
const BZ_RO_BAD=/^(\+|nuev|crear|agreg|sum|guard|borr|elimin|quit|edit|aprob|present|program|public|duplic|mover|archiv|sub|cambi|asign|pedir|envi|marc|import|restaur|deshac|pasar|conect|desconect|activ|apag|vincul|desvincul|complet|reorden|cargar|generar|usar|aplicar)/i;
function bzLockInputs(root){ if(!root) return; root.querySelectorAll('input,textarea,select,[contenteditable="true"]').forEach(el=>{ if(el.closest(BZ_RO_OK)) return; if(el.matches('input[type="search"],[role="searchbox"]')) return; el.disabled=true; if(el.isContentEditable) el.contentEditable='false'; }); }
const BZ_RO_CLICK_OK='.tabs,[data-close],[data-ro-ok],.bz-ro-note,[role="tablist"]';
document.addEventListener('click',e=>{ if(!bzRoCap()||!e.target.closest) return; const b=e.target.closest('button,[role="button"],label.switch'); if(!b||!b.closest('#main,#layer')||b.closest(BZ_RO_CLICK_OK)) return;
  const t=(b.getAttribute('aria-label')||b.textContent||'').trim();
  if(b.matches('.btn-primary,.btn-danger,[data-act]')||BZ_RO_BAD.test(t)){ e.preventDefault(); e.stopImmediatePropagation(); toast(`Solo lectura: lo editan ${BZ_WHO[bzRoCap()[0]]}`); } },true);
document.addEventListener('dragstart',e=>{ if(bzRoCap()) e.preventDefault(); },true);
new MutationObserver(()=>{ if(bzRoCap()) bzLockInputs($('#layer')); }).observe(document.getElementById('layer')||document.body,{childList:true,subtree:true});

/* Clases de permisos en cada dibujo */
{ const _r=render; render=function(){ const out=_r.apply(this,arguments); try{ bzPaintCaps(); }catch(e){} return out; }; }
window.addEventListener('hashchange',()=>{ try{ bzPaintCaps(); }catch(e){} });
