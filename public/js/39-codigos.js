/* =====================================================================
   CÓDIGOS PROMOCIONALES · ETAPA 1 (15/12/2026) — el primero es MAPA2027
   - Link: /empezar?ref=mapa2027 (o cualquier página con ?ref=…) guarda el código en este navegador por 60 días;
     al crear la empresa se manda junto y el servidor lo aplica (functions/src/promo.js). Reemplaza la prueba de 14 días.
   - Campo «¿Tenés un código?» en el registro, en «Creá tu empresa» y en Configuración › Plan (Dueño o Admin).
   - Administración de la plataforma: Configuración › Plan › «Aplicar un código a otra cuenta» (busca por mail).
   - El navegador nunca decide el plan: solo manda el código; el servidor valida vencimiento, cupo y canjes.
   ===================================================================== */
const BZ_PROMO_KEY='bz-promo';
function bzPromoGet(){ try{ const v=JSON.parse(localStorage.getItem(BZ_PROMO_KEY)||'null'); if(v&&v.code&&Date.now()-v.at<60*864e5) return v; }catch(e){} return null; }
function bzPromoSet(code,via){ code=String(code||'').trim().toUpperCase().replace(/\s+/g,''); try{ if(code) localStorage.setItem(BZ_PROMO_KEY,JSON.stringify({code,via:via||'codigo',at:Date.now()})); else localStorage.removeItem(BZ_PROMO_KEY); }catch(e){} }
/* ?ref=… en la dirección (antes del #): queda guardado aunque la persona navegue o vuelva otro día */
(function(){ try{ const r=new URLSearchParams(location.search).get('ref'); if(r&&/^[A-Za-z0-9_-]{3,30}$/.test(r)) bzPromoSet(r,'link'); }catch(e){} })();

const bzPromoInfoCache={};
async function bzPromoInfo(code){ code=String(code||'').trim().toUpperCase(); if(!code) return null;
  if(!bzPromoInfoCache[code]) bzPromoInfoCache[code]=cuentaPost('codigo-ver',{code}).catch(e=>{ delete bzPromoInfoCache[code]; throw e; });
  return bzPromoInfoCache[code]; }
const bzPromoText=j=>`${j.months} meses del plan ${esc(j.planName)} de regalo`;
const bzDmy=ms=>new Date(ms).toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'America/Argentina/Cordoba'});

/* Campo «¿Tenés un código?» (cerrado salvo que ya haya uno guardado) */
function bzPromoField(id){ const st=bzPromoGet();
  return `<details class="bz-promo" ${st?'open':''}><summary>¿Tenés un código?</summary>
    <div class="field" style="margin:8px 0 0"><label for="${id}">Código promocional</label><input class="input mono" id="${id}" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej.: MAPA2027" value="${esc(st?st.code:'')}">
    <span class="hint small" id="${id}-ok" aria-live="polite"></span><span class="err" role="alert"></span></div></details>`; }
/* Valida al salir del campo y muestra qué da el código */
function bzPromoBind(id,{onValid}={}){ const i=$('#'+id); if(!i) return;
  const ok=$('#'+id+'-ok'); let seq=0;
  const check=async()=>{ const v=i.value.trim(); fieldErr(i,''); if(ok) ok.textContent=''; if(!v){ bzPromoSet(''); return; }
    const n=++seq; try{ const j=await bzPromoInfo(v); if(n!==seq) return; if(ok){ ok.innerHTML=`${ic('check')} ${bzPromoText(j)}`; ok.style.color='var(--ok)'; } bzPromoSet(j.code,(bzPromoGet()||{}).via==='link'&&bzPromoGet().code===j.code?'link':'codigo'); onValid&&onValid(j); }
    catch(e){ if(n!==seq) return; fieldErr(i,e.message||'No pudimos revisar el código.'); } };
  i.onchange=check; i.onblur=check; if(i.value.trim()) check(); }

