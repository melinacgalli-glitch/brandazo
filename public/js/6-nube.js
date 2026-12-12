/* =====================================================================
   ETAPA 0 · INGRESO REAL Y DATOS EN LA NUBE (Firebase Auth + Firestore)
   - En www.brandazo.com.ar / brandazo.web.app la nube está siempre activa.
   - En localhost queda el prototipo local, salvo con ?emu=1 (usa los emuladores de Firebase).
   - Empresa = tenants/{tid}. Miembros = tenants/{tid}/members/{uid}. Invitaciones = invites/{email__tid}.
   - Los datos de cada empresa se guardan por partes en tenants/{tid}/state/{parte} (JSON).
   - Las empresas «Datos de ejemplo» y las que todavía no se subieron quedan solo en este navegador.
   ===================================================================== */
const FB_CONFIG={apiKey:'AIzaSyBDerAhYZjkx7fl-cvC6IeK4F31rX9QL_0',authDomain:'brandazo.firebaseapp.com',projectId:'brandazo',storageBucket:'brandazo.firebasestorage.app',messagingSenderId:'460054225992',appId:'1:460054225992:web:239a39e636bd8f9ae2e47d'};
const CLOUD=(()=>{ const local=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  let emu=false; try{ if(/[?&]emu=1\b/.test(location.search)) sessionStorage.setItem('bz-emu','1'); emu=sessionStorage.getItem('bz-emu')==='1'; }catch(e){}
  return { on: !local||emu, emu: local&&emu }; })();
/* Enlaces de los mails de cuenta (cambiar contraseña, verificar email, recuperar email): llegan a /accion?mode=…&oobCode=… */
const AX=(()=>{ if(!/^\/accion\/?$/.test(location.pathname)) return null; const q=new URLSearchParams(location.search);
  const ax={mode:q.get('mode')||'',code:q.get('oobCode')||'',view:null}; history.replaceState(null,'','/#/accion'); return ax; })();
const C={ local:[], user:null, ready:false, loading:false, error:'', tenants:[], admin:false, unsub:[], last:{}, timer:null, saving:false, needVerify:false };
let fbAuth=null, fbDb=null;
if(CLOUD.on&&window.firebase){
  firebase.initializeApp(FB_CONFIG); fbAuth=firebase.auth(); fbDb=firebase.firestore();
  if(CLOUD.emu){ fbAuth.useEmulator('http://127.0.0.1:9099'); fbDb.useEmulator('127.0.0.1',8080); }
  fbAuth.languageCode='es';
}
const TS=()=>firebase.firestore.FieldValue.serverTimestamp();
const lowerEmail=e=>String(e||'').trim().toLowerCase();
const authErr=e=>({'auth/invalid-credential':'Email o contraseña incorrectos.','auth/wrong-password':'Email o contraseña incorrectos.','auth/user-not-found':'Email o contraseña incorrectos.','auth/invalid-email':'Revisá el formato del email.','auth/too-many-requests':'Demasiados intentos. Esperá unos minutos o recuperá tu contraseña.','auth/email-already-in-use':'Ya hay una cuenta con este email. Iniciá sesión.','auth/weak-password':'La contraseña es muy débil: usá al menos 8 caracteres.','auth/popup-closed-by-user':'Cerraste la ventana de Google antes de terminar.','auth/popup-blocked':'El navegador bloqueó la ventana de Google. Permití ventanas emergentes para este sitio.','auth/network-request-failed':'No hay conexión. Revisá internet y probá de nuevo.','auth/unauthorized-domain':'Este dominio todavía no está autorizado en Firebase.','auth/operation-not-allowed':'Este método de ingreso no está habilitado en Firebase.'}[e&&e.code]||'No se pudo completar. Probá de nuevo.');

/* ---------- Control de ingreso: se ejecuta antes de dibujar cada pantalla ---------- */
const AUTH_ROUTES=['login','registro','verificar','recuperar','recuperar-enviado','nueva-clave'];
window.cloudGate=function(){
  if(!CLOUD.on||!fbAuth) return false;
  const a=location.hash.replace(/^#\/?/,'').split('/')[0];
  if(a==='accion'){ accionRender(); return true; }
  const priv=['app','ui-kit','onboarding'].includes(a);
  if(!C.ready){ if(priv||a===''||a==='mapa'){ $('#root').innerHTML=cloudScreen('Cargando…','Conectando con tu cuenta.'); return true; } return false; }
  if(!C.user){ if(priv||a==='verificar'||a==='nueva-clave'){ location.replace('#/login'); return true; } return false; }
  if(C.needVerify){ if(a!=='verificar'){ location.replace('#/verificar'); return true; } return false; }
  if(C.loading){ $('#root').innerHTML=cloudScreen('Cargando tus empresas…','Traemos tus datos de la nube.'); return true; }
  if(C.error&&priv){ $('#root').innerHTML=cloudScreen('No pudimos cargar tus datos',esc(C.error),`<button class="btn btn-primary" id="cretry">Reintentar</button> <button class="btn" id="cout">Cerrar sesión</button>`); bindCloudScreen(); return true; }
  if(a==='onboarding'){ location.replace('#/app/inicio'); return true; }
  if(AUTH_ROUTES.includes(a)||a===''){ location.replace('#/app/inicio'); return true; }
  if(priv&&!S.companies.length){ $('#root').innerHTML=cloudScreen('Creá tu empresa',`Entraste como <b>${esc(C.user.email)}</b>. Escribí el nombre de tu empresa o marca: tenés <b>14 días de prueba del plan Equipo</b>, sin tarjeta. Si te invitaron a una empresa que ya existe, pedile a quien la administra que te invite con este email y volvé a entrar.`,`<div class="field" style="width:100%;margin-bottom:8px"><label for="cnn">Nombre de la empresa o marca</label><input class="input" id="cnn" maxlength="80" autocomplete="organization" placeholder="Ej.: Estudio Norte"><span class="err" role="alert"></span></div><button class="btn btn-primary" id="cnew">Crear mi empresa</button> <button class="btn" id="cdemo">Ver la demo</button> <button class="btn" id="cout">Cerrar sesión</button>`); bindCloudScreen(); return true; }
  return false;
};
function cloudScreen(t,d,acts=''){ return `<div class="auth"><main class="auth-form"><div class="logo-row">${LOGO_WHITE}</div><div class="inner"><h1>${t}</h1><p class="muted" style="margin:8px 0 24px">${d}</p><div style="display:flex;gap:8px;flex-wrap:wrap">${acts}</div></div><p></p></main><aside class="auth-art" aria-hidden="true"><div>${LOGO_WHITE}</div><div class="bars"><i></i><i></i><i></i></div></aside></div>`; }
function bindCloudScreen(){
  const r=$('#cretry'); if(r) r.onclick=()=>loadCloud();
  const nw=$('#cnew'); if(nw){ const inp=$('#cnn'); inp.onkeydown=e=>{ if(e.key==='Enter') nw.click(); };
    nw.onclick=async()=>{ const name=inp.value.trim(); if(!fieldErr(inp,name.length<2?'Escribí el nombre de tu empresa o marca':'')){ inp.focus(); return; }
      nw.classList.add('is-loading'); nw.disabled=true;
      try{ const j=await cuentaPost('empresa',{name},await C.user.getIdToken()); try{ localStorage.setItem('bz-cur',j.tenantId); }catch(e){} await loadCloud(); toast(`Listo: creaste ${name}`); }
      catch(e){ nw.classList.remove('is-loading'); nw.disabled=false; fieldErr(inp,e.message||'No se pudo crear la empresa.'); } }; }
  const o=$('#cout'); if(o) o.onclick=()=>cloudSignOut();
  const d=$('#cdemo'); if(d) d.onclick=()=>{ const c={name:'Estudio Norte',country:'Argentina',industry:'Agencia de marketing',size:'2 a 10'}; S.companies.push(c); switchCompany(c); D().demo=true; if(typeof loadDemo==='function') loadDemo(); S.brand=0; render(); toast('Demo con datos de ejemplo: queda solo en este navegador'); };
}

/* En el sitio real no se muestra el atajo «Mapa de pantallas» del prototipo */
if(CLOUD.on){ const _authShell=authShell; authShell=function(inner){ return _authShell(inner).replace('<a class="small" href="#/mapa">Mapa de pantallas</a>',''); }; }

/* ---------- Mails de cuenta con la marca Brandazo (servidor «cuenta»); si no está configurado, el mail de Firebase ---------- */
const CUENTA_API=CLOUD.emu?'http://127.0.0.1:5001/brandazo/southamerica-east1/cuenta/api/v1/cuenta':'/api/v1/cuenta';
async function cuentaPost(path,body,token){ const r=await fetch(`${CUENTA_API}/${path}`,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{})});
  const j=await r.json().catch(()=>({})); if(!r.ok){ const e=new Error((j.error&&j.error.message)||'No se pudo mandar el mail.'); e.code=j.error&&j.error.code; throw e; } return j; }
