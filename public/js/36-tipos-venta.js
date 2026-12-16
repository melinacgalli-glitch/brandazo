/* =====================================================================
   CRM A MEDIDA · ETAPA 1: «Tipos de venta» y plantillas por rubro
   - Cada empresa define qué vende: M().saleTypes = [{id, name, form, unit, active}] (parte m_saleTypes:
     la cambian Dueño y Admin, como el resto de la configuración de la empresa).
   - Formas de cierre fijas (form): cot presupuesto con etapas · ped venta directa · srv servicio de pago único ·
     sus suscripción · ins inscripción con cupo. Son las que ya existen; no se crean registros nuevos ni se copian datos.
   - Mientras la empresa no guarda su lista, se muestra una sugerencia armada con lo que ya tiene (unidades,
     catálogo y ventas cargadas) y Ventas funciona como siempre. Los totales no dependen de esta lista:
     «Todo tipo de venta» sigue mostrando todas las operaciones.
   - Plantillas por rubro al crear la empresa (o desde Configuración → Ventas y CRM). «Vendo online» suma
     una venta directa en cualquier plantilla.
   - Las reservas de salas con horario son propias de Cafelito: no son un tipo de venta y no se suman.
   ===================================================================== */
const ST_FORMS={
  cot:{l:'Presupuesto con etapas',d:'Se cotiza, se sigue y se gana o se pierde (eventos, proyectos, trabajos a medida).',ic:'calendar',fn:()=>manForm(true),def:'Presupuestos'},
  ped:{l:'Venta directa',d:'Se vende y se cobra en el momento (productos, pedidos, tienda online).',ic:'dollar',fn:()=>manSaleForm(),def:'Ventas'},
  srv:{l:'Servicio de pago único',d:'Un servicio que se paga una vez (consultas, sesiones, asesorías).',ic:'check',fn:()=>svcSaleForm(),def:'Servicios'},
  sus:{l:'Suscripción',d:'Se cobra todos los meses (membresías, abonos, cuotas).',ic:'refresh',fn:()=>subForm(),def:'Suscripciones'},
  ins:{l:'Inscripción con cupo',d:'Inscripción a un curso o taller con lugares limitados.',ic:'book',fn:()=>enrForm(),def:'Cursos'}
};
const ST_TPL={
  gastronomia:{l:'Gastronomía',t:[['Eventos y catering','cot'],['Pedidos','ped']]},
  servicios:{l:'Servicios profesionales',t:[['Servicios','srv'],['Proyectos con presupuesto','cot'],['Abonos mensuales','sus']]},
  comercio:{l:'Comercio e industria',t:[['Ventas','ped'],['Presupuestos mayoristas','cot']]},
  educacion:{l:'Educación',t:[['Cursos y talleres','ins'],['Cuotas mensuales','sus']]},
  salud:{l:'Salud y bienestar',t:[['Sesiones y consultas','srv'],['Planes mensuales','sus']]},
  generica:{l:'Genérica',t:[['Ventas','ped'],['Presupuestos','cot']]}
};
const ST_ONLINE='Venta online';
const stId=()=>'st'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function stFromTpl(key,online){ const tp=ST_TPL[key]||ST_TPL.generica;
  const l=tp.t.map(([name,form])=>({id:stId(),name,form,unit:'',active:true}));
  if(online&&!l.some(t=>t.online)) l.push({id:stId(),name:ST_ONLINE,form:'ped',unit:'',active:true,online:true});
  return l; }