/* Registro: aviso del regalo si llegó por el link + campo de código */
(function(){
  if(typeof vRegistro!=='function') return;
  const _v=vRegistro; vRegistro=function(){ const st=bzPromoGet();
    let h=_v();
    // Quien llega con un regalo no viene invitado por nadie: el aviso «Brandazo es por invitación» lo confunde
    if(st) h=h.replace(/<div class="alert alert-info"[^>]*>(?:(?!<\/div><\/div>)[\s\S])*por invitación[\s\S]*?<\/div><\/div>/,'');
    if(st) h=h.replace('<form id="f" novalidate>',`<div class="alert alert-ok" id="bzpromo-banner" style="margin:0 0 16px">${ic('spark')}<div>Tenés un regalo con el código <b class="mono">${esc(st.code)}</b>. Creá tu cuenta y se aplica solo.</div></div><form id="f" novalidate>`);
    return h.replace('<button class="btn btn-primary btn-block">Crear cuenta</button>',bzPromoField('rpromo')+'<button class="btn btn-primary btn-block" style="margin-top:16px">Crear cuenta</button>'); };
  const _b=bRegistro; bRegistro=function(){ _b();
    bzPromoBind('rpromo',{onValid:j=>{ const b=$('#bzpromo-banner div'); if(b) b.innerHTML=`Tu regalo: <b>${bzPromoText(j)}</b> con el código <b class="mono">${esc(j.code)}</b>. Creá tu cuenta y se aplica solo.`; }});
    const f=$('#f'); if(!f) return; const h=f.onsubmit;
    f.onsubmit=e=>{ const i=$('#rpromo'); if(i){ const v=i.value.trim(); const st=bzPromoGet(); if(v) bzPromoSet(v,st&&st.code===v.toUpperCase()?st.via:'codigo'); else bzPromoSet(''); } return h&&h.call(f,e); }; };
})();

/* «Creá tu empresa» (primera empresa): el código va junto; si no sirve, la empresa se crea igual con la prueba */
let BZ_PROMO_MSG=null;
(function(){
  if(typeof window.cloudGate!=='function') return;
  const _g=window.cloudGate; window.cloudGate=function(){ const r=_g(); const nm=$('#cnn');
    if(r&&nm&&!$('#cpromo')){ const st=bzPromoGet(), p=$('.auth-form .inner > p');
      nm.closest('.field').insertAdjacentHTML('afterend',`<div style="width:100%;margin-bottom:12px">${bzPromoField('cpromo')}</div>`);
      const setTxt=j=>{ if(p) p.innerHTML=p.innerHTML.replace(/tenés <b>[^<]*<\/b>, sin tarjeta|tenés <b>14 días de prueba del plan Equipo<\/b>, sin tarjeta/,`tenés <b>${bzPromoText(j)}</b>, sin tarjeta`); };
      bzPromoBind('cpromo',{onValid:setTxt}); if(st) bzPromoInfo(st.code).then(setTxt).catch(()=>{}); }
    return r; };
  const _cp=cuentaPost; cuentaPost=async function(path,body,token){
    if(path==='empresa'&&body&&!body.code){ const i=$('#cpromo'), st=bzPromoGet(), v=i?i.value.trim():(st?st.code:'');
      if(v) body={...body,code:v,via:st&&st.code===v.toUpperCase()?st.via:'codigo'}; }
    const j=await _cp(path,body,token);
    if(path==='empresa'&&j){ if(j.promo){ bzPromoSet(''); BZ_PROMO_MSG={ok:true,j:j.promo}; } else if(j.promoError) BZ_PROMO_MSG={ok:false,msg:j.promoError}; }
    return j; };
  const _lc=loadCloud; loadCloud=async function(){ const r=await _lc.apply(this,arguments);
    if(BZ_PROMO_MSG){ const m=BZ_PROMO_MSG; BZ_PROMO_MSG=null; setTimeout(()=>bzPromoResult(m),300); }
    else bzPromoOffer();
    return r; };
})();
function bzPromoResult(m){
  if(m.ok) modal('¡Listo, tu regalo está activo!',`<p>Tu empresa tiene el plan <b>${esc(m.j.planName)}</b> sin costo hasta el <b>${bzDmy(m.j.endsAtMs)}</b>.</p><p class="small muted" style="margin-top:12px">Antes de esa fecha te avisamos para que elijas: pagar el plan o pasar al Gratis. No se borra nada.</p>`,`<button class="btn btn-primary" data-close>Empezar</button>`);
  else modal('No pudimos aplicar el código',`<p>${esc(m.msg)}</p><p class="small muted" style="margin-top:12px">Tu empresa quedó creada con la prueba gratis de 14 días. Si el código es correcto, cargalo en <b>Configuración › Plan</b>.</p>`,`<button class="btn" data-close>Cerrar</button><a class="btn btn-primary" href="#/app/config/plan" data-close>Ir a Plan</a>`);
}
/* Cuenta que ya existía y llegó por el link: ofrece aplicar el regalo a la empresa abierta (una vez por sesión) */
let BZ_PROMO_OFFERED=false;
function bzPromoOffer(){ const st=bzPromoGet(); if(!st||BZ_PROMO_OFFERED||!S.company||!S.company.cloud||!bzCan('empresa')) return;
  const p=bzPlan(); if(!p||p.promo||((p.status==='activo'||p.status==='cortesia')&&p.key!=='gratis')) return;
  BZ_PROMO_OFFERED=true;
  bzPromoInfo(st.code).then(j=>{ if($('#layer .modal')) return;
    modal('Tenés un regalo para usar',`<p>Con el código <b class="mono">${esc(j.code)}</b> tenés <b>${bzPromoText(j)}</b>.</p><p style="margin-top:8px">¿Lo aplicamos a <b>${esc(S.company.name)}</b>? Los ${j.months} meses corren desde hoy${p.status==='prueba'?' y reemplazan la prueba gratis':''}.</p>`,
      `<button class="btn" data-close id="bzpno">Más tarde</button><button class="btn btn-primary" id="bzpyes">Aplicar el regalo</button>`);
    $('#bzpyes').onclick=e=>bzPromoRedeem(st.code,e.currentTarget,null);
  }).catch(e=>{ if(/venció|no existe|no está disponible|todos los canjes/.test(e.message||'')) bzPromoSet(''); }); }