async function sendReset(email){
  try{ const j=await cuentaPost('recuperar',{email}); if(!j.fallback) return; }
  catch(e){ if(e.code==='RATE_LIMITED'||e.code==='BAD_EMAIL') throw e; console.warn('[cuenta] uso el mail de Firebase:',e.message); }
  try{ await fbAuth.sendPasswordResetEmail(email); }catch(err){ if(err.code!=='auth/user-not-found') throw err; }
}
async function sendVerify(user){
  try{ const j=await cuentaPost('verificar',{},await user.getIdToken()); if(!j.fallback) return; }
  catch(e){ if(e.code==='RATE_LIMITED') throw e; console.warn('[cuenta] uso el mail de Firebase:',e.message); }
  await user.sendEmailVerification();
}
const cuentaErr=e=>e&&e.code==='RATE_LIMITED'?e.message:authErr(e);

/* ---------- Pantallas de los enlaces de cuenta (con el diseño de Brandazo) ---------- */
function accionShell(icon,tone,title,text,extra=''){ return authShell(`<div style="width:48px;height:48px;border-radius:12px;background:var(--${tone}-soft);color:var(--${tone==='magenta'?'magenta-text':tone});display:grid;place-items:center;margin-bottom:16px">${ic(icon)}</div><h1>${title}</h1><p class="muted" style="margin:6px 0 24px">${text}</p>${extra}`); }
function accionRender(){
  const root=$('#root'); document.title='Brandazo · Tu cuenta';
  if(!AX||!AX.code){ root.innerHTML=accionShell('alert','danger','Enlace incompleto','Abrí el enlace completo desde el mail. Si no funciona, pedí uno nuevo.',`<a class="btn btn-primary btn-block" href="#/recuperar">Pedir un enlace nuevo</a><p class="small" style="margin-top:16px;text-align:center"><a href="#/login">Volver a iniciar sesión</a></p>`); return; }
  if(AX.view){ root.innerHTML=AX.view; accionBind(); return; }
  root.innerHTML=accionShell('clock','magenta','Un momento…','Estamos revisando el enlace.');
  if(AX.busy) return; AX.busy=true;
  const vencido=()=>accionShell('alert','danger','El enlace venció o ya se usó','Por seguridad, cada enlace sirve una sola vez y por tiempo limitado. Pedí uno nuevo y usalo apenas te llegue.',`<a class="btn btn-primary btn-block" href="#/recuperar">Pedir un enlace nuevo</a><p class="small" style="margin-top:16px;text-align:center"><a href="#/login">Volver a iniciar sesión</a></p>`);
  const show=h=>{ AX.view=h; AX.busy=false; if(location.hash==='#/accion') render(); };
  if(AX.mode==='resetPassword') fbAuth.verifyPasswordResetCode(AX.code).then(email=>{ AX.email=email;
      show(authShell(`<h1>Creá una contraseña nueva</h1><p class="muted" style="margin:6px 0 24px">Para <b style="color:var(--ink)">${esc(email)}</b>. Al guardarla, se cierra la sesión en tus otros dispositivos.</p>
      <form id="axf" novalidate>${pwField('n1','Nueva contraseña')}<div class="meter" id="axm"><i></i><i></i><i></i><i></i></div><p class="hint small muted" style="margin:6px 0 16px">Mínimo 8 caracteres. Sumá números y símbolos para hacerla más segura.</p>${pwField('n2','Repetí la contraseña')}<div id="axerr"></div><button class="btn btn-primary btn-block">Guardar contraseña</button></form>`)); }).catch(()=>show(vencido()));
  else if(AX.mode==='verifyEmail') fbAuth.applyActionCode(AX.code).then(async()=>{ try{ if(fbAuth.currentUser){ await fbAuth.currentUser.reload(); await fbAuth.currentUser.getIdToken(true); } }catch(e){}
      show(accionShell('check','success','Email verificado','Listo, ya confirmaste que el email es tuyo. Ya podés entrar a Brandazo.',`<a class="btn btn-primary btn-block" href="#/app/inicio" id="axgo">Entrar a Brandazo</a>`)); }).catch(()=>show(vencido()));
  else if(AX.mode==='recoverEmail') fbAuth.checkActionCode(AX.code).then(info=>fbAuth.applyActionCode(AX.code).then(()=>{ const em=info.data&&info.data.email||'';
      show(accionShell('check','success','Recuperamos tu email',`Tu cuenta vuelve a usar <b style="color:var(--ink)">${esc(em)}</b>. Si no fuiste vos quien lo cambió, creá una contraseña nueva ahora.`,`<button class="btn btn-primary btn-block" id="axrec">Mandame un enlace para cambiar la contraseña</button><p class="small" style="margin-top:16px;text-align:center"><a href="#/login">Iniciar sesión</a></p>`)); AX.email=em; })).catch(()=>show(vencido()));
  else show(vencido());
}
function accionBind(){
  bindEyes();
  const n1=$('#n1'); if(n1) n1.oninput=e=>{const v=e.target.value;let s=0;if(v.length>=8)s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v))s++;if(v.length>=12)s++;$('#axm').className='meter'+(v?' s'+Math.max(1,s):'')};
  const f=$('#axf'); if(f) f.onsubmit=async e=>{ e.preventDefault(); const a=$('#n1'),b=$('#n2'); let ok=fieldErr(a,a.value.length<8?'Mínimo 8 caracteres':''); ok=fieldErr(b,b.value!==a.value?'Las contraseñas no coinciden':'')&&ok; if(!ok) return;
    e.submitter.classList.add('is-loading');
    try{ await fbAuth.confirmPasswordReset(AX.code,a.value);
      AX.view=accionShell('check','success','Contraseña actualizada',`Ya podés entrar con tu contraseña nueva${AX.email?` y el email <b style="color:var(--ink)">${esc(AX.email)}</b>`:''}.`,`<a class="btn btn-primary btn-block" href="#/login">Iniciar sesión</a>`); render(); }
    catch(err){ e.submitter.classList.remove('is-loading'); $('#axerr').innerHTML=`<div class="alert alert-err" style="margin-bottom:16px">${ic('alert')}<div>${err.code==='auth/weak-password'?'Esa contraseña es muy débil: usá al menos 8 caracteres.':'El enlace venció o ya se usó. Pedí uno nuevo.'}</div></div>`; } };
  const r=$('#axrec'); if(r) r.onclick=async()=>{ try{ await sendReset(AX.email); toast('Te mandamos el enlace'); }catch(e){ toast(cuentaErr(e)); } };
}