const stSaved=()=>Array.isArray(M().saleTypes)?M().saleTypes:null;
/* Sugerencia con lo que la empresa ya tiene: catálogo, cómo vende cada unidad y ventas cargadas */
function stSuggest(){ const m=M(), seen=new Map(), add=(form,unit)=>{ const k=form+'|'+(unit||''); if(!seen.has(k)) seen.set(k,{form,unit:unit||''}); };
  if(typeof EV!=='undefined') (EV.ops||[]).forEach(o=>add('cot',o.brand));
  if(typeof SH!=='undefined') (SH.orders||[]).forEach(o=>(typeof shUnits==='function'?shUnits(o):[{brand:o.brand}]).forEach(u=>add('ped',u.brand)));
  if(typeof SB!=='undefined') (SB.items||[]).forEach(o=>add('sus',o.brand));
  if(typeof EN!=='undefined') (EN.items||[]).forEach(o=>add('ins',o.brand));
  if(typeof SVC!=='undefined') (SVC.items||[]).forEach(o=>add('srv',o.brand));
  (m.plans||[]).forEach(p=>add('sus',p.brand)); (m.courses||[]).forEach(c=>add('ins',c.brand)); (m.services||[]).forEach(s=>add('srv',s.brand));
  const map={tienda:'ped',suscripcion:'sus',inscripcion:'ins'};
  S.brands.forEach(b=>{ if(b.sells&&map[b.sells]) add(map[b.sells],b.name); });
  const list=[...seen.values()], multi=S.brands.length>1||new Set(list.map(x=>x.unit)).size>1;
  const order=Object.keys(ST_FORMS);
  return list.sort((a,b)=>order.indexOf(a.form)-order.indexOf(b.form)||a.unit.localeCompare(b.unit))
    .map(x=>({id:'sug-'+x.form+'-'+x.unit,name:ST_FORMS[x.form].def+(multi&&x.unit?' · '+vnShort(x.unit):''),form:x.form,unit:x.unit,active:true})); }
/* Tipos que se usan en Ventas: los guardados (activos) o, mientras no haya lista, la sugerencia */
function stActive(){ const s=stSaved(); if(s) return s.filter(t=>t.active!==false&&ST_FORMS[t.form]);
  const g=stSuggest(); return g.length?g:Object.keys(ST_FORMS).map(f=>({id:'all-'+f,name:ST_FORMS[f].l,form:f,unit:'',active:true})); }
const stMatch=(t,o)=>t.form===o.kind&&(!t.unit||t.unit===o.unit);

/* ---------- Ventas: filtro «Tipo» y «Cargar venta» salen de la lista ---------- */
vnKindOpts=function(){ return [['','Todo tipo de venta'],...stActive().map(t=>['t:'+t.id,t.name])]; };
(function(){
  const _f=vnFilter;
  vnFilter=function(ops){ const k=VN.kind||''; if(!k) return _f(ops);
    const t=k.startsWith('t:')&&stActive().find(x=>'t:'+x.id===k);
    VN.kind=''; try{ const r=_f(ops); return t?r.filter(o=>stMatch(t,o)):(k.startsWith('t:')?r:r.filter(o=>o.kind===k)); } finally{ VN.kind=k; } };
  const _o=vnOps;
  vnOps=function(){ const l=_o(), ts=stActive(); l.forEach(o=>{ const t=ts.find(x=>stMatch(x,o)); if(t) o.tname=t.name; }); return l; };
  const _r=render;
  render=function(){ if(VN.kind&&VN.kind.startsWith('t:')&&S.company&&!stActive().some(t=>'t:'+t.id===VN.kind)) VN.kind='';
    stSeedPending(); return _r.apply(this,arguments); };
})();
vnNewSale=function(){ const ts=stActive();
  modal('Cargar venta',`<div style="display:grid;gap:8px">${ts.map((t,i)=>`<button class="btn" data-vnt="${i}" style="justify-content:flex-start;text-align:left">${ic(ST_FORMS[t.form].ic)} <span><b>${esc(t.name)}</b><span class="small muted" style="display:block">${ST_FORMS[t.form].l}${t.unit?' · '+esc(vnShort(t.unit)):''}</span></span></button>`).join('')}</div>
    ${bzCan('empresa')?`<p class="small muted" style="margin-top:12px">Los tipos de venta se cambian en <a href="#/app/config/ventas" data-close>Configuración → Ventas y CRM</a>.</p>`:''}`,`<button class="btn" data-close>Cancelar</button>`);
  $$('#layer [data-vnt]').forEach(b=>b.onclick=()=>{ const t=ts[+b.dataset.vnt]; closeLayer(); ST_FORMS[t.form].fn();
    if(t.unit) setTimeout(()=>{ const s=$$('#layer select').find(x=>[...x.options].some(o=>o.value===t.unit)&&x.value!==t.unit&&[...x.options].every(o=>!o.value||S.brands.some(b=>b.name===o.value)||o.value===t.unit)); if(s){ s.value=t.unit; s.dispatchEvent(new Event('change',{bubbles:true})); } },0); }); };