async function bzPromoRedeem(code,btn,input){
  btn.classList.add('is-loading'); btn.disabled=true;
  try{ const j=await cuentaPost('codigo',{tenantId:S.company.tid,code},await C.user.getIdToken());
    bzPromoSet(''); closeLayer(); await loadCloud(); bzPromoResult({ok:true,j}); }
  catch(e){ btn.classList.remove('is-loading'); btn.disabled=false;
    if(input) fieldErr(input,e.message||'No pudimos aplicar el código.'); else { closeLayer(); modal('No pudimos aplicar el código',`<p>${esc(e.message||'Probá de nuevo en unos minutos.')}</p>`,`<button class="btn" data-close>Cerrar</button>`); }
    if(/ya usó|ya tiene|otra empresa|venció/.test(e.message||'')) bzPromoSet(''); } }

/* Configuración › Plan: canje del código y, para la administración, aplicarlo a otra cuenta */
(function(){
  if(typeof cfgPlan!=='function') return;
  const _cp=cfgPlan; cfgPlan=function(){ const h=_cp(), p=bzPlan(); if(!p||!S.company||!S.company.cloud) return h;
    let box='';
    if(!p.promo&&bzCan('empresa')&&!((p.status==='activo'||p.status==='cortesia')&&p.key!=='gratis')){ const st=bzPromoGet();
      box+=`<section class="card" style="margin-bottom:24px" id="bzcode"><div class="card-head"><div><h3>¿Tenés un código?</h3><p class="small muted">Si te regalaron un plan, cargalo acá. Se aplica a ${esc(S.company.name)}.</p></div></div>
        <div class="bz-code-row"><div class="field" style="margin:0;flex:1;min-width:180px"><label for="pcode">Código promocional</label><input class="input mono" id="pcode" maxlength="30" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej.: MAPA2027" value="${esc(st?st.code:'')}"><span class="err" role="alert"></span></div>
        <button class="btn btn-primary" id="pcodeok">Aplicar código</button></div></section>`; }
    else if(p.promo) box+=`<p class="small muted" style="margin:-12px 0 24px">Origen: <b>${esc(p.promo.origin||p.promo.code)}</b> · código ${esc(p.promo.code)} canjeado el ${p.promo.redeemedAt&&p.promo.redeemedAt.toMillis?bzDmy(p.promo.redeemedAt.toMillis()):'—'}.</p>`;
    if(C.admin) box+=`<section class="card" style="margin-bottom:24px" id="bzadm"><div class="card-head"><div><h3>Aplicar un código a otra cuenta</h3><p class="small muted">Solo la administración de Brandazo. Buscá la cuenta por el email con el que se registró.</p></div><span class="badge">Administración</span></div>
      <div class="bz-code-row"><div class="field" style="margin:0;flex:2;min-width:200px"><label for="acmail">Email de la cuenta</label><input class="input" id="acmail" type="email" autocomplete="off" placeholder="nombre@ejemplo.com"><span class="err" role="alert"></span></div>
      <div class="field" style="margin:0;flex:1;min-width:140px"><label for="accode">Código</label><input class="input mono" id="accode" maxlength="30" autocomplete="off" value="MAPA2027"><span class="err" role="alert"></span></div>
      <button class="btn btn-primary" id="acok">Aplicar</button></div><div id="acres" aria-live="polite"></div></section>`;
    if(!box) return h;
    // Va después de la tarjeta «Plan actual»
    const i=h.indexOf('</section>'); return i<0?box+h:h.slice(0,i+10)+box+h.slice(i+10); };
  const _b=bConfig; bConfig=function(tab){ _b(tab); if(tab!=='plan') return;
    const ok=$('#pcodeok'), inp=$('#pcode');
    if(ok&&inp){ inp.onkeydown=e=>{ if(e.key==='Enter') ok.click(); };
      ok.onclick=e=>{ const v=inp.value.trim(); if(!fieldErr(inp,v?'':'Escribí el código')) return; bzPromoRedeem(v,e.currentTarget,inp); }; }
    const ab=$('#acok'); if(ab){ const run=async(tenantId)=>{ const em=$('#acmail'), cd=$('#accode'), out=$('#acres');
        let good=fieldErr(em,!emailOk(em.value.trim())?'Revisá el email':''); good=fieldErr(cd,cd.value.trim()?'':'Escribí el código')&&good; if(!good) return;
        ab.classList.add('is-loading'); ab.disabled=true; out.innerHTML='';
        try{ const j=await cuentaPost('codigo-admin',{email:em.value.trim(),code:cd.value.trim(),tenantId},await C.user.getIdToken());
          if(j.choose){ out.innerHTML=`<p class="small" style="margin-top:12px">Esa persona tiene varias empresas. Elegí a cuál aplicarlo:</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${j.choose.map(c=>`<button class="btn btn-sm" data-actid="${esc(c.tenantId)}">${esc(c.name)}</button>`).join('')}</div>`;
            $$('[data-actid]').forEach(b=>b.onclick=()=>run(b.dataset.actid)); }
          else { out.innerHTML=`<div class="alert alert-ok" style="margin-top:12px">${ic('check')}<div>Listo: <b>${esc(j.tenantName)}</b> tiene el plan ${esc(j.planName)} hasta el ${bzDmy(j.endsAtMs)} (origen: ${esc(j.origin)}).</div></div>`; em.value=''; } }
        catch(e){ out.innerHTML=`<div class="alert alert-err" style="margin-top:12px">${ic('alert')}<div>${esc(e.message||'No se pudo aplicar.')}</div></div>`; }
        ab.classList.remove('is-loading'); ab.disabled=false; };
      ab.onclick=()=>run(); }
  };
})();

/* Puede que la pantalla ya se haya dibujado antes de cargar este archivo (registro abierto desde el link): se vuelve a dibujar */
render();