/* ---------- Sesión ---------- */
if(fbAuth){
  fbAuth.onAuthStateChanged(async u=>{
    C.user=u; C.ready=true;
    if(!u){ dropCloudCompanies(); render(); return; }
    S.user.email=u.email||''; S.user.name=u.displayName||S.user.name||(u.email||'').split('@')[0];
    const pwd=u.providerData.some(p=>p.providerId==='password');
    C.needVerify=pwd&&!u.emailVerified;
    if(C.needVerify){ render(); return; }
    await loadCloud();
  });
}
async function cloudSignOut(){ try{ await flushCloud(); }catch(e){} C.unsub.forEach(f=>{try{f()}catch(e){}}); C.unsub=[]; if(C.watchUnsub) C.watchUnsub(); await fbAuth.signOut();
  // Se recarga la página: no queda en memoria nada de la sesión anterior (CRM, ventas, contactos) para la próxima persona
  location.replace(location.pathname+'#/login'); location.reload(); }
function dropCloudCompanies(){ const keep=[...S.companies.filter(c=>!c.cloud),...C.local]; C.local=[]; S.companies=keep; if(S.company&&S.company.cloud) S.company=keep[0]||null; C.tenants=[]; C.last={}; }

/* ---------- Carga de empresas y datos ---------- */
async function acceptInvites(u){
  const em=lowerEmail(u.email); if(!em||!u.emailVerified) return 0;
  const inv=await fbDb.collection('invites').where('email','==',em).limit(1).get(); if(inv.empty) return 0;
  // El servidor crea el miembro y borra la invitación juntos (una invitación sirve una sola vez)
  try{ const j=await cuentaPost('unirse',{},await u.getIdToken(true)); return j.joined||0; }catch(e){ console.warn('[nube] invitaciones',e.message); return 0; }
}
async function loadCloud(){
  const u=C.user; if(!u) return;
  C.loading=true; C.error=''; render();
  try{
    // Todo lo que no depende entre sí sale junto (antes eran ~8 consultas en fila: 5 a 8 segundos)
    const memQ=()=>fbDb.collectionGroup('members').where('uid','==',u.uid).get();
    let [accepted,plat,mems]=await Promise.all([acceptInvites(u),fbDb.doc('config/platform').get().catch(()=>null),memQ()]);
    if(accepted) mems=await memQ(); // solo si se aceptó una invitación nueva hace falta volver a buscar
    C.admin=!!(plat&&plat.exists&&(plat.data().admins||[]).map(lowerEmail).includes(lowerEmail(u.email)));
    // Por cada empresa, su ficha, sus datos y su equipo salen juntos
    const loaded=(await Promise.all(mems.docs.map(async m=>{ const tid=m.ref.parent.parent.id, role=m.data().role;
      const [t,c]=await Promise.all([fbDb.doc(`tenants/${tid}`).get(),loadTenant({tid,role,data:{}})]);
      if(!t.exists){ STORE.delete(c); return null; }
      const d=t.data(); Object.assign(c,{name:d.name||tid,country:d.country||'Argentina',industry:d.industry||'',size:d.size||''});
      return {t:{tid,role,data:d},c}; }))).filter(Boolean);
    loaded.sort((a,b)=>(a.c.name||'').localeCompare(b.c.name||''));
    const tenants=loaded.map(x=>x.t), companies=loaded.map(x=>x.c);
    const local=[...S.companies.filter(c=>!c.cloud),...C.local.filter(c=>!S.companies.includes(c))];
    // Con empresas en la nube, las del navegador (y la de ejemplo) no se muestran: quedan guardadas solo para «Subir datos…»
    if(companies.length){ C.local=local; S.companies=companies; } else { C.local=[]; S.companies=local; }
    let cur=null; try{ cur=localStorage.getItem('bz-cur'); }catch(e){}
    S.company=companies.find(c=>c.tid===cur)||companies[0]||S.companies[0]||null;
    if(S.company) S.brand=S.brands.length?Math.min(Math.max(S.brand,-1),S.brands.length-1):-1;
    C.tenants=tenants; C.loading=false;
    render();
    if(accepted) toast(`Aceptaste ${accepted} invitación${accepted>1?'es':''}`);
  }catch(e){ console.error('[nube] carga',e); C.loading=false; C.error=e.code==='permission-denied'?'No tenés permiso para ver estos datos.':'No hay conexión con la nube. Revisá internet.'; render(); }
}
async function loadTenant(t){
  const c={name:t.data.name||t.tid,country:t.data.country||'Argentina',industry:t.data.industry||'',size:t.data.size||'',cloud:true,tid:t.tid,myRole:t.role};
  const st={workspaces:[{name:'General'}],brands:[],members:[],integrations:{},activity:[],m:emptyModules(),demo:false,plan:'Prueba gratis',audit:[]};
  const [parts,members]=await Promise.all([fbDb.collection(`tenants/${t.tid}/state`).get(),loadMembers(t.tid,['Dueño','Admin'].includes(t.role))]);
  parts.forEach(d=>{ let v; try{ v=bzClean(JSON.parse(d.data().json)); }catch(e){ return; }
    C.last[`${t.tid}/${d.id}`]=d.data().json;
    if(d.id==='base') Object.assign(st,v); else if(d.id==='log'){ st.activity=v.activity||[]; st.audit=v.audit||[]; } else if(d.id==='x') st.x=v; else if(d.id.startsWith('m_')) st.m[d.id.slice(2)]=v; });
  st.members=members;
  STORE.set(c,st);
  if(typeof edMigrate==='function') edMigrate(st.m);
  return c;
}
async function loadMembers(tid,isAdmin){
  const out=[]; const [ms,inv]=await Promise.all([fbDb.collection(`tenants/${tid}/members`).get(),isAdmin?fbDb.collection('invites').where('tenantId','==',tid).get():null]);
  ms.forEach(d=>{ const m=d.data(); out.push({uid:d.id,name:m.name||'',email:m.email||'',role:m.role,status:'Activo'}); });
  if(inv) inv.forEach(d=>{ const i=d.data(); out.push({inviteId:d.id,name:'',email:i.email,role:i.role,status:'Pendiente'}); });
  return out.sort((a,b)=>(a.status>b.status?1:-1)||(a.name||a.email).localeCompare(b.name||b.email));
}