/* ---------- Configuración → Ventas y CRM ---------- */
(function(){
  const i=CFG.findIndex(c=>c[0]==='catalogo'); CFG.splice(i<0?CFG.length:i+1,0,['ventas','Ventas y CRM']);
  const _v=vConfig, _b=bConfig;
  vConfig=function(tab){ if(tab!=='ventas') return _v(tab);
    return `<div class="page-head"><div><nav class="breadcrumbs" aria-label="Ruta"><a href="#/app/config/empresa">Configuración</a>${ic('chevr')}<span>Ventas y CRM</span></nav><h1 style="margin-top:4px">Configuración</h1></div></div>
    <div class="tabs" role="tablist">${CFG.map(([k,l])=>`<a class="tab" role="tab" href="#/app/config/${k}" aria-selected="${k==='ventas'}">${l}</a>`).join('')}</div>${cfgVentas()}`; };
  bConfig=function(tab){ if(tab!=='ventas') return _b(tab); bVentasCfg(); };
})();
const ST_EDIT={list:null};
function stWork(){ if(ST_EDIT.tid!==(S.company&&(S.company.tid||S.company.name))) ST_EDIT.list=null;
  if(!ST_EDIT.list){ const s=stSaved(); ST_EDIT.list=s?s.map(t=>({...t})):stSuggest(); ST_EDIT.tid=S.company&&(S.company.tid||S.company.name); }
  return ST_EDIT.list; }