/* ---------- Guardado en la nube (solo las partes que cambiaron) ---------- */
const PART_SKIP=new Set(['contentsBackupV1']);
function tenantParts(st){
  // base: datos de la empresa (solo Dueño/Admin). log: actividad, que registra todo el equipo (antes iba dentro de base).
  const parts={ base:{workspaces:st.workspaces,brands:st.brands,integrations:st.integrations,plan:st.plan,demo:!!st.demo,logo:st.logo||null},
    log:{activity:(st.activity||[]).slice(0,200),audit:(st.audit||[]).slice(0,200)} };
  // Las aprobaciones se guardan antes que los contenidos: así nadie ve un «Aprobado» sin su aprobación anotada
  Object.keys(st.m||{}).sort((a,b)=>(b==='approvals')-(a==='approvals')).forEach(k=>{ if(!PART_SKIP.has(k)) parts['m_'+k]=st.m[k]; });
  if(st.x) parts.x=st.x;
  return parts;
}
window.cloudSave=function(){ if(!C.user||C.loading||!fbDb) return; clearTimeout(C.timer); if(C.sync!=='error') C.sync=C.sync==='pending'?'pending':C.sync; C.timer=setTimeout(()=>flushCloud().catch(e=>console.warn('[nube] guardado',e)),700); };
/* Estado real del guardado en la nube, visible arriba: Guardando… / Guardado / No se pudo guardar */
C.sync='ok';
function syncBadge(){ const t={ok:['badge-ok','check','En la nube','Todo guardado en la nube. Lo ve tu equipo.'],pending:['','clock','Guardando…','Guardando los cambios en la nube'],saved:['badge-ok','check','Guardado','Cambios guardados en la nube'],error:['badge-err','alert','No se pudo guardar','No se pudo guardar en la nube: reintentamos con el próximo cambio']}[C.sync]||[];
  return `<span class="badge ${t[0]}" id="syncst" role="status" aria-live="polite" title="${t[3]}">${ic(t[1])} ${t[2]}</span>`; }
function setSync(st){ C.sync=st; const el=$('#syncst'); if(el) el.outerHTML=syncBadge().replace('class="badge','class="desk badge');
  clearTimeout(setSync.t); if(st==='saved') setSync.t=setTimeout(()=>setSync('ok'),2500); }
/* Trabajo en equipo sin pisarse (11/12/2026).
   - Cada parte se guarda con una transacción: si otra persona la cambió desde que la leímos, se fusionan los cambios
     (por registro con id: contenidos, campañas, objetivos…; por campo en el resto) en vez de reemplazarla entera.
   - Mientras la empresa está abierta se escuchan los cambios del equipo y se muestran solos.
   - Un error en una empresa no frena el guardado de las demás, y nunca se reescribe lo que no cambió. */
const J=v=>JSON.stringify(v);
/* Seguridad (auditoría 12/12/2026): los datos de la empresa los escriben varios roles y se pintan en pantalla.
   Al leerlos de la nube y antes de guardarlos se neutraliza lo que podría ejecutarse como código:
   - «<» seguido de letra, «/», «!» o «?» (comienzo de etiqueta HTML) pasa a «‹» en todos los textos;
   - en los campos de estructura (ids, fechas, estados, formatos, colores, números) se quitan comillas dobles y < > ` \.
   - los links (url, href, link, web, src…) que empiezan con javascript:, vbscript: o data: (salvo imágenes) se vacían.
   Las reglas de Firestore además rechazan etiquetas HTML en state/* (segunda barrera). */
const BZ_STRUCT=new Set(['id','time','date','start','end','when','at','status','format','channel','color','type','stage','kind','form','goal','budget','target','cur','seats','priceMinor','s','pct','sendHour','validDays','net','period','lay','currency']);
const BZ_URL=/^(url|href|link|web|website|site|src|logo|image|img|cta)$/i;
const bzTagFree=t=>t.replace(/<(?=[A-Za-z\/!?])/g,'\u2039');
function bzClean(v,k){
  if(typeof v==='string'){ let t=bzTagFree(v); if(k&&(BZ_STRUCT.has(k)||/Id$/.test(k))) t=t.replace(/["<>`\\]/g,''); if(k&&BZ_URL.test(k)&&/^\s*(javascript|vbscript|data):/i.test(t)&&!/^data:image\//i.test(t)) t=''; return t; }
  if(Array.isArray(v)){ for(let i=0;i<v.length;i++) v[i]=bzClean(v[i],k); return v; }
  if(v&&typeof v==='object'){ for(const key of Object.keys(v)) v[key]=bzClean(v[key],key); return v; }
  return v; }
const isRec=x=>x&&typeof x==='object'&&!Array.isArray(x)&&x.id!=null;
function merge3(base,local,remote){
  if(J(local)===J(remote)) return local; if(J(base)===J(local)) return remote; if(J(base)===J(remote)) return local;
  if(Array.isArray(local)&&Array.isArray(remote)&&local.every(isRec)&&remote.every(isRec)&&(local.length||remote.length)){
    const B=new Map((Array.isArray(base)?base:[]).filter(isRec).map(x=>[x.id,x])), L=new Map(local.map(x=>[x.id,x])), R=new Map(remote.map(x=>[x.id,x]));
    const pick=id=>{ const b=B.get(id), l=L.get(id), r=R.get(id);
      if(l&&r) return merge3(b,l,r);
      if(l) return b?null:l;   // estaba y la otra persona lo borró: queda borrado (si no estaba, es nuevo mío)
      return b?null:r; };      // estaba y lo borré yo: queda borrado (si no estaba, es nuevo de la otra persona)
    const out=[], seen=new Set();
    local.forEach(x=>{ seen.add(x.id); const v=pick(x.id); if(v) out.push(v); });
    remote.forEach((x,k)=>{ if(seen.has(x.id)) return; seen.add(x.id); const v=pick(x.id); if(v) out.splice(Math.min(k,out.length),0,v); });
    return out;
  }
  if(local&&remote&&typeof local==='object'&&typeof remote==='object'&&!Array.isArray(local)&&!Array.isArray(remote)){
    const b=base&&typeof base==='object'&&!Array.isArray(base)?base:{}, out={};
    new Set([...Object.keys(local),...Object.keys(remote)]).forEach(k=>{ const inL=k in local, inR=k in remote;
      if(inL&&inR) out[k]=merge3(b[k],local[k],remote[k]);
      else if(inL){ if(!(k in b)||J(b[k])!==J(local[k])) out[k]=local[k]; }
      else if(!(k in b)||J(b[k])!==J(remote[k])) out[k]=remote[k]; });
    return out;
  }
  return local; // el mismo dato cambiado por las dos personas a la vez: queda el último
}
function applyPart(st,id,val){ if(id==='base'){ const keep=st.members, v={...val}; delete v.activity; delete v.audit; Object.assign(st,v); st.members=keep; }
  else if(id==='log'){ st.activity=(val&&val.activity)||[]; st.audit=(val&&val.audit)||[]; }
  else if(id==='x'){ if(val!==undefined) st.x=val; }
  else if(id.startsWith('m_')){ const k=id.slice(2), def=emptyModules()[k]; if(val!==undefined) st.m[k]=val; else if(def!==undefined) st.m[k]=def; else delete st.m[k]; } }
/* Lo guardado en el servidor, con la forma con que la app arma cada parte (base ya no lleva la actividad) */
function partView(id,json){ if(json===undefined) return undefined; if(id!=='base') return json;
  try{ const v=JSON.parse(json); return J({workspaces:v.workspaces,brands:v.brands,integrations:v.integrations,plan:v.plan,demo:!!v.demo,logo:v.logo||null}); }catch(e){ return json; } }
/* ¿Hay un cambio mío en esa parte que todavía no se guardó? (las partes que mi rol no puede escribir nunca cuentan) */
function partDirty(c,id,val){ const srv=C.last[`${c.tid}/${id}`], json=J(val);
  if(srv===undefined) return !(emptyVal(val)||(id.startsWith('m_')&&json===J(emptyModules()[id.slice(2)]))||(id==='x'&&typeof emptyX==='function'&&json===J(emptyX()))); // lo vacío o lo de fábrica no es un cambio
  return json!==srv&&json!==partView(id,srv,c); }
const PART_AREA={estrategia:'la estrategia ni las campañas',contenidos:'los contenidos',aprobar:'las aprobaciones',catalogo:'los precios del catálogo',crm:'el CRM',empresa:'los datos de la empresa ni las unidades'};
const emptyVal=v=>v==null||J(v)==='[]'||J(v)==='{}'||v===''||v===0;
const typing=()=>{ const a=document.activeElement; return !!(a&&a.closest&&a.closest('#root input,#root textarea,#root select,#root [contenteditable]')) || !!$('#layer .modal,#layer .drawer'); };
function softRender(){ if(typing()){ C.redraw=true; return; } C.redraw=false; render(); }
document.addEventListener('focusout',()=>setTimeout(()=>{ if(C.redraw&&!typing()) softRender(); },50));
C.noWrite=new Set();
async function flushCloud(){
  if(!C.user||!fbDb) return; clearTimeout(C.timer);
  if(C.flushing){ C.again=true; return; } C.flushing=true;
  let wrote=0, merged=false, failed=false, denied=false; const big=[], blocked=new Set();
  try{
    for(const c of S.companies.filter(x=>x.cloud&&!C.noWrite.has(x.tid))){ const st=STORE.get(c); if(!st) continue;
      try{ if(S.company===c) localStorage.setItem('bz-cur',c.tid); }catch(e){}
      for(const [id,val] of Object.entries(tenantParts(st))){ bzClean(val); const json=J(val), key=`${c.tid}/${id}`;
        if(!partDirty(c,id,val)) continue;
        if(!bzCanPart(id,c.myRole)){ // mi rol no puede guardar esa parte: se descarta el cambio local (el servidor tampoco lo aceptaría)
          const srv=C.last[key]; try{ applyPart(st,id,srv===undefined?undefined:JSON.parse(srv)); }catch(e){}
          if(!emptyVal(val)) blocked.add(BZ_PARTS[id]||'empresa'); continue; }
        if(json.length>900000){ big.push(id); continue; }
        if(!wrote&&!merged) setSync('pending');
        const ref=fbDb.doc(`tenants/${c.tid}/state/${id}`), base=C.last[key];
        try{
          const res=await fbDb.runTransaction(async tx=>{ const d=await tx.get(ref), server=d.exists?d.data().json:undefined;
            let out=json, mix=false;
            if(server!==undefined&&server!==base&&server!==json){ let b,r; try{ b=base===undefined?undefined:JSON.parse(base); r=JSON.parse(server); }catch(e){ r=undefined; }
              if(r!==undefined){ out=J(merge3(b,val,r)); mix=out!==json; } }
            if(out!==server) tx.set(ref,{json:out,updatedAt:TS(),by:C.user.uid});
            return {out,mix}; });
          C.last[key]=res.out; wrote++;
          if(res.mix){ applyPart(st,id,JSON.parse(res.out)); merged=true; }
        }catch(e){ if(e.code==='permission-denied'){ denied=true; const srv=C.last[key]; try{ applyPart(st,id,srv===undefined?undefined:JSON.parse(srv)); }catch(x){} blocked.add(BZ_PARTS[id]||'empresa'); continue; }
          failed=true; console.warn('[nube] guardado',c.tid,id,e.code||e.message); break; }
      }
    }
  } finally { C.flushing=false; }
  if(big.length&&!flushCloud.warned){ flushCloud.warned=true; toast('Hay datos muy grandes que no se pudieron guardar en la nube: '+big.join(', ')); }
  if(blocked.size){ toast(`Tu rol${S.company&&S.company.myRole?' ('+roleLabel(S.company.myRole)+')':''} no puede cambiar ${[...blocked].map(k=>PART_AREA[k]||'esa parte').join(', ')}: se descartó ese cambio.${denied?' Si te cambiaron el rol, recargá la página.':''}`); softRender(); }
  if(failed){ C.saveErr=true; setSync('error'); toast('No se pudo guardar en la nube. Reintentamos al próximo cambio.'); }
  else if(wrote||merged){ C.saveErr=false; setSync('saved'); } else if(C.sync==='pending') setSync('ok');
  if(merged){ softRender(); toast('Se sumaron cambios que hizo otra persona del equipo'); }
  if(C.again){ C.again=false; cloudSave(); }
}
/* Cambios del equipo en vivo: si yo no toqué esa parte, se muestran solos; si la toqué, se fusionan al guardar */
function watchState(){
  const c=S.company; if(!c||!c.cloud||!fbDb||C.watchTid===c.tid) return;
  if(C.watchUnsub) C.watchUnsub(); C.watchTid=c.tid;
  C.watchUnsub=fbDb.collection(`tenants/${c.tid}/state`).onSnapshot(snap=>{ const st=STORE.get(c); if(!st) return; let changed=false;
    snap.docChanges().forEach(ch=>{ if(ch.type==='removed'||ch.doc.metadata.hasPendingWrites) return;
      const id=ch.doc.id, key=`${c.tid}/${id}`, json=ch.doc.data().json; if(json===C.last[key]) return;
      const mine=tenantParts(st)[id]; if(mine!==undefined&&bzCanPart(id,c.myRole)&&partDirty(c,id,mine)) return; // tengo cambios sin guardar: se fusionan al guardar
      let v; try{ v=bzClean(JSON.parse(json)); }catch(e){ return; } C.last[key]=json; applyPart(st,id,v); changed=true; });
    if(changed&&S.company===c) softRender(); },e=>console.warn('[nube] escucha',e.code||e.message));
}
{ const _r=render; render=function(){ const out=_r.apply(this,arguments); try{ if(C.user&&!C.loading) watchState(); }catch(e){} return out; }; }
window.addEventListener('pagehide',()=>{ try{ flushCloud(); }catch(e){} });
window.addEventListener('beforeunload',e=>{ if(!C.user) return; const pend=S.companies.some(c=>{ const st=c.cloud&&STORE.get(c); return st&&Object.entries(tenantParts(st)).some(([id,v])=>bzCanPart(id,c.myRole)&&partDirty(c,id,v)); }); if(pend){ flushCloud(); e.preventDefault(); e.returnValue=''; } });

/* ---------- Pantallas de ingreso conectadas ---------- */
if(CLOUD.on&&fbAuth){
  const googleIn=async e=>{ const b=e&&e.currentTarget; if(b) b.classList.add('is-loading');
    try{ const p=new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({prompt:'select_account'}); await fbAuth.signInWithPopup(p); }
    catch(err){ if(b) b.classList.remove('is-loading'); toast(authErr(err)); } };
  
  bLogin=function(){
    bindEyes();
    $('[data-google]').onclick=googleIn;
    $('#f').onsubmit=async e=>{ e.preventDefault();
      const em=$('#em'),pw=$('#pw'); let ok=fieldErr(em,!em.value?'Ingresá tu email':!emailOk(em.value)?'Revisá el formato del email':'');
      ok=fieldErr(pw,!pw.value?'Ingresá tu contraseña':'')&&ok; if(!ok) return;
      const b=e.submitter; b.classList.add('is-loading'); $('#formerr').innerHTML='';
      try{ await fbAuth.signInWithEmailAndPassword(em.value.trim(),pw.value); }
      catch(err){ b.classList.remove('is-loading'); $('#formerr').innerHTML=`<div class="alert alert-err" style="margin-bottom:16px">${ic('alert')}<div>${esc(authErr(err))}</div></div>`; } };
  };
  vRegistro=(_v=>function(){ return _v().replace('<h1>Creá tu cuenta</h1>','<h1>Creá tu cuenta</h1><div class="alert alert-info" style="margin:12px 0 4px">'+ic('info')+'<div>Brandazo es por invitación: usá el mismo email con el que te invitaron.</div></div>'); })(vRegistro);
  bRegistro=function(){
    bindEyes();
    $('[data-google]').onclick=googleIn;
    $('#pw2').oninput=e=>{const v=e.target.value;let s=0;if(v.length>=8)s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v))s++;if(v.length>=12)s++;$('#meter').className='meter'+(v?' s'+Math.max(1,s):'')};
    $('#f').onsubmit=async e=>{ e.preventDefault();
      const em=$('#em'),pw=$('#pw2'),t=$('#tos');
      let ok=fieldErr(em,!em.value?'Ingresá tu email':!emailOk(em.value)?'Revisá el formato del email':'');
      ok=fieldErr(pw,pw.value.length<8?'La contraseña necesita al menos 8 caracteres':'')&&ok;
      ok=fieldErr(t,!t.checked?'Para continuar, aceptá los términos':'')&&ok; if(!ok) return;
      const b=e.submitter; b.classList.add('is-loading');
      try{ const r=await fbAuth.createUserWithEmailAndPassword(em.value.trim(),pw.value); await sendVerify(r.user).catch(e=>console.warn('[cuenta]',e.message)); }
      catch(err){ b.classList.remove('is-loading'); fieldErr(em,authErr(err)); } };
  };
  vVerificar=function(){
    return authShell(`<div style="width:48px;height:48px;border-radius:12px;background:var(--magenta-soft);color:var(--magenta-text);display:grid;place-items:center;margin-bottom:16px">${ic('mail')}</div>
    <h1>Verificá tu email</h1><p class="muted" style="margin:6px 0 24px">Te mandamos un enlace a <b style="color:var(--ink)">${esc((C.user&&C.user.email)||'tu email')}</b>. Abrilo para confirmar que es tuyo y después tocá «Ya lo verifiqué». Si no lo ves, revisá la carpeta de spam.</p>
    <button class="btn btn-primary btn-block" id="vok">Ya lo verifiqué</button>
    <p class="small muted" style="margin-top:16px;text-align:center"><button class="btn btn-ghost btn-sm" id="vre">Reenviar el enlace</button> · <button class="btn btn-ghost btn-sm" id="vout">Usar otra cuenta</button></p>`);
  };
  bVerificar=function(){
    $('#vok').onclick=async e=>{ const b=e.currentTarget; b.classList.add('is-loading'); try{ await C.user.reload(); await C.user.getIdToken(true); }catch(_){}
      if(fbAuth.currentUser&&fbAuth.currentUser.emailVerified){ C.needVerify=false; C.user=fbAuth.currentUser; await loadCloud(); }
      else{ b.classList.remove('is-loading'); toast('Todavía figura sin verificar. Abrí el enlace del mail y volvé a tocar.'); } };
    $('#vre').onclick=async()=>{ try{ await sendVerify(C.user); toast('Te mandamos el enlace de nuevo'); }catch(e){ toast(cuentaErr(e)); } };
    $('#vout').onclick=()=>cloudSignOut();
  };
  bRecuperar=function(){ $('#f').onsubmit=async e=>{ e.preventDefault(); const em=$('#em'); if(!fieldErr(em,!emailOk(em.value)?'Ingresá un email válido':'')) return;
    S.user.email=em.value.trim(); e.submitter.classList.add('is-loading');
    try{ await sendReset(em.value.trim()); }catch(err){ e.submitter.classList.remove('is-loading'); return fieldErr(em,cuentaErr(err)); }
    go('#/recuperar-enviado'); }; };
  vRecEnviado=(_v=>function(){ return _v().replace(/<a class="btn btn-primary btn-block" href="#\/nueva-clave">[^<]*<\/a>/,'').replace('Vence en 1 hora.','Abrilo desde el mismo dispositivo. Si no lo ves, revisá la carpeta de spam.'); })(vRecEnviado);
  // Menú de usuario: cerrar sesión real, cambiar contraseña real, subir datos del navegador
  const _userMenu=userMenu;
  userMenu=function(anchor){
    _userMenu(anchor);
    const m=$('#layer .menu'); if(!m) return;
    m.querySelector('[data-a=salir]').onclick=()=>{ closeLayer(); cloudSignOut(); };
    m.querySelector('[data-a=clave]').onclick=async()=>{ closeLayer(); if(!C.user||!C.user.email) return; try{ await sendReset(C.user.email); toast('Te mandamos un enlace para cambiar la contraseña'); }catch(e){ toast(cuentaErr(e)); } };
    const local=importable();
    if(local.length&&C.tenants.some(t=>['Dueño','Admin'].includes(t.role))){
      m.querySelector('[data-a=reset]').insertAdjacentHTML('beforebegin',`<button class="menu-item" data-a="subir">${ic('upload')}<span class="grow">Subir datos de este navegador a la nube</span></button>`);
      m.querySelector('[data-a=subir]').onclick=()=>{ closeLayer(); importDialog(); };
    }
  };
}

/* ---------- Subir datos del navegador a una empresa en la nube ---------- */
const hasData=c=>{ const st=STORE.get(c); if(!st) return false; const m=st.m||{}; return ['objectives','personas','funnels','contents','editorialPlans','campaigns'].some(k=>(m[k]||[]).length)||(st.brands||[]).length>0; };
function importable(){ return [...C.local,...S.companies.filter(c=>!c.cloud&&!C.local.includes(c))].filter(c=>hasData(c)); }
window.cloudHidden=()=>C.local;
function importDialog(){
  const local=importable(), targets=S.companies.filter(c=>c.cloud&&['Dueño','Admin'].includes(c.myRole));
  const isDemo=c=>!!(STORE.get(c)||{}).demo, guess=l=>isDemo(l)?'':(targets.find(t=>t.name.toLowerCase()===l.name.toLowerCase())||{}).tid||'';
  const count=c=>{ const m=(STORE.get(c)||{}).m||{}; return ['objectives','personas','funnels','contents','editorialPlans','campaigns'].map(k=>`${(m[k]||[]).length} ${({objectives:'objetivos',personas:'buyer personas',funnels:'funnels',contents:'contenidos',editorialPlans:'planificaciones',campaigns:'campañas'})[k]}`).join(' · '); };
  modal('Subir datos de este navegador',`<p class="small muted" style="margin-bottom:12px">Estas empresas están guardadas solo en este navegador. Elegí a qué empresa de la nube va cada una. Se copian marcas, estrategia, buyer personas, funnels, contenidos, planificaciones y campañas. La empresa de ejemplo queda en «No subir»: subila solo si trabajaste tus datos ahí.</p>
   ${local.map((c,i)=>`<div class="field"><label for="imp${i}"><b>${esc(c.name)}</b>${isDemo(c)?' <span class="badge badge-warn">Empresa de ejemplo</span>':''} <span class="small muted">· ${count(c)}</span></label><select class="select" id="imp${i}"><option value="">No subir</option>${targets.map(t=>`<option value="${t.tid}" ${guess(c)===t.tid?'selected':''}>${esc(t.name)}</option>`).join('')}</select></div>`).join('')}
   <div class="alert alert-warn">${ic('alert')}<div>Los datos de la empresa de destino <b>se reemplazan</b> por los de este navegador (no se toca su equipo ni las cotizaciones recibidas). Antes se guarda una copia de seguridad en este navegador.</div></div>`,
   `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="impok">Subir</button>`);
  $('#impok').onclick=async e=>{
    const plan=local.map((c,i)=>[c,$('#imp'+i).value]).filter(([,t])=>t); if(!plan.length) return toast('Elegí al menos una empresa de destino');
    const used=plan.map(p=>p[1]); if(new Set(used).size!==used.length) return toast('Dos empresas del navegador no pueden ir a la misma empresa de la nube');
    e.currentTarget.classList.add('is-loading');
    try{ localStorage.setItem('bz-data-respaldo-'+new Date().toISOString().slice(0,19),localStorage.getItem(SAVE_KEY)||''); }catch(_){}
    for(const [lc,tid] of plan){ const target=S.companies.find(x=>x.tid===tid), src=STORE.get(lc), dst=STORE.get(target);
      const copy=JSON.parse(JSON.stringify(src)); copy.members=dst.members; copy.demo=false; copy.integrations={}; /* en el prototipo las conexiones eran simuladas */ STORE.set(target,copy);
      S.companies=S.companies.filter(x=>x!==lc); C.local=C.local.filter(x=>x!==lc); if(S.company===lc) S.company=target; }
    await flushCloud(); persist(); closeLayer(); render(); toast(`Listo: ${plan.length} empresa${plan.length>1?'s':''} en la nube. Quedó una copia de seguridad en este navegador.`);
  };
}

/* ---------- Equipo: invitaciones y roles reales ---------- */
if(CLOUD.on){
  const _inviteModal=inviteModal;
  inviteModal=function(){
    if(!S.company||!S.company.cloud) return _inviteModal();
    if(!['Dueño','Admin'].includes(S.company.myRole)) return toast('Solo el Dueño o un Admin pueden invitar');
    _inviteModal();
    $('#layer .modal-body p').innerHTML='Cuando la persona entre a <b>www.brandazo.com.ar</b> con ese email (con Google o creando su contraseña y verificando el email), queda adentro con el rol que elijas. Brandazo no manda el email: avisale vos.';
    $('#ok').onclick=async e=>{ const list=[]; let bad=false;
      $$('#layer .invite-row').forEach(r=>{const i=r.querySelector('input');const v=lowerEmail(i.value);i.style.borderColor='';if(!v)return;if(!emailOk(v)||S.members.some(m=>lowerEmail(m.email)===v)){bad=true;i.style.borderColor='var(--danger)'}else list.push({email:v,role:r.querySelector('select').value})});
      if(bad) return toast('Revisá los emails marcados: formato inválido o ya están en el equipo'); if(!list.length) return toast('Escribí al menos un email');
      e.currentTarget.classList.add('is-loading'); const c=S.company;
      const btn=e.currentTarget;
      try{ await cuentaPost('invitar',{tenantId:c.tid,invites:list},await C.user.getIdToken()); // el servidor controla el límite de usuarios del plan
        STORE.get(c).members=await loadMembers(c.tid,true); list.forEach(x=>logAct(`Invitaste a ${x.email} como ${roleLabel(x.role)}`)); closeLayer(); render(); toast(list.length>1?`${list.length} invitaciones creadas`:`Invitación creada para ${list[0].email}`); }
      catch(err){ btn.classList.remove('is-loading'); if(err.code==='PLAN_LIMIT'&&typeof bzUpgrade==='function') bzUpgrade(err.message); else toast(err.message||'No se pudo crear la invitación.'); } };
  };
  const _bConfig=bConfig;
  bConfig=function(tab){
    _bConfig(tab);
    if(tab!=='usuarios'||!S.company||!S.company.cloud) return;
    const c=S.company, admin=['Dueño','Admin'].includes(c.myRole);
    $$('[data-role]').forEach(s=>{ const m=S.members[+s.dataset.role]; if(!admin){ s.disabled=true; return; }
      s.onchange=async()=>{ try{ if(m.inviteId) await fbDb.doc(`invites/${m.inviteId}`).update({role:s.value}); else await fbDb.doc(`tenants/${c.tid}/members/${m.uid}`).update({role:s.value});
        m.role=s.value; toast(`${m.email} ahora es ${roleLabel(m.role)}`); }catch(e){ s.value=m.role; toast('No se pudo cambiar el rol'); } }; });
    $$('[data-mm]').forEach(b=>{ const m=S.members[+b.dataset.mm]; if(!admin){ b.remove(); return; }
      b.onclick=()=>{ modal(m.inviteId?'¿Cancelar la invitación?':'¿Quitar del equipo?',`<p>${m.inviteId?`La invitación para <b>${esc(m.email)}</b> deja de valer.`:`<b>${esc(m.name||m.email)}</b> deja de tener acceso a ${esc(c.name)}.`}</p>`,`<button class="btn" data-close>Volver</button><button class="btn btn-danger" id="mok">${m.inviteId?'Cancelar invitación':'Quitar'}</button>`);
        $('#mok').onclick=async()=>{ try{ if(m.inviteId) await fbDb.doc(`invites/${m.inviteId}`).delete(); else await fbDb.doc(`tenants/${c.tid}/members/${m.uid}`).delete(); STORE.get(c).members=await loadMembers(c.tid,true); closeLayer(); render(); toast('Listo'); }catch(e){ toast('No se pudo completar'); } }; }; });
  };
  // Nueva empresa: en la nube solo para administradores de la plataforma; si no, queda en este navegador
  const _companyModal=companyModal;
  companyModal=function(){
    if(!C.user||!C.admin) return _companyModal();
    _companyModal();
    $('#layer .modal-body p').textContent='La empresa se crea en la nube y quedás como Dueño. Sus datos quedan aislados de las demás empresas.';
    $('#ok').onclick=async e=>{ const i=$('#nc'); if(!fieldErr(i,!i.value.trim()?'Ingresá un nombre':''))return; e.currentTarget.classList.add('is-loading');
      const name=i.value.trim(), tid=name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)+'-'+Math.random().toString(36).slice(2,6);
      try{ await fbDb.doc(`tenants/${tid}`).set({name,country:'Argentina',industry:'',size:'2 a 10',ownerUid:C.user.uid,createdAt:TS()});
        await fbDb.doc(`tenants/${tid}/members/${C.user.uid}`).set({uid:C.user.uid,email:lowerEmail(C.user.email),name:S.user.name||'',role:'Dueño',status:'Activo',joinedAt:TS()});
        closeLayer(); await loadCloud(); const c=S.companies.find(x=>x.tid===tid); if(c){ switchCompany(c); render(); } toast(`Empresa ${name} creada en la nube`); }
      catch(err){ e.currentTarget.classList.remove('is-loading'); toast(err.code==='permission-denied'?'No tenés permiso para crear empresas.':'No se pudo crear la empresa.'); } };
  };
}