const stDirty=()=>ST_EDIT.list&&JSON.stringify(ST_EDIT.list)!==JSON.stringify(stSaved()||null);
function cfgVentas(){
  const p=typeof bzPlan==='function'?bzPlan():null;
  if(p&&p.lim&&!p.lim.ventas) return `<div class="card empty"><h3>Tu plan incluye Contactos</h3><p class="muted">Los tipos de venta y la planilla de Ventas están desde el plan Emprendé.</p><button class="btn btn-primary" id="stup">Ver planes</button></div>`;
  if(S.company&&S.company.cloud){ evListen(); shListen(); if(typeof lcListen==='function'){ lcListen(SB); lcListen(EN); if(typeof SVC!=='undefined') lcListen(SVC); } }
  const can=bzCan('empresa'), saved=!!stSaved(), l=stWork(), units=S.brands.map(b=>b.name), online=l.some(t=>t.online);
  const unitSel=(i,v)=>`<label class="sr" for="stu${i}">Unidad</label><select class="select sm" id="stu${i}" data-stu="${i}" ${can?'':'disabled'}><option value="">Todas las unidades</option>${units.map(u=>`<option value="${esc(u)}" ${u===v?'selected':''}>${esc(vnShort(u))}</option>`).join('')}${v&&!units.includes(v)?`<option value="${esc(v)}" selected>${esc(v)}</option>`:''}</select>`;
  const formSel=(i,v)=>`<label class="sr" for="stf${i}">Cómo se cierra</label><select class="select sm" id="stf${i}" data-stf="${i}" ${can?'':'disabled'}>${Object.entries(ST_FORMS).map(([k,f])=>`<option value="${k}" ${k===v?'selected':''}>${f.l}</option>`).join('')}</select>`;
  const rows=l.map((t,i)=>`<div class="settings-row st-row"><div class="st-name field" style="margin:0"><label class="sr" for="stn${i}">Nombre</label><input class="input" id="stn${i}" data-stn="${i}" maxlength="60" placeholder="Ej.: Eventos" value="${esc(t.name)}" ${can?'':'disabled'}><span class="err" role="alert"></span></div>
    <div class="st-form">${formSel(i,t.form)}</div><div class="st-unit">${unitSel(i,t.unit)}</div>
    <label class="switch st-act"><input type="checkbox" data-sta="${i}" ${t.active!==false?'checked':''} ${can?'':'disabled'}> Activo</label>
    ${can?`<button class="btn btn-sm btn-ghost" data-std="${i}" aria-label="Quitar ${esc(t.name)}">${ic('trash')}</button>`:''}</div>`).join('');
  return `<p class="muted" style="margin:0 0 16px;max-width:760px">Qué vende tu empresa y cómo se cierra cada venta. Estos tipos son las opciones de «Cargar venta» y del filtro «Tipo» en CRM → Ventas. Quitar o desactivar un tipo no borra ninguna venta ya cargada.</p>
    ${!saved?`<div class="card" style="margin-bottom:16px;border-left:4px solid var(--warn,#c80)"><b>Sugerencia armada con lo que ya tenés cargado.</b><p class="small muted" style="margin-top:4px">Revisala, cambiá lo que haga falta y tocá «Guardar». Hasta entonces, Ventas sigue funcionando como siempre.</p></div>`:''}
    ${can?'':'<p class="small muted" style="margin-bottom:12px">Solo el Dueño o un Admin pueden cambiar los tipos de venta.</p>'}
    <section class="card"><div class="vr-h" style="padding:0 0 8px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3>Tipos de venta</h3>${can?`<button class="btn btn-sm" id="sttpl">${ic('refresh')} Empezar desde una plantilla</button>`:''}</div>
      ${l.length?rows:'<p class="small muted">Todavía no hay tipos de venta. Agregá uno o elegí una plantilla.</p>'}
      ${can?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center"><button class="btn btn-sm" id="stadd">${ic('plus')} Agregar tipo de venta</button><label class="switch"><input type="checkbox" id="stonl" ${online?'checked':''}> Vendo online</label></div>`:''}
      <details style="margin-top:16px"><summary class="small">Qué significa cada forma de cierre</summary>${Object.values(ST_FORMS).map(f=>`<p class="small" style="margin-top:6px"><b>${f.l}:</b> <span class="muted">${f.d}</span></p>`).join('')}<p class="small muted" style="margin-top:6px">Las reservas de salas con horario no son un tipo de venta: no tienen precio y no se suman en Ventas.</p></details>
      ${can?`<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">${saved&&stDirty()?'<button class="btn" id="stcancel">Descartar cambios</button>':''}<button class="btn btn-primary" id="stsave" ${saved&&!stDirty()?'disabled':''}>${saved?'Guardar cambios':'Guardar esta configuración'}</button></div>`:''}
    </section>`;
}
function bVentasCfg(){
  const up=$('#stup'); if(up) up.onclick=()=>bzUpgrade('Los tipos de venta están desde el plan Emprendé.');
  const l=ST_EDIT.list; if(!l||!bzCan('empresa')) return;
  const re=()=>{ const y=window.scrollY; render(); window.scrollTo(0,y); };
  $$('[data-stn]').forEach(x=>x.oninput=()=>{ l[+x.dataset.stn].name=x.value; const sv=$('#stsave'); if(sv) sv.disabled=false; });
  $$('[data-stf]').forEach(x=>x.onchange=()=>{ l[+x.dataset.stf].form=x.value; re(); });
  $$('[data-stu]').forEach(x=>x.onchange=()=>{ l[+x.dataset.stu].unit=x.value; re(); });
  $$('[data-sta]').forEach(x=>x.onchange=()=>{ l[+x.dataset.sta].active=x.checked; re(); });
  $$('[data-std]').forEach(x=>x.onclick=()=>{ l.splice(+x.dataset.std,1); re(); });
  const add=$('#stadd'); if(add) add.onclick=()=>{ l.push({id:stId(),name:'',form:'ped',unit:'',active:true}); re(); setTimeout(()=>{ const n=$('#stn'+(l.length-1)); if(n) n.focus(); },0); };
  const onl=$('#stonl'); if(onl) onl.onchange=()=>{ if(onl.checked){ if(!l.some(t=>t.online)) l.push({id:stId(),name:ST_ONLINE,form:'ped',unit:'',active:true,online:true}); } else { const k=l.findIndex(t=>t.online); if(k>=0) l.splice(k,1); } re(); };
  const cc=$('#stcancel'); if(cc) cc.onclick=()=>{ ST_EDIT.list=null; re(); };
  const tp=$('#sttpl'); if(tp) tp.onclick=()=>{
    modal('Empezar desde una plantilla',`<p class="small muted" style="margin-bottom:12px">Reemplaza la lista de esta pantalla (no se guarda hasta que toques «Guardar»). No cambia ninguna venta cargada.</p>
      <div class="field"><label for="sttk">Rubro</label><select class="select" id="sttk">${Object.entries(ST_TPL).map(([k,t])=>`<option value="${k}">${t.l}</option>`).join('')}</select></div>
      <label class="switch"><input type="checkbox" id="stto" ${l.some(t=>t.online)?'checked':''}> Vendo online</label><div id="sttp" class="small muted" style="margin-top:12px"></div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="sttok">Usar esta plantilla</button>`);
    const prev=()=>{ $('#sttp').innerHTML='Queda: '+stFromTpl($('#sttk').value,$('#stto').checked).map(t=>`<b>${esc(t.name)}</b> (${ST_FORMS[t.form].l.toLowerCase()})`).join(', '); };
    $('#sttk').onchange=prev; $('#stto').onchange=prev; prev();
    $('#sttok').onclick=()=>{ ST_EDIT.list=stFromTpl($('#sttk').value,$('#stto').checked); closeLayer(); re(); }; };
  const sv=$('#stsave'); if(sv) sv.onclick=()=>{
    $$('[data-stn]').forEach(x=>{ l[+x.dataset.stn].name=x.value.trim(); });
    let bad=false; $$('[data-stn]').forEach(x=>{ const i=+x.dataset.stn, v=l[i].name; if(!fieldErr(x,!v?'Escribí un nombre':l.some((t,j)=>j!==i&&t.name.toLowerCase()===v.toLowerCase())?'Ya hay un tipo con ese nombre':'')) bad=true; });
    if(bad){ toast('Revisá los nombres marcados'); return; }
    M().saleTypes=l.map(t=>({id:String(t.id).startsWith('sug-')||String(t.id).startsWith('all-')?stId():t.id,name:t.name,form:t.form,unit:t.unit||'',active:t.active!==false,...(t.online?{online:true}:{})}));
    ST_EDIT.list=null; if(typeof logAct==='function') logAct('Actualizaste los tipos de venta'); re(); toast('Tipos de venta guardados'); };
}

/* ---------- Plantilla al crear la empresa ---------- */
let ST_PENDING=null;
const stTplFields=()=>`<div class="field" style="width:100%;margin-bottom:8px"><label for="sttpl0">Rubro</label><select class="select" id="sttpl0">${Object.entries(ST_TPL).map(([k,t])=>`<option value="${k}" ${k==='generica'?'selected':''}>${t.l}</option>`).join('')}</select><span class="hint small muted">Arma los tipos de venta iniciales. Después los podés cambiar.</span></div>
  <label class="switch" style="margin-bottom:12px"><input type="checkbox" id="stonl0"> Vendo online</label>`;
function stCapture(name){ const s=$('#sttpl0'); if(!s) return; ST_PENDING={name:String(name||'').trim(),key:s.value,online:!!($('#stonl0')||{}).checked,at:Date.now()}; }
/* Se aplica a la empresa recién creada (mismo nombre, sin tipos guardados, sin unidades), dentro de los 5 minutos */
function stSeedPending(){ const p=ST_PENDING, c=S.company; if(!p||!c) return;
  if(Date.now()-p.at>3e5){ ST_PENDING=null; return; }
  if(c.name!==p.name) return;
  if(c.cloud&&typeof bzCan==='function'&&!bzCan('empresa')) return;
  ST_PENDING=null; if(stSaved()||S.brands.length) return;
  M().saleTypes=stFromTpl(p.key,p.online);
  if(!c.industry){ c.industry=(ST_TPL[p.key]||{}).l||''; }
  if(typeof persist==='function') setTimeout(persist,0); }
(function(){
  const _cp=cuentaPost;
  cuentaPost=function(path,body,token){ if(path==='empresa'&&ST_PENDING&&body&&!body.industry) body={...body,industry:(ST_TPL[ST_PENDING.key]||{}).l||''}; return _cp(path,body,token); };
  const _cm=companyModal;
  companyModal=function(){ _cm(); const nc=$('#nc'), ok=$('#ok'); if(!nc||!ok) return;
    nc.closest('.field').insertAdjacentHTML('afterend',stTplFields());
    const h=ok.onclick; ok.onclick=function(e){ stCapture(nc.value); return h&&h.call(ok,e); }; };
  const _bc=bindCloudScreen;
  bindCloudScreen=function(){ const inp=$('#cnn'), nw=$('#cnew');
    if(inp&&nw&&!$('#sttpl0')){ inp.closest('.field').insertAdjacentHTML('afterend',stTplFields()); }
    _bc(); if(inp&&nw){ const h=nw.onclick; nw.onclick=function(e){ stCapture(inp.value); return h&&h.call(nw,e); }; } };
})();