/* ---------- Indicador en el menú lateral: dónde se guardan los datos ---------- */
const _shellNube=shell;
shell=function(active,title,inner){
  const h=_shellNube(active,title,inner);
  if(!S.company) return h;
  const tag=S.company.cloud?syncBadge():`<span class="badge" title="Solo en este navegador">Solo en este navegador</span>`;
  return CLOUD.on?h.replace('<button class="search" id="cmdk">',tag.replace('class="badge','class="desk badge')+'<button class="search" id="cmdk">'):h;
};

/* En empresas de la nube no se ofrece cargar datos de ejemplo: se mezclarían con los reales y los vería el equipo */
if(CLOUD.on){ const _demoBtn=demoBtn; demoBtn=function(){ return S.company&&S.company.cloud?'':_demoBtn(); }; }

/* ---------- Conexiones con redes y servicios: todavía no hay ninguna real ----------
   En el prototipo se simulaban (cuentas y seguidores inventados). En la versión real no se simula:
   se avisa con claridad y no se guarda nada. La única integración real hoy es el cotizador de Cafelito. */
if(CLOUD.on){
  const notYet=n=>{ modal(`${esc(n||'Redes sociales')}: todavía no disponible`,`<p>La conexión real con <b>${esc(n||'Instagram, Facebook, TikTok y LinkedIn')}</b> todavía no está hecha en Brandazo. Para no mostrarte cuentas ni números inventados, por ahora no se puede conectar.</p>
    <div class="alert alert-info" style="margin-top:12px">${ic('info')}<div>Conectar Instagram y Facebook de verdad requiere una app aprobada por Meta. Está en los próximos pasos de Brandazo.</div></div>
    <p class="small muted" style="margin-top:12px">Lo que sí funciona hoy: los formularios, pedidos y reservas de tu sitio web pueden entrar solos al CRM. Esa conexión la hacemos nosotros: escribinos.</p>`,`<button class="btn btn-primary" data-close>Entendido</button>`); };
  const realOnly=()=>{ $$('#conn,[data-conn],[data-reconn],[data-sync],[data-iconn]').forEach(b=>{ b.onclick=e=>{ e.preventDefault(); const i=b.dataset.iconn; notYet(i!=null?INTS[+i][0]:''); }; }); };
  ['redes','integraciones'].forEach(k=>{ const v=VIEWS[k]; if(!v) return; const _b=v.bind; v.bind=function(...a){ _b.apply(this,a); if(S.company&&S.company.cloud) realOnly(); }; });
  const _bcNube=bConfig;
  bConfig=function(tab){ _bcNube(tab); if(!S.company||!S.company.cloud) return;
    $$('[data-int]').forEach(b=>{ const i=+b.dataset.int; if(!S.integrations[i]) b.onclick=()=>notYet(INTS[i][0]); }); };
}

render();
