/* =====================================================================
   CAMPAÑAS · FASE 1 (v1.24.0)
   Entrega A · Destrabar
   - «Nueva campaña» y «Editar» usan el mismo formulario. Desde el selector de unidad se puede crear una
     unidad nueva sin salir (respeta el plan y el rol).
   - Editar, duplicar y borrar campañas. Borrar desvincula contenidos, funnels y objetivos; no borra ventas.
   - Fuera lo simulado: gráfico con números al azar, «Sincronizada con Meta Ads», «actualizado hace 1 h»
     y la exportación de mentira. Exportar descarga un CSV real (se abre en Excel).
   - El estado (Programada / Activa / Finalizada) sale de las fechas; Pausada y Borrador se respetan.
   Entrega B · Resultados reales
   - Origen: Meta Ads, Google Ads, otra plataforma u orgánica (c.source, c.sourceName).
   - c.results = [{id, from, to, spendMinor (centavos, en pesos), currency, origMinor, rate, reach, impr,
     clicks, conv, convLabel, valueMinor, origin:'manual'|'csv', file, by, at}].
     c.spent (pesos) y c.m se recalculan desde c.results para que todo lo que ya los usa siga andando.
   - Carga a mano por período e importación del CSV de Ads Manager o Google Ads, con vista previa,
     emparejado por nombre o código de seguimiento, y sin duplicar: el mismo período reemplaza.
   - Generador de parámetros para «Parámetros de URL» (Meta) y «Sufijo de URL final» (Google).
   Entrega C · Anuncios y medición
   - c.ads = [{id, name, format, text, title, desc, button, url, contentId, media:[{n,t,url,path,...}]}]
     con vista previa de feed, historia o búsqueda de Google. Puede usar un posteo existente de Contenidos.
   - Píxel de Meta y etiqueta de Google por unidad (S.brands[i].pixelMeta / googleTag); la campaña avisa si faltan.
   - Comprobado (ventas cobradas con su código) separado de lo que informa la plataforma (estimado).
   ===================================================================== */
const CF_SRC={meta:'Meta Ads',google:'Google Ads',otra:'Otra plataforma',organica:'Orgánica'};
const CF_OBJ=['Ventas','Leads','Registros','Alcance','Tráfico','Interacción','Mensajes'];
const CF_CONV=['Registros','Compras','Clientes potenciales','Mensajes','Clics en el enlace','Visitas a la página','Reproducciones','Otro'];
const CF_BTN=['Más información','Registrarte','Comprar','Enviar mensaje','Reservar','Descargar','Contactarnos','Ver más'];
const CF_FMT_META=['Imagen','Video','Carrusel','Historia'];
const cfNum=v=>v==null||v===''?null:+v;
const cfPeso=minor=>minor==null?'Sin datos':evMoney(minor);
const cfToday=()=>iso(new Date());
const cfRange=(a,b)=>a===b?fdate(a):`${fdate(a)} → ${fdate(b)}`;
const cfYear=s=>s?s.slice(0,4):'';
const cfDateFull=s=>{ if(!s) return ''; const d=parse(s); return `${d.getDate()}/${d.getMonth()+1}/${d.getFullYear()}`; };
function cfSource(c){ if(c.source) return c.source; if(c.type==='Orgánica') return 'organica'; const ch=c.channels||[]; return ch.includes('Google Ads')?'google':ch.includes('Meta Ads')||ch.some(x=>['Instagram','Facebook'].includes(x))?'meta':'otra'; }
const cfSrcName=c=>{ const s=cfSource(c); return s==='otra'&&c.sourceName?c.sourceName:CF_SRC[s]; };
const cfPaid=c=>c.type!=='Orgánica'&&cfSource(c)!=='organica';
/* Si llegó un cambio de otra persona mientras el formulario estaba abierto, se guarda sobre la versión vigente */
const cfLive=c=>c&&M().campaigns.find(x=>x.id===c.id)||c;
const cfCanEdit=()=>!(typeof bzRoCap==='function'&&bzRoCap());

/* ---------- Recalcular inversión y resultados desde las cargas ---------- */
function campRecalc(c){
  const r=c.results||[]; if(!r.length) return c;
  const sum=k=>r.reduce((a,x)=>a+(+x[k]||0),0);
  c.spent=Math.round(sum('spendMinor'))/100;
  c.m={reach:sum('reach'),impr:sum('impr'),clicks:sum('clicks'),conv:sum('conv'),revenue:Math.round(sum('valueMinor'))/100};
  return c;
}
/* Estado por fechas (Pausada y Borrador se respetan) */
function campAutoStatus(c){
  if(!['Activa','Programada','Finalizada'].includes(c.status)) return false;
  const t=cfToday(), s=c.end&&c.end<t?'Finalizada':c.start&&c.start>t?'Programada':'Activa';
  if(s!==c.status){ c.status=s; return true; } return false;
}
/* Unidad: crear desde un formulario (respeta rol y plan) */
const cfCanAddUnit=()=>!(S.company&&S.company.cloud&&typeof bzCan==='function'&&!bzCan('empresa'));
function cfAddUnit(name){
  if(typeof bzPlan==='function'&&typeof bzUsage==='function'){ try{ const p=bzPlan(), L=p&&p.lim; if(L&&bzUsage().units+1>L.units) return `Tu plan permite ${bzN(L.units)} unidad${L.units>1?'es':''} de negocio. Podés pasar a un plan más grande en Configuración → Plan.`; }catch(e){} }
  if(S.brands.some(b=>b.name.toLowerCase()===name.toLowerCase())) return 'Ya hay una unidad con ese nombre';
  S.brands.push({name,color:COLORS[S.brands.length%COLORS.length]}); logAct(`Creaste la unidad de negocio ${name}`); return '';
}

/* ---------- Formulario de campaña: crear y editar ---------- */
function campForm(c){
  const edit=!!c, src=c||{};
  if(!edit&&!S.brands.length&&!cfCanAddUnit()) return toast('Primero hay que crear una unidad de negocio: pedíselo al Dueño o a un Admin');
  let step=0, newUnit=!S.brands.length;
  const d={name:src.name||'',brand:src.brand||((curBrand()||S.brands[0]||{}).name||''),objective:src.objective||'Ventas',start:src.start||iso(NOW),end:src.end||iso(addDays(NOW,30)),
    source:edit?cfSource(src):'meta',sourceName:src.sourceName||'',type:src.type||'Paga',budget:src.budget?String(src.budget):'',audience:src.audience&&src.audience!=='Sin definir'?src.audience:'',
    channels:(src.channels||['Instagram']).slice(),segment:src.segment&&src.segment!=='General'?src.segment:'',personas:(src.personas||[]).slice(),funnel:'',fmode:'qty',fval:'',objectiveId:src.objectiveId||''};
  const steps=['Datos','Origen y presupuesto','Audiencia y canales'];
  const unitSel=()=>`<div class="field"><label for="wb">Unidad de negocio</label><select class="select" id="wb">${S.brands.map(b=>`<option ${b.name===d.brand&&!newUnit?'selected':''}>${esc(b.name)}</option>`).join('')}${cfCanAddUnit()?`<option value="__new" ${newUnit?'selected':''}>+ Nueva unidad de negocio…</option>`:''}</select>${!cfCanAddUnit()?'<span class="hint">Para sumar otra unidad, pedíselo al Dueño o a un Admin.</span>':''}<span class="err" role="alert"></span></div>`;
  const newUnitBox=()=>newUnit?`<div class="cf-newunit card"><div class="field" style="margin:0"><label for="wnu">Nombre de la unidad nueva</label><div class="cf-inline"><input class="input" id="wnu" maxlength="60" placeholder="Ej.: Estudio Lunar"><button type="button" class="btn btn-primary" id="wnuok">Crear unidad</button></div><span class="hint">Una marca o línea de negocio de esta empresa. Después la podés editar en Configuración.</span><span class="err" role="alert"></span></div></div>`:'';
  const draw=()=>{ modal(`${edit?'Editar campaña':'Nueva campaña'} · ${steps[step]}`,`<div class="stepper">${steps.map((_,i)=>`<span class="${i<=step?'on':''}"></span>`).join('')}</div>${
   step===0?`${!edit?`<div class="cf-imphint small">${ic('upload')}<span>¿Ya la tenés en Meta o Google?</span><button type="button" class="btn btn-ghost btn-sm" id="wimp">Importala desde el archivo</button></div>`:''}${F('wn','Nombre',`value="${esc(d.name)}" maxlength="120" placeholder="Ej.: Lanzamiento · Google búsqueda"`)}<div class="form-grid">${unitSel()}<div class="field"><label for="wo">Objetivo de la campaña</label><select class="select" id="wo">${CF_OBJ.concat(CF_OBJ.includes(d.objective)?[]:[d.objective]).map(o=>`<option ${o===d.objective?'selected':''}>${esc(o)}</option>`).join('')}</select></div></div>${newUnitBox()}
     <div class="form-grid">${F('ws','Inicio',`type="date" value="${d.start}"`)}${F('we','Fin',`type="date" value="${d.end}"`)}</div>${F('wg','Producto o segmento',`value="${esc(d.segment)}" maxlength="80" placeholder="Ej.: Plan Equipo"`)}${newUnit?'':edCampObjField(d)}`
   :step===1?`<div class="field"><span class="label">¿Dónde corre?</span><div class="choice-grid cf-src">${Object.entries(CF_SRC).map(([k,l])=>`<button type="button" class="choice" data-src="${k}" aria-pressed="${d.source===k}"><b>${l}</b></button>`).join('')}</div></div>
     ${d.source==='otra'?F('wsn','Nombre de la plataforma',`value="${esc(d.sourceName)}" maxlength="40" placeholder="Ej.: TikTok Ads, LinkedIn Ads"`):''}
     ${d.source==='organica'?'<p class="small muted">Sin inversión publicitaria. Vas a medir alcance, interacciones y, sobre todo, las ventas que llegan con su código de seguimiento.</p>'
      :`<div class="field"><span class="label">Tipo</span><div class="choice-grid">${['Paga','Orgánica + paga'].map(t=>`<button type="button" class="choice" data-ty="${t}" aria-pressed="${d.type===t}"><b>${t}</b></button>`).join('')}</div></div>${F('wbu','Presupuesto total (ARS)',`type="number" min="0" step="1" inputmode="numeric" value="${esc(d.budget)}" placeholder="Ej.: 300000"`,'Lo que pensás invertir en toda la campaña. La inversión real la cargás después, a mano o con el archivo de la plataforma.')}`}`
   :`<div class="field"><label for="wa">Audiencia</label><textarea class="input" id="wa" rows="2" maxlength="400" placeholder="Ej.: Dueñas de negocios · Argentina · 28–50">${esc(d.audience)}</textarea></div>${(()=>{ const ps=M().personas.filter(p=>pNorm(p).brands.includes(d.brand)); return `<div class="field"><span class="label">Buyer personas</span>${ps.length?`<div style="display:flex;gap:12px;flex-wrap:wrap" id="wps">${ps.map(p=>`<label class="check"><input type="checkbox" value="${p.id}" ${d.personas.includes(p.id)?'checked':''}> ${esc(p.name)}</label>`).join('')}</div>`:`<span class="small muted">No hay buyer personas de ${esc(d.brand)}. Podés crearlas en Estrategia → Buyer personas.</span>`}</div>`; })()}${edit?'<p class="small muted">El funnel de la campaña se cambia desde Estrategia → Funnel de conversión.</p>':fWizField(d)}
     <div class="field" id="wch"><span class="label">Canales</span><div style="display:flex;gap:12px;flex-wrap:wrap">${CHANNELS.concat(['Meta Ads','Google Ads']).map(ch=>`<label class="check"><input type="checkbox" value="${ch}" ${d.channels.includes(ch)?'checked':''}> ${ch}</label>`).join('')}</div><span class="err" role="alert"></span></div>`
  }`,`${step?'<button class="btn" id="back">Volver</button>':'<button class="btn" data-close>Cancelar</button>'}<button class="btn btn-primary" id="ok">${step<2?'Continuar':edit?'Guardar cambios':'Crear campaña'}</button>`);
   $$('#layer [data-src]').forEach(b=>b.onclick=()=>{ save(); d.source=b.dataset.src; if(d.source==='organica') d.type='Orgánica'; else if(d.type==='Orgánica') d.type='Paga';
     if(d.source==='google'&&!d.channels.includes('Google Ads')) d.channels.push('Google Ads'); if(d.source==='meta'&&!d.channels.includes('Meta Ads')) d.channels.push('Meta Ads'); draw(); });
   $$('#layer [data-ty]').forEach(b=>b.onclick=()=>{ save(); d.type=b.dataset.ty; draw(); });
   $$('#layer #wf,#layer #wfm').forEach(x=>x.onchange=()=>{save();draw();});
   const wb=$('#wb'); if(wb) wb.onchange=()=>{ save(); newUnit=wb.value==='__new'; if(!newUnit&&d.brand!==wb.value){ d.brand=wb.value; d.personas=[]; d.funnel=''; d.objectiveId=''; } draw(); if(newUnit) setTimeout(()=>$('#wnu')&&$('#wnu').focus(),40); };
   const nu=$('#wnuok'); if(nu){ const mk=()=>{ const i=$('#wnu'), v=i.value.trim(); if(!fieldErr(i,!v?'Escribí el nombre de la unidad':'')) return; const err=cfAddUnit(v); if(err) return fieldErr(i,err);
       save(); d.brand=v; d.personas=[]; d.funnel=''; d.objectiveId=''; newUnit=false; draw(); toast(`Unidad ${v} creada`); };
     nu.onclick=mk; $('#wnu').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); mk(); } }; }
   const wi=$('#wimp'); if(wi) wi.onclick=()=>{ layerDirty=false; closeLayer(); campImport(null); };
   const back=$('#back'); if(back) back.onclick=()=>{save();step--;draw()};
   $('#ok').onclick=()=>{ if(!save(true)) return; if(step<2){step++;draw();return;} finish(); };
   layerDirty=true; };
  const save=(validate)=>{
    if(step===0){ const n=$('#wn'); d.name=n.value.trim(); if($('#wobj')) d.objectiveId=$('#wobj').value; d.objective=$('#wo').value; d.start=$('#ws').value; d.end=$('#we').value; d.segment=$('#wg').value.trim();
      if(validate){ let ok=fieldErr(n,!d.name?'Poné un nombre a la campaña':M().campaigns.some(x=>x!==c&&x.name.trim().toLowerCase()===d.name.toLowerCase()&&x.brand===d.brand)?'Ya hay una campaña con ese nombre en esta unidad':'');
        if(newUnit||!d.brand){ ok=fieldErr($('#wb'),'Creá la unidad nueva o elegí una de la lista')&&ok; }
        ok=fieldErr($('#ws'),!d.start?'Poné la fecha de inicio':'')&&ok; ok=fieldErr($('#we'),!d.end?'Poné la fecha de fin':d.end<d.start?'La fecha de fin es anterior al inicio':'')&&ok;
        if($('#wobj')&&$('#wobj').tagName==='SELECT'&&$('#wobj').options.length>1) ok=fieldErr($('#wobj'),!$('#wobj').value?'Elegí qué objetivo persigue esta campaña: así se ve cómo aporta a las ventas':'')&&ok; return ok; } }
    if(step===1){ const sn=$('#wsn'); if(sn) d.sourceName=sn.value.trim(); const b=$('#wbu'); if(b) d.budget=b.value;
      if(validate){ let ok=true; if(sn) ok=fieldErr(sn,!d.sourceName?'Escribí en qué plataforma corre':'')&&ok; if(b) ok=fieldErr(b,b.value!==''&&!(+b.value>=0)?'Revisá el presupuesto':'')&&ok; return ok; } }
    if(step===2){ d.audience=$('#wa').value.trim(); d.personas=$$('#wps input:checked').map(i=>i.value); d.channels=$$('#wch input:checked').map(i=>i.value); const okF=edit?true:fWizSave(d,validate);
      if(validate) return fieldErr($('#wch input'),!d.channels.length?'Elegí al menos un canal':'')&&okF; }
    return true; };
  const finish=()=>{ if(edit) c=cfLive(c);
    const paid=d.source!=='organica', fields={name:d.name,brand:d.brand,objective:d.objective,start:d.start,end:d.end,source:d.source,sourceName:d.source==='otra'?d.sourceName:'',type:paid?(d.type==='Orgánica'?'Paga':d.type):'Orgánica',
      budget:paid?Math.round(+d.budget||0):0,audience:d.audience||'Sin definir',channels:d.channels,personas:d.personas.slice(),objectiveId:d.objectiveId||'',segment:d.segment||'General'};
    if(edit){ const brandChanged=c.brand!==fields.brand; Object.assign(c,fields); if(brandChanged){ M().contents.filter(x=>x.campaign===c.id&&x.brand!==c.brand).forEach(x=>{ x.campaign=null; }); }
      if(['Activa','Programada','Finalizada'].includes(c.status)) campAutoStatus(c); logAct(`Editaste la campaña ${c.name}`); layerDirty=false; closeLayer(); render(); toast('Campaña guardada'); return; }
    const nc={id:uid(),...fields,spent:0,status:parse(d.start)>NOW?'Programada':'Activa',m:{reach:0,impr:0,clicks:0,conv:0,revenue:0},results:[],ads:[]};
    campAutoStatus(nc); M().campaigns.unshift(nc); campCode(nc); fWizLink(nc,d); logAct(`Creaste la campaña ${nc.name}`); layerDirty=false; closeLayer(); go('#/app/campanas/'+nc.id); toast('Campaña creada'); };
  draw();
}
campWizard=function(){ return campForm(null); };

/* ---------- Duplicar y borrar ---------- */
function campDuplicate(c){
  const copy=JSON.parse(JSON.stringify(c)); copy.id=uid(); delete copy.utm; delete copy.objInferred;
  let n=`${c.name} (copia)`, k=2; while(M().campaigns.some(x=>x.name===n)) n=`${c.name} (copia ${k++})`;
  Object.assign(copy,{name:n,status:'Borrador',spent:0,results:[],m:{reach:0,impr:0,clicks:0,conv:0,revenue:0}});
  (copy.ads||[]).forEach(a=>{ a.id=uid(); });
  M().campaigns.unshift(copy); campCode(copy); logAct(`Duplicaste la campaña ${c.name}`); go('#/app/campanas/'+copy.id); toast('Campaña duplicada como borrador. Revisá las fechas y activala cuando esté lista.');
}
function campDelete(c){
  const m=M(), conts=m.contents.filter(x=>x.campaign===c.id).length;
  modal('Borrar campaña',`<p>Vas a borrar <b>${esc(c.name)}</b>.</p><ul class="small muted" style="margin:12px 0 0 18px;display:grid;gap:6px"><li>${conts?`${conts} contenido${conts>1?'s':''} quedan sin campaña (no se borran).`:'No tiene contenidos asociados.'}</li><li>Se borran sus cargas de resultados y anuncios.</li><li>Las ventas, pedidos y contactos no se tocan.</li></ul>`,
    `<button class="btn" data-close>Cancelar</button><button class="btn btn-danger" id="delok">Borrar campaña</button>`);
  $('#delok').onclick=()=>{ cfRemove(cfLive(c)); closeLayer(); go('#/app/campanas'); toast('Campaña borrada'); };
}
function cfRemove(c){ const m=M(); m.contents.forEach(x=>{ if(x.campaign===c.id) x.campaign=null; });
  (m.funnels||[]).forEach(f=>{ if(Array.isArray(f.campaigns)) f.campaigns=f.campaigns.filter(l=>l.id!==c.id); });
  (m.objectives||[]).forEach(o=>{ if(Array.isArray(o.links)) o.links=o.links.filter(x=>x!==c.id); });
  const i=m.campaigns.findIndex(x=>x.id===c.id); if(i>=0) m.campaigns.splice(i,1); campSel.delete(c.id); logAct(`Borraste la campaña ${c.name}`); }
/* Borrar varias desde el listado */
function campDeleteMany(ids){
  const m=M(), list=ids.map(id=>m.campaigns.find(c=>c.id===id)).filter(Boolean); if(!list.length) return;
  const conts=m.contents.filter(x=>list.some(c=>c.id===x.campaign)).length;
  modal(list.length===1?'Borrar campaña':`Borrar ${list.length} campañas`,`<p>Vas a borrar:</p><ul style="margin:8px 0 0 18px;display:grid;gap:4px">${list.map(c=>`<li><b>${esc(c.name)}</b> <span class="small muted">· ${esc(c.brand)}</span></li>`).join('')}</ul>
    <ul class="small muted" style="margin:12px 0 0 18px;display:grid;gap:6px"><li>${conts?`${conts} contenido${conts>1?'s':''} quedan sin campaña (no se borran).`:'No tienen contenidos asociados.'}</li><li>Se borran sus cargas de resultados y anuncios.</li><li>Las ventas, pedidos y contactos no se tocan.</li></ul>`,
    `<button class="btn" data-close>Cancelar</button><button class="btn btn-danger" id="delmok">Borrar ${list.length===1?'campaña':list.length+' campañas'}</button>`);
  $('#delmok').onclick=()=>{ list.forEach(c=>cfRemove(cfLive(c))); closeLayer(); render(); toast(list.length===1?'Campaña borrada':`${list.length} campañas borradas`); };
}

/* ---------- Comprobado: ventas cobradas que llegaron con el código ---------- */
function campProven(c){
  const cloud=S.company&&S.company.cloud; if(!cloud) return null;
  const mode=typeof unitSells==='function'?unitSells(c.brand):'crm';
  try{
    if(mode==='tienda'){ if(!(typeof SH==='object'&&SH.loaded)) return null; const list=SH.orders.filter(o=>{ const x=orderCampaign(o); return x&&x.id===c.id; }); const st=shStats(list); return {n:st.n,minor:st.total,what:'pedidos pagados'}; }
    if(mode==='suscripcion'||mode==='inscripcion'){ const L=mode==='suscripcion'?SB:EN; if(!(typeof lcReady==='function'&&lcReady(L))) return null; const code=campCode(c).toLowerCase(), list=L.items.filter(x=>(x.utmCampaign||'')===code);
      if(mode==='suscripcion'){ const act=list.filter(x=>x.status==='active'); return {n:list.length,minor:act.reduce((a,x)=>a+(x.priceMinor||0),0),what:'suscripciones (ingreso mensual de las activas)'}; }
      const ok=list.filter(x=>x.status==='paid'); return {n:ok.length,minor:ok.reduce((a,x)=>a+(x.amountMinor||0),0),what:'inscripciones pagadas'}; }
    if(!(typeof EV==='object'&&EV.loaded&&EV.tid===S.company.tid)) return null;
    const won=EV.ops.filter(o=>{ const k=oppCampaign(o); return k&&k.id===c.id&&o.stage==='ganada'; });
    return {n:won.length,minor:won.reduce((a,o)=>a+oppAmount(o),0),what:'ventas ganadas'};
  }catch(e){ return null; }
}

/* ---------- Detalle de la campaña ---------- */
const cfStat=(l,v,dd,cls='')=>`<div class="stat ${cls}"><div class="l">${l}</div><div class="v">${v}</div>${dd?`<div class="d">${dd}</div>`:''}</div>`;
function cfResultsTable(c){ const h=cfResultsBlock.rows; return h?`<section class="card span-12" id="cfhist"><div class="card-head"><h3>Cargas de resultados</h3><span class="small muted">Cada carga es un período. Si cargás o importás el mismo período, reemplaza la anterior.</span></div>${h}</section>`:''; }
function cfResultsBlock(c){
  const r=(c.results||[]).slice().sort((a,b)=>a.from.localeCompare(b.from)), paid=cfPaid(c), canE=cfCanEdit();
  const daily=r.length&&r.every(x=>x.from===x.to);
  const chart=r.length&&r.some(x=>x.spendMinor)?barChart(r.map(x=>(x.spendMinor||0)/100),{fmt:v=>v>=1e6?'$'+(v/1e6).toLocaleString('es-AR',{maximumFractionDigits:1})+'M':v>=1e3?'$'+Math.round(v/1e3)+'k':'$'+Math.round(v),labels:r.map((x,i)=>r.length<=8||i%Math.ceil(r.length/8)===0?fdate(x.from):'')})
    :`<div class="empty"><p class="small muted">${paid?(c.status==='Programada'?`La campaña empieza el ${fdate(c.start)}. `:'')+'Todavía no cargaste la inversión. Cargala a mano o subí el archivo que exportás de '+esc(cfSrcName(c))+'.':'Campaña orgánica: sin inversión publicitaria.'}</p></div>`;
  const rows=r.length?`<div class="table-wrap" style="margin-top:16px"><table class="t"><thead><tr><th>Período</th><th class="hide-m">Origen</th><th class="num">Inversión</th><th class="num hide-m">Alcance</th><th class="num hide-m">Impr.</th><th class="num">Clics</th><th class="num">Resultados</th>${canE?'<th><span class="sr">Acciones</span></th>':''}</tr></thead><tbody>${r.slice().reverse().map(x=>`<tr><td class="small"><b>${cfRange(x.from,x.to)}</b> <span class="muted">${cfYear(x.to)}</span></td><td class="hide-m small">${x.origin==='csv'?`Archivo${x.file?` <span class="muted">· ${esc(x.file)}</span>`:''}`:'A mano'}<div class="small muted">${esc(x.by||'')}</div></td>
     <td class="num">${evMoney(x.spendMinor||0)}${x.currency&&x.currency!=='ARS'?`<div class="small muted">${esc(x.currency)} ${((x.origMinor||0)/100).toLocaleString('es-AR',{maximumFractionDigits:2})} · TC ${num(x.rate)}</div>`:''}</td><td class="num hide-m">${x.reach!=null?num(x.reach):'—'}</td><td class="num hide-m">${x.impr!=null?num(x.impr):'—'}</td><td class="num">${x.clicks!=null?num(x.clicks):'—'}</td><td class="num">${x.conv!=null?num(x.conv):'—'}${x.convLabel?`<div class="small muted">${esc(x.convLabel)}</div>`:''}</td>
     ${canE?`<td class="cf-acts"><button class="btn btn-sm btn-ghost" data-resedit="${x.id}" aria-label="Editar carga del ${cfRange(x.from,x.to)}">${ic('edit')}</button><button class="btn btn-sm btn-ghost" data-resdel="${x.id}" aria-label="Borrar carga del ${cfRange(x.from,x.to)}">${ic('trash')}</button></td>`:''}</tr>`).join('')}</tbody></table></div>`:'';
  cfResultsBlock.rows=rows.replace('style="margin-top:16px"','');
  return `<section class="card span-8" id="cfres"><div class="card-head"><div><h3>${daily||!r.length?'Inversión por día':'Inversión por período'}</h3><span class="small muted">${r.length?`${r.length} carga${r.length>1?'s':''} · fuente: ${esc(cfSrcName(c))} (${[...new Set(r.map(x=>x.origin==='csv'?'archivo':'a mano'))].join(' y ')})`:'Fuente: '+esc(cfSrcName(c))}</span></div>
    ${paid?`<div class="cf-head-acts"><button class="btn btn-sm" id="resimp">${ic('upload')} Importar archivo</button><button class="btn btn-sm btn-primary" id="resadd">${ic('plus')} Cargar resultados</button></div>`:`<button class="btn btn-sm" id="resadd">${ic('plus')} Cargar resultados</button>`}</div>${chart}</section>`;
}
function cfTrackingBlock(c){
  const code=esc(campCode(c)), s=cfSource(c);
  const meta=`utm_source=meta&utm_medium=paid_social&utm_campaign=${campCode(c)}&utm_content={{ad.name}}&utm_term={{adset.name}}`;
  const goog=`utm_source=google&utm_medium=cpc&utm_campaign=${campCode(c)}&utm_content={creative}&utm_term={keyword}`;
  const box=(id,title,where,val,on)=>`<div class="cf-param ${on?'on':''}"><div class="small"><b>${title}</b> <span class="muted">· pegalo en ${where}</span></div><div class="cf-inline"><input class="input mono" id="${id}" readonly value="${esc(val)}" aria-label="${title}"><button type="button" class="btn" data-cfcopy="${id}" data-ro-ok>${ic('copy')} Copiar</button></div></div>`;
  return `<section class="card span-12"><div class="card-head"><div><h3>Seguimiento en los anuncios</h3><span class="small muted">Código de la campaña: <b class="mono">${code}</b>. Así cada registro o venta que llega por un anuncio queda atado a esta campaña. Sirve igual si pautás un posteo ya publicado: en Meta, con «Usar publicación existente», el campo «Parámetros de URL» sigue estando en el anuncio.</span></div></div>
    <div class="cf-params">${box('cfpm','Meta Ads','«Parámetros de URL» (nivel anuncio → Seguimiento)',meta,s==='meta')}${box('cfpg','Google Ads','«Sufijo de URL final» (Configuración de la campaña → URL)',goog,s==='google')}</div></section>`;
}
function cfPixelAlert(c){
  const s=cfSource(c), bi=S.brands.findIndex(b=>b.name===c.brand), b=S.brands[bi]; if(!b||(s!=='meta'&&s!=='google')) return '';
  const miss=s==='meta'?!b.pixelMeta:!b.googleTag; if(!miss) return '';
  const what=s==='meta'?'el píxel de Meta':'la etiqueta de Google';
  return `<div class="alert alert-warn" style="margin-bottom:16px">${ic('alert')}<div>La unidad <b>${esc(b.name)}</b> no tiene cargado ${what}. Sin ${what} instalado en tu web, ${s==='meta'?'Meta':'Google'} no puede contar los registros ni las compras que trae la campaña, y su optimización funciona peor. ${cfCanAddUnit()?`<button type="button" class="btn btn-sm" data-cfpix="${bi}" style="margin-left:8px">Cargar el ID</button>`:'Pedile al Dueño o a un Admin que lo cargue en la unidad.'}</div></div>`;
}
campDetail=function(c){
  campAutoStatus(c);
  const k=campMetrics(c), m=M(), conts=m.contents.filter(x=>x.campaign===c.id), objs=m.objectives.filter(o=>conts.some(x=>x.objective===o.id));
  const r=c.results||[], paid=cfPaid(c), hasR=r.length>0, canE=cfCanEdit();
  const spentMinor=Math.round((+c.spent||0)*100), proven=campProven(c);
  const conv=hasR?r.reduce((a,x)=>a+(+x.conv||0),0):c.m.conv, convLbl=[...new Set(r.map(x=>x.convLabel).filter(Boolean))].join(' / ')||'resultados';
  const reachNote=r.length>1&&c.m.reach?'suma de los períodos':'';
  const inv=paid?(hasR||spentMinor?evMoney(spentMinor):'<span class="muted">Sin datos</span>'):'<span class="muted">Sin inversión</span>';
  const provenV=proven==null?'<span class="muted">Cargando…</span>':proven.minor?evMoney(proven.minor):'<span class="muted">$ 0</span>';
  const ret=proven&&proven.minor&&spentMinor?`Retorno ${(proven.minor/spentMinor).toFixed(1).replace('.',',')}x · ${proven.n} ${proven.what}`:proven?`${proven.n} ${proven.what}`:'';
  return `<nav class="breadcrumbs" style="margin-bottom:8px"><a href="#/app/campanas">Campañas</a>${ic('chevr')}<span>${esc(c.name)}</span></nav>
  <div class="camp-head"><div><h1>${esc(c.name)}</h1><div class="small muted" style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="${campBadge(c.status)}">${c.status}</span><span><i class="sdot" style="background:${brandOf(c.brand).color};display:inline-block"></i> ${esc(c.brand)}</span>· ${esc(cfSrcName(c))} · ${c.type} · Objetivo: ${esc(c.objective)} · ${fdate(c.start)} → ${fdate(c.end)} ${cfYear(c.end)}</div></div>
  <div class="cf-head-acts">${c.status==='Activa'?`<button class="btn" id="pause">Pausar</button>`:c.status==='Pausada'?`<button class="btn" id="resume">Reanudar</button>`:c.status==='Borrador'?`<button class="btn" id="cfactivate">Activar</button>`:''}${canE?`<button class="btn" id="cfedit">${ic('edit')} Editar</button>`:''}<button class="btn" id="exp" data-ro-ok>${ic('download')} Exportar</button>${canE?`<button class="btn" id="cfdup">${ic('copy')} Duplicar</button><button class="btn cf-del" id="cfdel">${ic('trash')} Borrar</button>`:''}</div></div>
  ${cfPixelAlert(c)}${cfObjAlert(c)}
  <div class="stat-grid cf-stats"><div class="stat"><div class="l">Inversión</div><div class="v">${inv}</div><div class="d">${c.budget?`${spentMinor?pct(c.spent,c.budget)+'% de ':'Presupuesto '}${money(c.budget)}`:paid?'Sin presupuesto cargado':''}</div></div>
  ${cfStat('Alcance',c.m.reach?num(c.m.reach):'<span class="muted">Sin datos</span>',[c.m.impr?num(c.m.impr)+' impresiones':'',reachNote].filter(Boolean).join(' · '))}
  ${cfStat('Clics',c.m.clicks?num(c.m.clicks):'<span class="muted">Sin datos</span>',`${k.ctr?'CTR '+k.ctr.toFixed(2).replace('.',',')+'%':''}${k.cpc?' · CPC '+money(k.cpc):''}`)}
  ${cfStat('Resultados',conv?num(conv):'<span class="muted">Sin datos</span>',conv?`${esc(convLbl)}${k.cpa?' · '+money(k.cpa)+' c/u':''} · <span class="est" title="Lo informa ${esc(cfSrcName(c))}: no lo comprobó Brandazo">según ${esc(cfSrcName(c))}</span>`:'según la plataforma')}
  ${cfStat('Ventas comprobadas',provenV,ret||'con el código de la campaña','st-ok')}</div>
  <div class="grid g-dash">${cfResultsBlock(c)}
  <section class="card span-4"><h3 style="margin-bottom:12px">Configuración</h3><dl class="kv" style="grid-template-columns:auto 1fr"><dt>Origen</dt><dd style="font-family:inherit">${esc(cfSrcName(c))}</dd><dt>Audiencia</dt><dd style="font-family:inherit">${esc(c.audience)}</dd><dt>Objetivo estratégico</dt><dd style="font-family:inherit">${edCampObjDd(c)}</dd><dt>Funnel</dt><dd style="font-family:inherit">${fForCamp(c.id).map(f=>{ const l=f.campaigns.find(x=>x.id===c.id); return `<a href="#/app/estrategia/funnel/${f.id}">${esc(f.name)}</a> <span class="small muted">· aporte ${num(fCampTarget(f,l))} ${esc(f.goalType.toLowerCase())}</span>`; }).join('<br>')||'Sin funnel'}</dd><dt>Buyer personas</dt><dd style="font-family:inherit">${(c.personas||[]).map(id=>m.personas.find(p=>p.id===id)).filter(Boolean).map(p=>`<a href="#/app/estrategia/personas">${esc(p.name)}</a>`).join(', ')||'Sin vincular'}</dd><dt>Canales</dt><dd style="font-family:inherit">${esc((c.channels||[]).join(', '))}</dd><dt>Segmento</dt><dd style="font-family:inherit">${esc(c.segment)}</dd><dt>Presupuesto</dt><dd>${c.budget?money(c.budget):'—'}</dd></dl>
   <div style="margin-top:16px"><div class="small muted" style="margin-bottom:6px">Objetivos vinculados</div><div class="links">${objs.map(o=>`<a class="link-chip" href="#/app/estrategia/okr">${ic('target')}${esc(o.title)}</a>`).join('')||'<span class="small muted">Ninguno</span>'}</div></div></section>
  ${cfResultsTable(c)}
  ${cfPiecesBlock(c,conts)}
  ${cfTrackingBlock(c)}</div>`+campSales(c);
};

/* Sin objetivo de venta: la campaña lo avisa (sobre todo las importadas, que llegan sin él) */
function cfObjAlert(c){ if(c.objectiveId||!cfCanEdit()) return ''; const objs=M().objectives.filter(o=>o.brand===c.brand);
  return `<div class="alert alert-info" style="margin-bottom:16px">${ic('target')}<div>Esta campaña todavía no está conectada a un <b>objetivo de venta</b>: sin eso no se ve cuánto aporta a tu meta. ${objs.length?`<button type="button" class="btn btn-sm" data-campobj="${c.id}" style="margin-left:8px">Elegir objetivo</button>`:`${esc(c.brand)} todavía no tiene objetivos: <a href="#/app/estrategia/okr">creá uno en Estrategia</a>.`}</div></div>`; }
/* Asignar el objetivo estratégico a varias campañas juntas (solo las de una misma unidad comparten objetivos) */
function campObjMany(ids){ const cs=M().campaigns.filter(c=>ids.includes(c.id)); if(!cs.length) return;
  const units=[...new Set(cs.map(c=>c.brand))];
  if(units.length>1) return modal('Asignar objetivo',`<p>Elegiste campañas de ${units.length} unidades (${units.map(esc).join(', ')}). Cada unidad tiene sus propios objetivos: elegí campañas de una sola unidad.</p>`,`<button class="btn btn-primary" data-close>Entendido</button>`);
  const objs=M().objectives.filter(o=>o.brand===units[0]);
  if(!objs.length) return modal('Asignar objetivo',`<p>${esc(units[0])} todavía no tiene objetivos. Creá uno en Estrategia y volvé.</p>`,`<button class="btn" data-close>Cerrar</button><a class="btn btn-primary" href="#/app/estrategia/okr" data-close>Ir a Estrategia</a>`);
  modal(`Asignar objetivo a ${cs.length} campaña${cs.length>1?'s':''}`,`<div class="field"><label for="cmobj">Objetivo estratégico</label><select class="select" id="cmobj"><option value="">Elegí un objetivo</option>${objs.map(o=>`<option value="${o.id}">${esc(o.title)} · ${esc(o.period)}</option>`).join('')}</select><span class="hint">Los contenidos nuevos de cada campaña lo heredan. Los existentes no cambian.</span><span class="err" role="alert"></span></div>
    <ul class="small cf-steps" style="margin-top:12px">${cs.slice(0,12).map(c=>`<li>${esc(c.name)}${c.objectiveId?` <span class="muted">(hoy: ${esc((objs.find(o=>o.id===c.objectiveId)||{}).title||'otro')})</span>`:''}</li>`).join('')}${cs.length>12?`<li>y ${cs.length-12} más</li>`:''}</ul>`,
    `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="cmobok">Asignar</button>`);
  $('#cmobok').onclick=()=>{ const v=$('#cmobj').value; if(!fieldErr($('#cmobj'),v?'':'Elegí un objetivo')) return;
    cs.forEach(c=>{ const l=cfLive(c); l.objectiveId=v; l.objInferred=false; }); logAct(`Vinculaste ${cs.length} campaña${cs.length>1?'s':''} a un objetivo`); campSel.clear(); closeLayer(); render(); toast('Objetivo asignado'); }; }

/* ---------- Cargar resultados a mano ---------- */
function cfOverlap(c,from,to,skipId){ return (c.results||[]).filter(x=>x.id!==skipId&&!(x.to<from||x.from>to)); }
function campResultForm(c,rid){
  const ex=rid?(c.results||[]).find(x=>x.id===rid):null, x=ex||{};
  const lastTo=(c.results||[]).map(r=>r.to).sort().pop();
  const from=x.from||(lastTo?iso(addDays(parse(lastTo),1)):c.start), to=x.to||(cfToday()<c.end?cfToday():c.end);
  const v=k=>x[k]!=null?x[k]:'';
  const lbl=x.convLabel||({Ventas:'Compras',Leads:'Clientes potenciales',Registros:'Registros',Mensajes:'Mensajes',Tráfico:'Clics en el enlace'}[c.objective]||'Registros');
  modal(ex?'Editar carga de resultados':'Cargar resultados',`<p class="small muted" style="margin-bottom:12px">Copiá los números de ${esc(cfSrcName(c))} para el período que elijas. Lo que no tengas, dejalo vacío: no se cuenta como cero.</p>
   <div class="form-grid">${F('rf','Desde',`type="date" value="${from}"`)}${F('rt','Hasta',`type="date" value="${to}"`)}</div>
   ${cfPaid(c)?F('rsp','Inversión del período (ARS)',`type="number" min="0" step="0.01" inputmode="decimal" value="${x.spendMinor!=null?x.spendMinor/100:''}" placeholder="Ej.: 85000"`):''}
   <div class="form-grid">${F('rre','Alcance',`type="number" min="0" step="1" inputmode="numeric" value="${v('reach')}"`)}${F('rim','Impresiones',`type="number" min="0" step="1" inputmode="numeric" value="${v('impr')}"`)}</div>
   <div class="form-grid">${F('rcl','Clics',`type="number" min="0" step="1" inputmode="numeric" value="${v('clicks')}"`,'En Meta, «Clics en el enlace».')}${F('rco','Resultados',`type="number" min="0" step="1" inputmode="numeric" value="${v('conv')}"`)}</div>
   <div class="form-grid"><div class="field"><label for="rcn">¿Qué cuenta como resultado?</label><select class="select" id="rcn">${CF_CONV.concat(CF_CONV.includes(lbl)?[]:[lbl]).map(o=>`<option ${o===lbl?'selected':''}>${esc(o)}</option>`).join('')}</select></div>${F('rva','Valor de las conversiones (opcional)',`type="number" min="0" step="0.01" inputmode="decimal" value="${x.valueMinor!=null?x.valueMinor/100:''}"`,'El que informa la plataforma. Es estimado.')}</div>
   <div id="rov"></div>`,`<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="rok">${ex?'Guardar':'Cargar'}</button>`);
  layerDirty=true; let replace=false;
  $('#rok').onclick=()=>{ c=cfLive(c);
    const f=$('#rf').value, t=$('#rt').value; let ok=fieldErr($('#rf'),!f?'Poné la fecha de inicio':'')&&fieldErr($('#rt'),!t?'Poné la fecha de fin':t<f?'«Hasta» es anterior a «Desde»':t>cfToday()?'No se pueden cargar días que todavía no pasaron':'');
    const nf=(id,dec)=>{ const el=$('#'+id); if(!el) return {ok:true,v:null}; const s=el.value.trim(); if(s==='') return {ok:true,v:null}; const n=+s; const good=isFinite(n)&&n>=0&&(dec||Number.isInteger(n)); fieldErr(el,good?'':dec?'Tiene que ser un número igual o mayor que 0':'Tiene que ser un número entero'); return {ok:good,v:good?n:null}; };
    const sp=nf('rsp',true), re=nf('rre'), im=nf('rim'), cl=nf('rcl'), co=nf('rco'), va=nf('rva',true);
    ok=ok&&sp.ok&&re.ok&&im.ok&&cl.ok&&co.ok&&va.ok; if(!ok) return;
    if(sp.v==null&&re.v==null&&im.v==null&&cl.v==null&&co.v==null) return toast('Cargá al menos un número');
    if(im.v!=null&&cl.v!=null&&cl.v>im.v) return fieldErr($('#rcl'),'Hay más clics que impresiones: revisá los números');
    const ov=cfOverlap(c,f,t,rid);
    if(ov.length&&!replace){ $('#rov').innerHTML=`<div class="alert alert-warn">${ic('alert')}<div>Ya cargaste ${ov.length===1?'el período':'los períodos'} ${ov.map(o=>`<b>${cfRange(o.from,o.to)}</b>`).join(', ')}, que se superpone${ov.length>1?'n':''} con este. Si seguís, ${ov.length===1?'esa carga se reemplaza':'esas cargas se reemplazan'} por esta, para no contar dos veces la misma plata.</div></div>`; $('#rok').textContent='Reemplazar y guardar'; replace=true; return; }
    const entry={id:ex?ex.id:uid(),from:f,to:t,spendMinor:sp.v==null?null:Math.round(sp.v*100),currency:'ARS',reach:re.v,impr:im.v,clicks:cl.v,conv:co.v,convLabel:$('#rcn').value,valueMinor:va.v==null?null:Math.round(va.v*100),origin:'manual',by:S.user.name||'',at:new Date().toISOString()};
    c.results=(c.results||[]).filter(o=>!ov.includes(o)&&o.id!==entry.id); c.results.push(entry); campRecalc(c);
    logAct(`Cargaste resultados de la campaña ${c.name} (${cfRange(f,t)})`); layerDirty=false; closeLayer(); render(); toast(ex?'Carga actualizada':'Resultados cargados'); };
}
function campResultDelete(c,rid){
  const x=(c.results||[]).find(r=>r.id===rid); if(!x) return;
  modal('Borrar carga',`<p>Vas a borrar la carga del <b>${cfRange(x.from,x.to)}</b>${x.spendMinor?` (inversión ${evMoney(x.spendMinor)})`:''}.</p>`,`<button class="btn" data-close>Cancelar</button><button class="btn btn-danger" id="rdok">Borrar carga</button>`);
  $('#rdok').onclick=()=>{ c=cfLive(c); c.results=(c.results||[]).filter(r=>r.id!==x.id); if(!c.results.length){ c.spent=0; c.m={reach:0,impr:0,clicks:0,conv:0,revenue:0}; } else campRecalc(c); logAct(`Borraste una carga de resultados de ${c.name}`); closeLayer(); render(); toast('Carga borrada'); };
}

/* ---------- Importar el archivo de Meta Ads o Google Ads ---------- */
function cfDecode(buf){
  const b=new Uint8Array(buf);
  if(b[0]===0xFF&&b[1]===0xFE) return new TextDecoder('utf-16le').decode(buf);
  if(b[0]===0xFE&&b[1]===0xFF) return new TextDecoder('utf-16be').decode(buf);
  let t=new TextDecoder('utf-8').decode(buf); if(t.includes('�')) t=new TextDecoder('windows-1252').decode(buf);
  return t.replace(/^﻿/,'');
}
function cfParseCsv(text){
  const lines=text.split(/\r?\n/).slice(0,12).join('\n');
  const cand=['\t',';',','].map(dl=>({dl,n:(lines.match(new RegExp(dl==='\t'?'\\t':dl,'g'))||[]).length})).sort((a,b)=>b.n-a.n);
  const dl=cand[0].n?cand[0].dl:',', rows=[]; let row=[], cell='', q=false;
  for(let i=0;i<text.length;i++){ const ch=text[i];
    if(q){ if(ch==='"'){ if(text[i+1]==='"'){ cell+='"'; i++; } else q=false; } else cell+=ch; continue; }
    if(ch==='"'&&cell==='') { q=true; continue; }
    if(ch===dl){ row.push(cell); cell=''; continue; }
    if(ch==='\n'||ch==='\r'){ if(ch==='\r'&&text[i+1]==='\n') i++; row.push(cell); rows.push(row); row=[]; cell=''; continue; }
    cell+=ch; }
  if(cell!==''||row.length){ row.push(cell); rows.push(row); }
  return rows.map(r=>r.map(x=>x.trim())).filter(r=>r.some(x=>x!==''));
}
const cfNorm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const CF_COLS={
  camp:[/^nombre de la campana$/,/^campaign name$/,/^campana$/,/^campaign$/],
  campId:[/^identificador de la campana$/,/^id de la campana$/,/^campaign id$/],
  delivery:[/^entrega de la campana$/,/^campaign delivery$/,/^estado de la campana$/,/^campaign state$/,/^campaign status$/],
  day:[/^dia$/,/^day$/,/^fecha$/,/^date$/],
  from:[/^inicio del informe$/,/^reporting starts$/],
  to:[/^fin del informe$/,/^reporting ends$/,/^finalizacion$/,/^ends?$/],
  spend:[/^importe gastado/,/^monto gastado/,/^amount spent/,/^costo$/,/^cost$/,/^coste$/,/^gasto/,/^spend/],
  reach:[/^alcance$/,/^reach$/],
  impr:[/^impresiones$/,/^impressions$/,/^impr\.?$/],
  clicks:[/^clics en el enlace$/,/^link clicks$/,/^clics$/,/^clicks$/,/^clics \(todos\)$/,/^clicks \(all\)$/],
  conv:[/^resultados$/,/^results$/,/^conversiones$/,/^conversions$/],
  convLabel:[/^indicador de resultado$/,/^result indicator$/,/^tipo de resultado$/,/^result type$/],
  value:[/^valor de conversion de compras/,/^purchases conversion value/,/^valor de conv/,/^conv\. value$/,/^conversion value$/,/^valor de todas las conv/],
  cur:[/^moneda$/,/^currency( code)?$/,/^codigo de moneda$/],
  cend:[/^finalizacion$/,/^ends$/],
  cstart:[/^inicio$/,/^starts$/],
  budget:[/^presupuesto del conjunto de anuncios$/,/^ad set budget$/,/^presupuesto de la campana$/,/^campaign budget$/,/^presupuesto$/,/^budget$/],
  budgetType:[/^tipo de presupuesto/,/^ad set budget type$/,/^budget type$/]
};
const CF_COL_LBL={camp:'Campaña',day:'Día',from:'Desde',to:'Hasta',spend:'Inversión',reach:'Alcance',impr:'Impresiones',clicks:'Clics',conv:'Resultados',convLabel:'Qué es el resultado',value:'Valor de conversiones',cur:'Moneda',campId:'Identificador de la campaña',delivery:'Entrega',cend:'Finalización de la campaña',cstart:'Inicio de la campaña',budget:'Presupuesto',budgetType:'Tipo de presupuesto'};
function cfFindHeader(rows){
  for(let i=0;i<Math.min(rows.length,15);i++){ const h=rows[i].map(cfNorm); if(h.some(x=>CF_COLS.camp.some(re=>re.test(x)))&&h.some(x=>CF_COLS.spend.some(re=>re.test(x))||CF_COLS.impr.some(re=>re.test(x)))) return i; }
  return -1;
}
function cfAutoMap(head){
  const h=head.map(cfNorm), map={}, used=new Set();
  Object.keys(CF_COLS).forEach(k=>{ for(const re of CF_COLS[k]){ const i=h.findIndex((x,j)=>!used.has(j)&&re.test(x)); if(i>=0){ map[k]=i; used.add(i); break; } } });
  return map;
}
function cfCurFromHead(head,map){ const t=map.spend!=null?head[map.spend]:''; const m=String(t).match(/\(([A-Z]{3})\)/); return m?m[1]:null; }
/* Número: detecta el separador decimal del archivo («1.234,56» o «1,234.56») */
function cfDecSep(vals){ let comma=0, dot=0; vals.forEach(v=>{ v=String(v||'').replace(/[^\d.,-]/g,''); if(/,\d{1,2}$/.test(v)) comma++; else if(/\.\d{1,2}$/.test(v)) dot++; else if(/\d\.\d{3}$/.test(v)&&!v.includes(',')) comma+=.1; else if(/\d,\d{3}$/.test(v)&&!v.includes('.')) dot+=.1; }); return comma>dot?',':'.'; }
function cfToNum(v,dec){ let s=String(v==null?'':v).trim(); if(s===''||s==='--'||s==='—'||s==='-') return null; s=s.replace(/[^\d.,-]/g,''); if(!s) return null;
  if(dec===','){ s=s.replace(/\./g,'').replace(',','.'); } else { s=s.replace(/,/g,''); } const n=+s; return isFinite(n)?n:null; }
const CF_MES={ene:1,jan:1,feb:2,mar:3,abr:4,apr:4,may:5,jun:6,jul:7,ago:8,aug:8,sep:9,set:9,oct:10,nov:11,dic:12,dec:12};
function cfToDate(v,en){ const s=cfNorm(v); if(!s) return null; let m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
  if((m=s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/))){ let [a,b]=[+m[1],+m[2]]; if(en&&a<=12) [a,b]=[b,a]; if(b>12) [a,b]=[b,a]; const y=m[3].length===2?'20'+m[3]:m[3]; return `${y}-${String(b).padStart(2,'0')}-${String(a).padStart(2,'0')}`; }
  if((m=s.match(/^(\d{1,2})(?: de)? ([a-z]{3})[a-z.]*(?: de)? (\d{4})/))&&CF_MES[m[2]]) return `${m[3]}-${String(CF_MES[m[2]]).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
  if((m=s.match(/^([a-z]{3})[a-z.]* (\d{1,2}),? (\d{4})/))&&CF_MES[m[1]]) return `${m[3]}-${String(CF_MES[m[1]]).padStart(2,'0')}-${m[2].padStart(2,'0')}`;
  return null; }
/* Objetivo de la campaña sugerido según lo que mide la plataforma (se puede cambiar) */
function cfObjFromLabel(l){ l=cfNorm(l);
  if(/purchase|compra|venta|sales/.test(l)) return 'Ventas'; if(/lead|cliente potencial|formulario/.test(l)) return 'Leads';
  if(/messag|mensaje|conversation/.test(l)) return 'Mensajes'; if(/registr|complete_registration|signup/.test(l)) return 'Registros';
  if(/profile|perfil|link_click|landing|clic|click|visit|trafico|traffic/.test(l)) return 'Tráfico';
  if(/engagement|interacc|like|video|thruplay|post/.test(l)) return 'Interacción'; if(/reach|alcance|impres/.test(l)) return 'Alcance'; return 'Tráfico'; }
const CF_LBL_ES={profile_visit_view:'visitas al perfil',visit_instagram_profile:'visitas al perfil de Instagram',post_engagement:'interacciones con la publicación',link_click:'clics en el enlace',landing_page_view:'visitas a la página','onsite_conversion.messaging_conversation_started_7d':'conversaciones iniciadas',lead:'clientes potenciales',reach:'alcance'};
const cfLblEs=l=>CF_LBL_ES[l]||l;
function cfMatchCamp(name,camps,extId){ if(extId){ const byId=camps.find(c=>c.extId===extId); if(byId) return byId;
    // Con identificador: solo el mismo nombre exacto en una campaña que todavía no tiene identificador (nada de parecidos)
    return camps.find(c=>!c.extId&&cfNorm(c.name)===cfNorm(name))||null; } const n=cfNorm(name), sl=campSlug(name);
  return camps.find(c=>cfNorm(c.name)===n)||camps.find(c=>(c.utm||campCode(c))===sl)||camps.find(c=>{ const code=c.utm||campCode(c); return code.length>=4&&(sl.includes(code)||n.includes(code)); })||null; }

function campImport(pre){
  /* Importa resultados en campañas que ya existen y, si no existen, las crea («+ Crear campaña nueva»).
     Cada campaña del archivo se identifica por su ID (si el archivo trae «Identificador de la campaña») o por su nombre;
     dos filas con el mismo nombre en el mismo período son dos campañas distintas (Meta corta los nombres). */
  if(!cfCanEdit()) return toast('Tu rol no puede cargar campañas');
  const camps=M().campaigns.filter(c=>cfPaid(c));
  const st={file:'',rows:null,hi:-1,map:{},groups:[],assign:{},obj:{},rate:'',from:'',to:'',en:false,unit:pre?pre.brand:((curBrand()||S.brands[0]||{}).name||''),src:'meta'};
  const pick=async()=>{ const files=await pickFiles(false,'.csv,.tsv,.txt,text/csv,text/tab-separated-values'); const f=files&&files[0]; if(!f) return;
    if(/\.xlsx?$/i.test(f.name)) return toast('Ese archivo es de Excel: exportalo como CSV desde la plataforma y subilo de nuevo');
    if(f.size>10*1024*1024) return toast('El archivo pesa más de 10 MB: exportá un período más corto');
    try{ const text=cfDecode(await f.arrayBuffer()), rows=cfParseCsv(text), hi=cfFindHeader(rows);
      if(hi<0){ st.file=f.name; st.rows=null; draw(`No reconocimos el archivo «${esc(f.name)}». Tiene que ser el CSV que exportás de Ads Manager (Meta) o de Google Ads, con la columna de la campaña y la del importe gastado o costo.`); return; }
      st.file=f.name; st.rows=rows; st.hi=hi; st.map=cfAutoMap(rows[hi]); st.en=rows[hi].some(x=>/^(campaign|amount spent|cost|impressions|day)/i.test(x));
      const sh=cfNorm(st.map.spend!=null?rows[hi][st.map.spend]:''); st.src=/gastado|spent/.test(sh)||st.map.delivery!=null?'meta':/cost|coste/.test(sh)?'google':'otra';
      st.assign={}; st.obj={}; build(); draw(); }
    catch(e){ console.error(e); draw('No se pudo leer el archivo. Probá exportarlo de nuevo.'); } };
  const body=()=>st.rows?st.rows.slice(st.hi+1).filter(r=>{ const cn=r[st.map.camp]; return cn&&!/^total/i.test(cfNorm(cn))&&!/^--$/.test(cn); }):[];
  const build=()=>{ const rows=body(), dec=cfDecSep(rows.map(r=>r[st.map.spend]).concat(rows.map(r=>r[st.map.value])));
    const cur=(st.map.cur!=null&&rows[0]?rows[0][st.map.cur]:null)||cfCurFromHead(st.rows[st.hi],st.map)||'ARS';
    const g={}, seen={}, info={};
    // Si el archivo viene desglosado por anuncio o conjunto de anuncios, la misma campaña se repite en varias filas: no son campañas distintas
    const sub=st.rows[st.hi].map(cfNorm).some(h=>/^(nombre del (anuncio|conjunto de anuncios)|ad name|ad set name|anuncio|conjunto de anuncios|grupo de anuncios|ad group|palabra clave|keyword)$/.test(h));
    rows.forEach(r=>{ const name=r[st.map.camp], ext=st.map.campId!=null?String(r[st.map.campId]||'').trim():'';
      let from=st.map.day!=null?cfToDate(r[st.map.day],st.en):st.map.from!=null?cfToDate(r[st.map.from],st.en):null; let to=st.map.day!=null?from:st.map.to!=null?cfToDate(r[st.map.to],st.en):null;
      // Sin ID: el mismo nombre dos veces en el mismo período es otra campaña con el mismo nombre
      let gid=ext?'id:'+ext:name; if(!ext&&!sub){ const pk=name+'|'+(from||'')+'|'+(to||''); seen[pk]=(seen[pk]||0)+1; if(seen[pk]>1) gid=name+' ('+seen[pk]+')'; }
      const key=gid+'|'+(from||'')+'|'+(to||''); const o=g[key]||(g[key]={gid,name,from,to,spend:0,reach:null,impr:null,clicks:null,conv:null,value:null,label:'',n:0});
      const add=(k,col)=>{ if(col==null) return; const v=cfToNum(r[col],dec); if(v!=null) o[k]=(o[k]||0)+v; };
      add('spend',st.map.spend); add('reach',st.map.reach); add('impr',st.map.impr); add('clicks',st.map.clicks); add('conv',st.map.conv); add('value',st.map.value);
      if(st.map.convLabel!=null&&r[st.map.convLabel]&&r[st.map.convLabel]!=='-'&&!o.label) o.label=r[st.map.convLabel].replace(/^actions:/,''); o.n++;
      const I=info[gid]||(info[gid]={gid,name,label:gid===name?name:name+(ext?'':' '+gid.slice(name.length).trim()),ext,dup:gid!==name&&!ext,delivery:'',cend:null,cstart:null,budget:null,budgetType:''});
      if(st.map.delivery!=null&&r[st.map.delivery]) I.delivery=cfNorm(r[st.map.delivery]);
      if(st.map.cend!=null){ const d=cfToDate(r[st.map.cend],st.en); if(d) I.cend=d; }
      if(st.map.cstart!=null){ const d=cfToDate(r[st.map.cstart],st.en); if(d) I.cstart=d; }
      if(st.map.budget!=null){ const v=cfToNum(r[st.map.budget],dec); if(v!=null) I.budget=v; } if(st.map.budgetType!=null) I.budgetType=cfNorm(r[st.map.budgetType]); });
    st.cur=String(cur).toUpperCase().slice(0,3); st.items=Object.values(g); st.info=info;
    // Las que tienen el mismo nombre que otra del archivo también se marcan (la primera no lleva número)
    Object.values(info).forEach(I=>{ if(I.dup){ const f=info[I.name]; if(f) f.dupBase=true; } });
    st.groups=Object.keys(info);
    st.groups.forEach(gid=>{ if(st.assign[gid]!==undefined) return; const I=info[gid], its=st.items.filter(x=>x.gid===gid);
      const m=pre&&st.groups.length===1?pre:(I.dup||I.dupBase)&&!I.ext?null:cfMatchCamp(I.name,camps,I.ext);
      const used=its.some(x=>(x.spend||0)>0||(x.conv||0)>0||(x.impr||0)>0); I.used=used;
      st.assign[gid]=m?m.id:used&&!pre?'__new':''; st.obj[gid]=cfObjFromLabel(its.map(x=>x.label).find(Boolean)||''); }); };
  const needDates=()=>st.items&&st.items.some(x=>!x.from||!x.to);
  const newOnes=()=>st.groups.filter(g=>st.assign[g]==='__new');
  const plan=()=>{ const out={}; (st.items||[]).forEach(x=>{ const cid=st.assign[x.gid]; if(!cid) return; const from=x.from||st.from, to=x.to||st.to; if(!from||!to) return;
      const k=cid+'|'+(cid==='__new'?x.gid:'')+'|'+from+'|'+to; const o=out[k]||(out[k]={cid,gid:x.gid,from,to,spend:0,reach:null,impr:null,clicks:null,conv:null,value:null,label:''}); ['spend','reach','impr','clicks','conv','value'].forEach(f=>{ if(x[f]!=null) o[f]=(o[f]||0)+x[f]; }); if(!o.label) o.label=x.label; });
    return Object.values(out); };
  const nameOf=x=>x.cid==='__new'?st.info[x.gid].label:(camps.find(k=>k.id===x.cid)||{}).name||'';
  const prevHtml=()=>{ const ok=st.rows&&st.items, p=ok?plan():[], rate=st.cur==='ARS'?1:+st.rate||0;
    return ok?(p.length?`<h4 style="margin:16px 0 8px">Vista previa</h4><div class="table-wrap"><table class="t"><thead><tr><th>Campaña</th><th>Período</th><th class="num">Inversión</th><th class="num hide-m">Impr.</th><th class="num">Clics</th><th class="num">Resultados</th></tr></thead><tbody>${p.slice(0,60).map(x=>{ const c=x.cid==='__new'?null:camps.find(k=>k.id===x.cid), rep=c?cfOverlap(c,x.from,x.to).length:0; return `<tr><td class="small"><b>${esc(nameOf(x))}</b>${x.cid==='__new'?'<div class="cf-new">Campaña nueva</div>':''}${rep?`<div class="cf-rep">Reemplaza ${rep} carga${rep>1?'s':''} anterior${rep>1?'es':''}</div>`:''}</td><td class="small">${cfRange(x.from,x.to)}</td><td class="num">${rate?evMoney(Math.round(x.spend*rate*100)):'—'}</td><td class="num hide-m">${x.impr!=null?num(x.impr):'—'}</td><td class="num">${x.clicks!=null?num(x.clicks):'—'}</td><td class="num">${x.conv!=null?num(x.conv):'—'}</td></tr>`; }).join('')}</tbody></table></div>${p.length>60?`<p class="small muted">Y ${p.length-60} períodos más.</p>`:''}`
      :`<p class="small muted" style="margin-top:12px">${st.groups.length?'Elegí qué hacer con cada campaña del archivo'+(needDates()?' y el período':'')+'.':'El archivo no tiene filas de campañas.'}</p>`):'' };
  const btnTxt=p=>{ const n=newOnes().length, upd=new Set(p.filter(x=>x.cid!=='__new').map(x=>x.cid)).size; return !p.length?'Importar':n&&upd?`Crear ${n} y actualizar ${upd}`:n?`Crear ${n} campaña${n>1?'s':''}`:`Importar ${p.length} período${p.length===1?'':'s'}`; };
  const draw=(err)=>{
    const ok=st.rows&&st.items, nNew=ok?newOnes().length:0, idle=ok?st.groups.filter(g=>!st.info[g].used&&st.assign[g]==='').length:0;
    const mapUi=ok?`<details class="cf-map"><summary class="small">Columnas reconocidas: ${Object.keys(CF_COL_LBL).filter(k=>st.map[k]!=null).map(k=>CF_COL_LBL[k]).join(', ')||'ninguna'} · <b>cambiar</b></summary><div class="form-grid" style="margin-top:8px">${Object.keys(CF_COL_LBL).map(k=>`<div class="field"><label for="cm-${k}">${CF_COL_LBL[k]}</label><select class="select sm" id="cm-${k}" data-cm="${k}"><option value="">—</option>${st.rows[st.hi].map((h,i)=>`<option value="${i}" ${st.map[k]===i?'selected':''}>${esc(h)}</option>`).join('')}</select></div>`).join('')}</div></details>`:'';
    const newBox=ok&&nNew?`<div class="cf-newbox card"><div class="form-grid"><div class="field" style="margin:0"><label for="ciunit">Unidad de negocio de las campañas nuevas</label>${S.brands.length?`<select class="select" id="ciunit">${S.brands.map(b=>`<option ${b.name===st.unit?'selected':''}>${esc(b.name)}</option>`).join('')}</select>`:`<div class="small" style="color:var(--danger)">Primero creá una unidad de negocio (Configuración → Marcas).</div>`}<span class="err" role="alert"></span></div>
      <div class="field" style="margin:0"><label for="cisrc">Plataforma</label><select class="select" id="cisrc">${['meta','google','otra'].map(k=>`<option value="${k}" ${st.src===k?'selected':''}>${CF_SRC[k]}</option>`).join('')}</select></div></div>
      <p class="small muted" style="margin-top:8px">${st.map.cstart==null&&st.map.day==null?`El archivo no trae cuándo empezó cada campaña: como inicio va el del informe${(st.items[0]||{}).from?' ('+cfDateFull(st.items[0].from)+')':''}. Lo podés corregir en «Editar». `:''}El objetivo de venta (objetivo estratégico) se lo asignás después, en cada campaña o a varias juntas desde el listado.</p></div>`:'';
    const sel=(g,i)=>`<label class="sr" for="ca-${i}">Qué hacer con ${esc(st.info[g].label)}</label><select class="select sm" id="ca-${i}" data-ca="${i}"><option value="">No importar</option><option value="__new" ${st.assign[g]==='__new'?'selected':''}>+ Crear campaña nueva</option>${camps.length?`<optgroup label="Sumar a una que ya existe">${camps.map(c=>`<option value="${c.id}" ${st.assign[g]===c.id?'selected':''}>${esc(c.name)} · ${esc(c.brand)}</option>`).join('')}</optgroup>`:''}</select>
      ${st.assign[g]==='__new'?`<label class="sr" for="co-${i}">Objetivo de ${esc(st.info[g].label)}</label><select class="select sm" id="co-${i}" data-co="${i}" style="margin-top:6px">${CF_OBJ.map(o=>`<option ${o===st.obj[g]?'selected':''}>${o}</option>`).join('')}</select>`:''}`;
    const rowInfo=g=>{ const I=st.info[g], its=st.items.filter(x=>x.gid===g), sp=its.reduce((a,x)=>a+(x.spend||0),0), cv=its.reduce((a,x)=>a+(x.conv||0),0), lb=its.map(x=>x.label).find(Boolean);
      return `<b>${esc(I.label)}</b><div class="muted">${I.used?`${st.cur==='ARS'?evMoney(Math.round(sp*100)):num(Math.round(sp))+' '+esc(st.cur)}${cv?' · '+num(cv)+' '+esc(cfLblEs(lb||'resultados')):''}`:'Sin inversión ni resultados en el período'}</div>${I.dup||I.dupBase?'<div class="cf-rep">Hay otra campaña con el mismo nombre en el archivo: quedan separadas</div>':''}`; };
    const asg=ok?`${idle?`<div class="cf-idle small">${idle} campaña${idle>1?'s':''} del archivo no tuvieron inversión ni resultados en el período: quedan en «No importar». <button type="button" class="btn btn-ghost btn-sm" id="ciidle">Crearlas igual</button></div>`:''}<div class="table-wrap" style="margin-top:12px"><table class="t cf-asg"><thead><tr><th>En el archivo</th><th>Qué hacer</th></tr></thead><tbody>${st.groups.map((g,i)=>`<tr><td class="small">${rowInfo(g)}</td><td>${sel(g,i)}</td></tr>`).join('')}</tbody></table></div>`:'';
    const dates=ok&&needDates()?`<div class="alert alert-info" style="margin-top:12px">${ic('info')}<div>El archivo no trae las fechas. Elegí el período que exportaste.</div></div><div class="form-grid">${F('cif','Desde',`type="date" value="${st.from}"`)}${F('cit','Hasta',`type="date" value="${st.to}"`)}</div>`:'';
    const fx=ok&&st.cur!=='ARS'?`<div class="alert alert-warn" style="margin-top:12px">${ic('alert')}<div>Los importes del archivo están en <b>${esc(st.cur)}</b>. Brandazo suma la inversión en pesos: poné el tipo de cambio que usás (cuántos pesos por 1 ${esc(st.cur)}). No lo completamos nosotros.</div></div>${F('cirate',`Pesos por 1 ${esc(st.cur)}`,`type="number" min="0" step="0.01" inputmode="decimal" value="${esc(st.rate)}" placeholder="Ej.: 1150"`)}`:'';
    const p=ok?plan():[];
    modal(pre?'Importar resultados':'Importar campañas desde Meta o Google',`${!st.rows?`<p class="small muted" style="margin-bottom:12px">Subí el CSV que exportás de la plataforma. Brandazo lo lee en tu navegador, crea las campañas que todavía no existen, suma los resultados a las que ya tenés y te muestra todo antes de guardar.</p>
      <ul class="small cf-steps"><li><b>Meta (Ads Manager):</b> Campañas → Exportar datos de la tabla → CSV. Sumá las columnas «Identificador de la campaña» (para que no se confundan dos campañas con el mismo nombre) e «Inicio» (la fecha en que empezó cada una). Si querés ver el gráfico por día, desglosá por «Día».</li><li><b>Google Ads:</b> Campañas → Descargar → CSV. Para ver por día, agregá el segmento «Día».</li></ul>`:`<p class="small"><b>${esc(st.file)}</b> · ${st.groups.length} campaña${st.groups.length===1?'':'s'} · ${body().length} fila${body().length===1?'':'s'} · ${esc(st.cur||'')}</p>`}
      ${err?`<div class="alert alert-err" style="margin-top:12px">${ic('alert')}<div>${err}</div></div>`:''}${mapUi}${newBox}${asg}${dates}${fx}<div id="ciprev">${prevHtml()}</div>`,
      `<button class="btn" data-close>Cancelar</button><button class="btn" id="cipick">${ic('upload')} ${st.rows?'Elegir otro archivo':'Elegir archivo'}</button>${ok?`<button class="btn btn-primary" id="ciok" ${p.length?'':'disabled'}>${btnTxt(p)}</button>`:''}`,{cls:'modal-lg'});
    $('#cipick').onclick=pick;
    $$('#layer [data-cm]').forEach(s=>s.onchange=()=>{ const k=s.dataset.cm; if(s.value==='') delete st.map[k]; else st.map[k]=+s.value; if(st.map.camp==null) return draw('Elegí qué columna tiene el nombre de la campaña'); st.assign={}; build(); draw(); });
    $$('#layer [data-ca]').forEach(s=>s.onchange=()=>{ st.assign[st.groups[+s.dataset.ca]]=s.value; draw(); });
    $$('#layer [data-co]').forEach(s=>s.onchange=()=>{ st.obj[st.groups[+s.dataset.co]]=s.value; });
    const iu=$('#ciunit'); if(iu) iu.onchange=()=>{ st.unit=iu.value; }; const is=$('#cisrc'); if(is) is.onchange=()=>{ st.src=is.value; };
    const ii=$('#ciidle'); if(ii) ii.onclick=()=>{ st.groups.forEach(g=>{ if(!st.info[g].used&&st.assign[g]==='') st.assign[g]='__new'; }); draw(); };
    const refresh=()=>{ $('#ciprev').innerHTML=prevHtml(); const pl=plan(), b=$('#ciok'); if(b){ b.disabled=!pl.length; b.textContent=btnTxt(pl); } };
    ['cif','cit'].forEach(id=>{ const el=$('#'+id); if(el) el.oninput=el.onchange=()=>{ st.from=$('#cif').value; st.to=$('#cit').value; refresh(); }; });
    const rt=$('#cirate'); if(rt) rt.oninput=rt.onchange=()=>{ st.rate=rt.value; refresh(); };
    const go2=$('#ciok'); if(go2) go2.onclick=()=>{ if($('#cirate')) st.rate=$('#cirate').value; if($('#cif')){ st.from=$('#cif').value; st.to=$('#cit').value; } commit(plan()); };
    if(st.rows) layerDirty=true; };
  const commit=p=>{
    if(needDates()&&(!st.from||!st.to||st.to<st.from)) return fieldErr($('#cit'),'Revisá el período');
    const rate=st.cur==='ARS'?1:+st.rate; if(!(rate>0)) return fieldErr($('#cirate'),'Poné el tipo de cambio');
    if(p.some(x=>x.to>cfToday())) return toast('El archivo tiene días que todavía no pasaron: revisá las fechas');
    const nn=newOnes();
    if(nn.length){ if(!S.brands.length) return toast('Primero creá una unidad de negocio'); if($('#ciunit')) st.unit=$('#ciunit').value; if($('#cisrc')) st.src=$('#cisrc').value;
      if(!S.brands.some(b=>b.name===st.unit)) return fieldErr($('#ciunit'),'Elegí la unidad de negocio'); }
    // 1 · Campañas nuevas (una por campaña del archivo; nombre repetido en la unidad → se le suma un número)
    const made={}, today=cfToday();
    nn.forEach(g=>{ const I=st.info[g], its=p.filter(x=>x.cid==='__new'&&x.gid===g), allIts=st.items.filter(x=>x.gid===g);
      const froms=allIts.map(x=>x.from||st.from).filter(Boolean).sort(), tos=allIts.map(x=>x.to||st.to).filter(Boolean).sort();
      let start=I.cstart||froms[0]||today, end=I.cend||tos[tos.length-1]||start; if(end<start) start=end;
      let name=I.label.slice(0,120), n=2; while(M().campaigns.some(c=>c.brand===st.unit&&cfNorm(c.name)===cfNorm(name))) name=`${I.label.slice(0,112)} (${n++})`;
      const delivery=I.delivery, status=/^(active|activa|activo|habilitad|enabled|en curso)/.test(delivery)?(start>today?'Programada':end<today?'Finalizada':'Activa'):end<today?'Finalizada':delivery?'Pausada':(start>today?'Programada':end<today?'Finalizada':'Activa');
      const total=I.budget!=null&&!/diario|daily/.test(I.budgetType)?Math.round(I.budget*rate):0;
      const nc={id:uid(),name,brand:st.unit,objective:st.obj[g]||'Tráfico',start,end,source:st.src,sourceName:'',type:'Paga',budget:total,audience:'Sin definir',
        channels:st.src==='google'?['Google Ads']:st.src==='meta'?['Meta Ads']:[],personas:[],objectiveId:'',segment:'General',spent:0,status,m:{reach:0,impr:0,clicks:0,conv:0,revenue:0},results:[],ads:[],
        imported:{file:st.file.slice(0,80),at:new Date().toISOString()},...(I.ext?{extId:I.ext}:{})};
      M().campaigns.unshift(nc); campCode(nc); made[g]=nc.id; });
    // 2 · Resultados (reemplazan los períodos que se superponen)
    const touched=new Set(); let rep=0;
    p.forEach(x=>{ const cid=x.cid==='__new'?made[x.gid]:x.cid; const c=M().campaigns.find(k=>k.id===cid); if(!c) return; const ov=cfOverlap(c,x.from,x.to); rep+=ov.length; c.results=(c.results||[]).filter(o=>!ov.includes(o));
      c.results.push({id:uid(),from:x.from,to:x.to,spendMinor:Math.round(x.spend*rate*100),currency:st.cur,origMinor:st.cur==='ARS'?null:Math.round(x.spend*100),rate:st.cur==='ARS'?null:rate,reach:x.reach==null?null:Math.round(x.reach),impr:x.impr==null?null:Math.round(x.impr),clicks:x.clicks==null?null:Math.round(x.clicks),conv:x.conv==null?null:Math.round(x.conv),convLabel:cfLblEs(x.label||''),valueMinor:x.value==null?null:Math.round(x.value*rate*100),origin:'csv',file:st.file.slice(0,80),by:S.user.name||'',at:new Date().toISOString()});
      if(st.info[x.gid]&&st.info[x.gid].ext&&!c.extId) c.extId=st.info[x.gid].ext; touched.add(c); });
    touched.forEach(c=>{ campRecalc(c); if(!c.source&&/meta|facebook|instagram/i.test(st.file)) c.source='meta'; });
    const nNew=Object.keys(made).length, nUpd=[...touched].filter(c=>!Object.values(made).includes(c.id)).length;
    if(nNew) logAct(`Importaste ${nNew} campaña${nNew>1?'s':''} desde ${st.file}`); if(nUpd) logAct(`Actualizaste los resultados de ${nUpd} campaña${nUpd>1?'s':''} desde ${st.file}`);
    layerDirty=false; closeLayer();
    if(nNew===1&&!nUpd){ go('#/app/campanas/'+Object.values(made)[0]); } else render();
    toast([nNew?`Creaste ${nNew} campaña${nNew>1?'s':''}`:'',nUpd?`actualizaste ${nUpd}`:'',rep?`reemplazó ${rep} carga${rep>1?'s':''} anterior${rep>1?'es':''}`:''].filter(Boolean).join(' · ').replace(/^./,x=>x.toUpperCase())); };
  draw();
}

/* ---------- Anuncios con vista previa ---------- */
const cfAdMedia=a=>{ if(a.contentId){ const ct=M().contents.find(x=>x.id===a.contentId); if(ct&&typeof pvMedia==='function') return pvMedia(ct); } return (a.media||[]).filter(f=>f&&f.url).map(f=>({url:f.url,video:f.t==='video'||/^video\//.test(f.contentType||''),n:f.n||''})); };
function cfAdUrl(c,a){ if(!a.url) return ''; let base=a.url.trim(); if(!/^https?:\/\//i.test(base)) base='https://'+base;
  try{ const u=new URL(base); const s=cfSource(c); u.searchParams.set('utm_source',s==='google'?'google':s==='meta'?'meta':campSlug(cfSrcName(c))); u.searchParams.set('utm_medium',s==='google'?'cpc':s==='organica'?'social':'paid_social'); u.searchParams.set('utm_campaign',campCode(c)); u.searchParams.set('utm_content',campSlug(a.name)); return u.toString(); }catch(e){ return ''; } }
const cfHost=u=>{ try{ return new URL(/^https?:/i.test(u)?u:'https://'+u).hostname.replace(/^www\./,''); }catch(e){ return ''; } };
function cfAdPreview(c,a,mode){
  const b=brandOf(c.brand), h=esc(brandHandle(b.name||'')), av=`<span class="avatar sm" style="background:${b.color}">${initials(b.name||'')}</span>`;
  if(cfSource(c)==='google'||a.format==='Búsqueda'){
    return `<div class="cf-gad"><div class="small"><b>Patrocinado</b></div><div class="cf-gurl">${esc(cfHost(a.url)||'tusitio.com')}</div><div class="cf-gtitle">${esc(a.title||'Título del anuncio')}</div><div class="cf-gdesc">${esc(a.desc||a.text||'La descripción aparece acá.')}</div></div>`; }
  const media=cfAdMedia(a), m0=media[0];
  const mediaHtml=m0?(m0.video?`<video src="${esc(m0.url)}" muted loop playsinline autoplay preload="metadata"></video>`:`<img src="${esc(m0.url)}" alt="${esc(a.name)}" loading="lazy">`):`<div class="cf-ph" style="background:${b.color}"><span>${esc(a.title||a.name||'Tu anuncio')}</span></div>`;
  if(mode==='story'||a.format==='Historia') return `<div class="cf-story">${mediaHtml}<div class="cf-st-top">${av}<b>${h}</b><span>Publicidad</span></div>${a.text?`<div class="cf-st-txt">${esc(a.text)}</div>`:''}<div class="cf-st-btn">${esc(a.button||'Más información')}</div></div>`;
  return `<div class="cf-feed"><div class="cf-fh">${av}<div><b>${h}</b><div class="small muted">Publicidad</div></div></div>${a.text?`<div class="cf-ft">${esc(a.text)}</div>`:''}<div class="cf-fm">${mediaHtml}${media.length>1?`<span class="cf-count">1/${media.length}</span>`:''}</div>
    <div class="cf-fb"><div><div class="small muted">${esc(cfHost(a.url).toUpperCase())}</div><b>${esc(a.title||'')}</b></div><span class="btn btn-sm">${esc(a.button||'Más información')}</span></div></div>`;
}
/* «Qué se pauta en esta campaña»: una sola lista.
   - Posteos de Contenidos: se pautan tal cual («Usar publicación existente» en Meta); no se vuelven a cargar.
   - Piezas solo para pauta (c.ads sin contentId): anuncios que no se publican en el perfil, con su vista previa y su link.
   Un anuncio viejo que usaba un posteo (c.ads con contentId) se muestra una sola vez, como posteo publicado. */
function cfPiecesBlock(c,conts){
  const canE=cfCanEdit(), paid=cfPaid(c), all=c.ads||[], only=all.filter(a=>!a.contentId), viaAd=all.filter(a=>a.contentId);
  const posts=conts.slice(); viaAd.forEach(a=>{ if(!posts.some(x=>x.id===a.contentId)){ const ct=M().contents.find(x=>x.id===a.contentId); if(ct) posts.push(ct); } });
  posts.sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const adOf=id=>viaAd.find(a=>a.contentId===id), n=posts.length+(paid?only.length:0);
  const postRow=x=>{ const ad=adOf(x.id); return `<tr data-open="${x.id}" style="cursor:pointer"><td><b>${esc(x.title)}</b><div class="small muted">${esc(x.format)}${ad&&canE?` · <a href="#" data-adedit="${ad.id}" data-stop>anuncio «${esc(ad.name)}»</a>`:''}</div><div class="small mobile-only" style="gap:6px;align-items:center;margin-top:4px">${edIntentLabel(cNorm(x).intent)} · ${edIdeaBadge(x)}</div></td><td class="mono small">${fdate(x.date)}</td><td>${esc(x.channel)}</td><td class="hide-m">${edIntentLabel(cNorm(x).intent)}</td><td class="hide-m">${edIdeaBadge(x)}</td><td><span class="${stBadge(x.status)}">${esc(x.status)}</span></td><td class="num hide-m">${x.metrics?num(x.metrics.reach):'—'}</td></tr>`; };
  const postsHtml=posts.length?`<div class="table-wrap"><table class="t"><thead><tr><th>Pieza</th><th>Fecha</th><th>Canal</th><th class="hide-m">Intención</th><th class="hide-m">Idea</th><th>Estado</th><th class="num hide-m">Alcance</th></tr></thead><tbody>${posts.map(postRow).join('')}</tbody></table></div>`
    :`<p class="small muted">Todavía no hay posteos de Contenidos en esta campaña.</p>`;
  const adCard=a=>{ const fu=cfAdUrl(c,a); return `<article class="cf-ad"><div class="cf-ad-h"><div><b>${esc(a.name)}</b><div class="small muted">${esc(a.format||'')} · solo para pauta</div></div>${canE?`<div class="cf-acts"><button class="btn btn-sm btn-ghost" data-adedit="${a.id}" aria-label="Editar la pieza ${esc(a.name)}">${ic('edit')}</button><button class="btn btn-sm btn-ghost" data-addel="${a.id}" aria-label="Borrar la pieza ${esc(a.name)}">${ic('trash')}</button></div>`:''}</div>
     ${cfSource(c)!=='google'&&a.format!=='Búsqueda'?`<div class="seg cf-mode" role="tablist" aria-label="Vista"><button data-admode="${a.id}|feed" aria-pressed="${a.format!=='Historia'}" data-ro-ok>Feed</button><button data-admode="${a.id}|story" aria-pressed="${a.format==='Historia'}" data-ro-ok>Historia</button></div>`:''}
     <div class="cf-prev" data-adprev="${a.id}">${cfAdPreview(c,a,a.format==='Historia'?'story':'feed')}</div>
     ${fu?`<div class="field" style="margin:12px 0 0"><label class="small" for="adu-${a.id}">Link con seguimiento</label><div class="cf-inline"><input class="input mono" id="adu-${a.id}" readonly value="${esc(fu)}"><button type="button" class="btn btn-sm" data-cfcopy="adu-${a.id}" data-ro-ok>${ic('copy')} Copiar</button></div></div>`:'<p class="small muted" style="margin-top:12px">Sin link de destino.</p>'}</article>`; };
  return `<section class="card span-12" id="cfads"><div class="card-head cf-pz-head"><div><h3>${paid?'Qué se pauta en esta campaña':'Qué se publica en esta campaña'} (${n})</h3><span class="small muted">${paid?`Los posteos que ya publicaste se pautan tal cual (en ${esc(cfSrcName(c))}: «Usar publicación existente»): no hace falta cargarlos de nuevo. Cargá acá solo las piezas que se hacen únicamente para la pauta.`:'Los posteos de Contenidos que forman parte de esta campaña.'}</span></div>
    <div class="cf-head-acts">${canE?`<button class="btn btn-sm" id="addcont">${ic('plus')} Sumar un posteo de Contenidos</button>${paid?`<button class="btn btn-sm btn-primary" id="adadd">${ic('plus')} Crear pieza solo para pauta</button>`:''}`:''}<a class="btn btn-sm btn-ghost" href="#/app/contenidos/lista">Ver en Contenidos</a></div></div>
   <h4 class="cf-ph-t">Posteos de Contenidos <span class="muted">(${posts.length})</span></h4>${postsHtml}
   ${paid?`<h4 class="cf-ph-t" style="margin-top:20px">Piezas solo para pauta <span class="muted">(${only.length})</span></h4>
   ${only.length?`<div class="cf-ads">${only.map(adCard).join('')}</div>`:`<p class="small muted">No hay piezas solo para pauta. Hacen falta solo si el anuncio no se publica en el perfil: ahí cargás su imagen o video, el texto y el botón, y ves cómo queda.</p>`}`:''}</section>`;
}
function campAdForm(c,aid){
  const ex=aid?(c.ads||[]).find(x=>x.id===aid):null, google=cfSource(c)==='google';
  const a=ex?JSON.parse(JSON.stringify(ex)):{id:uid(),name:'',format:google?'Búsqueda':'Imagen',text:'',title:'',desc:'',button:'Más información',url:'',contentId:'',media:[]};
  if(!a.url){ const web=((M().kits||{}).__marca||{info:{}}).info.web||''; if(web) a.url=web; }
  const posts=M().contents.filter(x=>x.brand===c.brand&&!['Blog','Email'].includes(x.channel)).sort((x,y)=>String(y.date).localeCompare(String(x.date)));
  const cloud=typeof cloudCo==='function'&&cloudCo();
  const draw=()=>{ modal(ex?(ex.contentId?'Editar anuncio':'Editar pieza solo para pauta'):'Nueva pieza solo para pauta',`<div class="cf-adform"><div>
    ${F('an','Nombre del anuncio',`value="${esc(a.name)}" maxlength="80" placeholder="Ej.: Video 15s · dueñas de negocio"`,'Usá el mismo nombre que en la plataforma: así el link lo identifica.')}
    ${google?'':`<div class="form-grid"><div class="field"><label for="af">Formato</label><select class="select" id="af">${CF_FMT_META.map(f=>`<option ${f===a.format?'selected':''}>${f}</option>`).join('')}</select></div><div class="field"><label for="ab">Botón</label><select class="select" id="ab">${CF_BTN.map(f=>`<option ${f===a.button?'selected':''}>${f}</option>`).join('')}</select></div></div>
     ${ex&&ex.contentId?`<div class="field"><label for="ac">Posteo que se pauta</label>`:'<div hidden>'}<select class="select" id="ac"><option value="">No, subo las piezas acá</option>${posts.map(p=>`<option value="${p.id}" ${p.id===a.contentId?'selected':''}>${esc(p.title)} · ${esc(p.format)} · ${fdate(p.date)}</option>`).join('')}</select><span class="hint">Toma sus imágenes o video y su texto. Si elegís «No», queda como pieza solo para pauta.</span></div>
     ${a.contentId?'':`<div class="field"><span class="label">Imagen o video</span>${cloud?`<div class="upload" id="adup" role="button" tabindex="0">${ic('upload')} Subir imagen o video</div><ul class="small" id="adprog" style="list-style:none;margin-top:6px"></ul>`:'<span class="small muted">Las piezas se suben en la versión en la nube.</span>'}${(a.media||[]).length?`<div class="cf-mlist">${a.media.map((f,i)=>`<span class="badge">${esc(f.n)} <button type="button" class="icon-btn" data-admrm="${i}" aria-label="Quitar ${esc(f.n)}">${ic('x')}</button></span>`).join('')}</div>`:''}</div>`}`}
    <div class="field"><label for="at">${google?'Descripción':'Texto principal'}</label><textarea class="input" id="at" rows="3" maxlength="${google?90:2200}">${esc(google?a.desc:a.text)}</textarea>${google?'<span class="hint">Hasta 90 caracteres.</span>':''}</div>
    ${F('ati',google?'Título':'Título (debajo de la imagen)',`value="${esc(a.title)}" maxlength="${google?30:80}"`,google?'Hasta 30 caracteres. Google combina varios títulos; acá cargás el principal.':'')}
    ${F('au','Link de destino',`value="${esc(a.url)}" inputmode="url" maxlength="300" placeholder="https://www.tusitio.com/pagina"`,'Brandazo le agrega el código de seguimiento.')}
   </div><div><div class="small muted" style="margin-bottom:6px">Vista previa</div><div class="cf-prev" id="adpv">${cfAdPreview(c,a,a.format==='Historia'?'story':'feed')}</div></div></div>`,
   `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="adok">${ex?'Guardar':'Agregar pieza'}</button>`,{cls:'modal-lg'});
   layerDirty=true;
   const read=()=>{ a.name=$('#an').value.trim(); const t=$('#at').value; if(google) a.desc=t; else a.text=t; a.title=$('#ati').value.trim(); a.url=$('#au').value.trim(); if($('#af')) a.format=$('#af').value; if($('#ab')) a.button=$('#ab').value; };
   const pv=()=>{ read(); $('#adpv').innerHTML=cfAdPreview(c,a,a.format==='Historia'?'story':'feed'); };
   $$('#layer #an,#layer #at,#layer #ati,#layer #au').forEach(i=>i.oninput=pv); $$('#layer #af,#layer #ab').forEach(i=>i.onchange=pv);
   const ac=$('#ac'); if(ac) ac.onchange=()=>{ read(); a.contentId=ac.value; const ct=M().contents.find(x=>x.id===a.contentId); if(ct){ if(!a.text) a.text=ct.copy||''; if(!a.name) a.name=ct.title||''; if(ct.format==='Historia') a.format='Historia'; else if(ct.format==='Carrusel') a.format='Carrusel'; else if(['Reel','Video'].includes(ct.format)) a.format='Video'; } draw(); };
   $$('#layer [data-admrm]').forEach(b=>b.onclick=()=>{ read(); a.media.splice(+b.dataset.admrm,1); draw(); });
   const up=$('#adup'); if(up){ const go3=async files=>{ read(); files=[...files].filter(Boolean); let n=0, last='';
       for(const f of files){ if(!/^(image|video)\//.test(f.type)){ last=`«${f.name}» no es una imagen ni un video`; continue; } const li=document.createElement('li'); li.textContent=`${f.name} · 0 %`; $('#adprog').appendChild(li);
         try{ const r=await uploadContentFile('anuncio-'+a.id,f,p=>{ li.textContent=`${f.name} · ${Math.round(p*100)} %`; }); a.media.push(r); n++; }catch(e){ last=e.message; li.textContent=`${f.name} · no se pudo`; } }
       if(n) draw(); if(last) toast(last); };
     up.onclick=async()=>go3(await pickFiles(true,'image/*,video/*')); up.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); up.click(); } }; }
   $('#adok').onclick=()=>{ read(); c=cfLive(c); let ok=fieldErr($('#an'),!a.name?'Poné un nombre al anuncio':(c.ads||[]).some(x=>x.id!==a.id&&x.name.toLowerCase()===a.name.toLowerCase())?'Ya hay un anuncio con ese nombre en la campaña':'');
     if(a.url&&!cfHost(a.url)) ok=fieldErr($('#au'),'Revisá el link: tiene que ser una dirección web')&&ok;
     if(a.url&&/^(javascript|data|vbscript):/i.test(a.url)) ok=fieldErr($('#au'),'Ese link no es válido')&&ok;
     if(google&&!a.title) ok=fieldErr($('#ati'),'Poné el título del anuncio')&&ok; if(!ok) return;
     if(a.contentId){ a.media=[]; const ct=M().contents.find(x=>x.id===a.contentId); if(ct&&!ct.campaign) ct.campaign=c.id; }
     c.ads=c.ads||[]; const i=c.ads.findIndex(x=>x.id===a.id); if(i>=0) c.ads[i]=a; else c.ads.push(a);
     logAct(`${ex?'Editaste':'Agregaste'} el anuncio ${a.name} en ${c.name}`); layerDirty=false; closeLayer(); render(); toast(ex?'Guardado':'Pieza agregada'); };
  };
  draw();
}
function campAdDelete(c,aid){ const a=(c.ads||[]).find(x=>x.id===aid); if(!a) return;
  modal('Borrar anuncio',`<p>Vas a borrar el anuncio <b>${esc(a.name)}</b> de esta campaña. ${a.contentId?'El posteo de Contenidos no se borra.':''}</p>`,`<button class="btn" data-close>Cancelar</button><button class="btn btn-danger" id="addok">Borrar anuncio</button>`);
  $('#addok').onclick=()=>{ c=cfLive(c); c.ads=(c.ads||[]).filter(x=>x.id!==a.id); (a.media||[]).forEach(f=>{ if(f.path&&typeof fbSt==='object'&&fbSt) fbSt.ref(f.path).delete().catch(()=>{}); }); logAct(`Borraste el anuncio ${a.name} de ${c.name}`); closeLayer(); render(); toast('Anuncio borrado'); }; }

/* ---------- Exportar (CSV real, se abre en Excel) ---------- */
const cfMoneyCsv=minor=>minor==null?'':(minor/100).toFixed(2).replace('.',',');
function campExportList(list){
  const rows=[['Campaña','Unidad','Origen','Tipo','Objetivo','Estado','Inicio','Fin','Presupuesto (ARS)','Inversión (ARS)','Alcance','Impresiones','Clics','Resultados (según la plataforma)','Qué es el resultado','Valor de conversiones según la plataforma (ARS)','Código de seguimiento']];
  list.forEach(c=>{ const r=c.results||[], hasR=r.length>0; rows.push([c.name,c.brand,cfSrcName(c),c.type,c.objective,c.status,cfDateFull(c.start),cfDateFull(c.end),c.budget?cfMoneyCsv(Math.round(c.budget*100)):'',hasR||c.spent?cfMoneyCsv(Math.round((+c.spent||0)*100)):'',c.m.reach||(hasR?0:''),c.m.impr||(hasR?0:''),c.m.clicks||(hasR?0:''),c.m.conv||(hasR?0:''),[...new Set(r.map(x=>x.convLabel).filter(Boolean))].join(' / '),c.m.revenue?cfMoneyCsv(Math.round(c.m.revenue*100)):'',campCode(c)]); });
  downloadCsv(`campanas-${cfToday()}.csv`,rows);
}
function campExportOne(c){
  const p=campProven(c);
  const rows=[['Campaña',c.name],['Unidad',c.brand],['Origen',cfSrcName(c)],['Tipo',c.type],['Objetivo',c.objective],['Estado',c.status],['Fechas',`${cfDateFull(c.start)} al ${cfDateFull(c.end)}`],['Presupuesto (ARS)',c.budget?cfMoneyCsv(Math.round(c.budget*100)):''],['Inversión cargada (ARS)',cfMoneyCsv(Math.round((+c.spent||0)*100))],['Código de seguimiento',campCode(c)],
    ['Ventas comprobadas (ARS)',p?cfMoneyCsv(p.minor):'Sin datos'],['Cantidad comprobada',p?`${p.n} ${p.what}`:'Sin datos'],[],
    ['Resultados por período (según la plataforma)'],['Desde','Hasta','Origen','Inversión (ARS)','Moneda original','Importe original','Tipo de cambio','Alcance','Impresiones','Clics','Resultados','Qué es el resultado','Valor de conversiones (ARS)','Cargado por','Archivo']];
  (c.results||[]).slice().sort((a,b)=>a.from.localeCompare(b.from)).forEach(x=>rows.push([cfDateFull(x.from),cfDateFull(x.to),x.origin==='csv'?'Archivo':'A mano',cfMoneyCsv(x.spendMinor),x.currency||'ARS',x.origMinor!=null?cfMoneyCsv(x.origMinor):'',x.rate||'',x.reach??'',x.impr??'',x.clicks??'',x.conv??'',x.convLabel||'',cfMoneyCsv(x.valueMinor),x.by||'',x.file||'']));
  // Qué se pauta: posteos publicados (una sola vez, aunque un anuncio viejo los use) y piezas solo para pauta
  const pIds=new Set(M().contents.filter(x=>x.campaign===c.id).map(x=>x.id)); (c.ads||[]).forEach(a=>{ if(a.contentId) pIds.add(a.contentId); });
  const pList=M().contents.filter(x=>pIds.has(x.id)).sort((a,b)=>String(a.date).localeCompare(String(b.date))), only=(c.ads||[]).filter(a=>!a.contentId);
  if(pList.length){ rows.push([],['Posteos de Contenidos'],['Pieza','Fecha','Canal','Formato','Estado','Alcance']); pList.forEach(x=>rows.push([x.title||'',x.date||'',x.channel||'',x.format||'',x.status||'',x.metrics&&x.metrics.reach!=null?x.metrics.reach:''])); }
  if(only.length){ rows.push([],['Piezas solo para pauta'],['Nombre','Formato','Título','Texto','Botón','Link con seguimiento']); only.forEach(a=>rows.push([a.name,a.format||'',a.title||'',a.text||a.desc||'',a.button||'',cfAdUrl(c,a)])); }
  downloadCsv(`campana-${campCode(c)}-${cfToday()}.csv`,rows);
}
function campExportCompare(){
  const cs=[...campSel].map(id=>M().campaigns.find(c=>c.id===id)).filter(Boolean);
  const f=[['Inversión (ARS)',c=>cfMoneyCsv(Math.round((+c.spent||0)*100))],['Alcance',c=>c.m.reach||''],['Clics',c=>c.m.clicks||''],['CTR (%)',c=>campMetrics(c).ctr?campMetrics(c).ctr.toFixed(2).replace('.',','):''],['Resultados (según la plataforma)',c=>c.m.conv||''],['Costo por resultado (ARS)',c=>campMetrics(c).cpa?cfMoneyCsv(Math.round(campMetrics(c).cpa*100)):''],['ROAS según la plataforma',c=>campMetrics(c).roas?campMetrics(c).roas.toFixed(2).replace('.',','):'']];
  downloadCsv(`comparar-campanas-${cfToday()}.csv`,[['Métrica',...cs.map(c=>c.name)],...f.map(([l,g])=>[l,...cs.map(g)])]);
}

/* ---------- Listado: estado por fechas, origen, importar y exportar ---------- */
(function(){
  // Se envuelve lo que ya tiene VIEWS (incluye el «solo lectura» de 35-roles), no la función suelta
  const _v=VIEWS.campanas.view;
  VIEWS.campanas.view=function(id){
    const m=M(); m.campaigns.forEach(c=>campAutoStatus(c));
    let h=_v.apply(this,arguments); if(id) return h;
    if(!m.campaigns.length) return cfCanEdit()?h.replace(/(<button class="btn btn-primary" data-newcamp>[\s\S]*?<\/button>)/,`$1<button class="btn" id="cfimp">${ic('upload')} Importar desde Meta o Google</button>`).replace('Definí objetivo, fechas, presupuesto y audiencia, y asociá los contenidos que la componen.','Creala acá, o importá las que ya tenés en Meta o Google con el archivo que descargás de la plataforma.'):h;
    h=h.replace('<button class="btn btn-sm" id="exp">',`<button class="btn btn-sm" id="cfimp">${ic('upload')} Importar de Meta o Google</button><button class="btn btn-sm" id="exp" data-ro-ok>`).replace('Exportar reporte</button>','Exportar</button>');
    if(cfCanEdit()){ const vis=m.campaigns.filter(x=>inBrand(x)&&(!campFilt.status||x.status===campFilt.status)&&(!campFilt.segment||x.segment===campFilt.segment)), all=vis.length&&vis.every(x=>campSel.has(x.id));
      h=h.replace('<th style="width:36px"><span class="sr">Seleccionar</span></th>',`<th style="width:36px"><input type="checkbox" class="row-check" id="cfselall" ${all?'checked':''} aria-label="Elegir todas las campañas"></th>`);
      if(campSel.size) h=h.replace('<span class="grow"></span>',`<span class="grow"></span><button class="btn btn-sm" id="cfobjsel">${ic('target')} Asignar objetivo</button><button class="btn btn-sm cf-del" id="cfdelsel">${ic('trash')} Borrar ${campSel.size===1?'la elegida':`las ${campSel.size} elegidas`}</button>`); }
    h=h.replace('<span class="est" title="Atribución por UTM y última interacción">estimado</span>','<span class="est" title="Valor de conversiones que informa la plataforma ÷ inversión cargada">según la plataforma</span>');
    return h; };
  const _b=VIEWS.campanas.bind;
  VIEWS.campanas.bind=function(id){ _b.apply(this,arguments);
    const m=M(), c=id?m.campaigns.find(x=>x.id===id):null, on=(s,f)=>{ const e=$(s); if(e) e.onclick=f; };
    [$('#newcamp'),...$$('[data-newcamp]')].filter(Boolean).forEach(b=>b.onclick=()=>campForm(null));
    if(id==='comparar'){ on('#exp',campExportCompare); return; }
    if(!c&&!m.campaigns.length){ on('#cfimp',()=>campImport(null)); return; }
    if(!c){ const sync=()=>{ const b=$('#cmp'); if(b){ const n=campSel.size; b.disabled=n<2||n>3; b.title=n>3?'Para comparar elegí 2 o 3 campañas':n<2?'Elegí 2 o 3 campañas':''; } };
      $$('[data-sel]').forEach(cb=>cb.onchange=()=>{ cb.checked?campSel.add(cb.dataset.sel):campSel.delete(cb.dataset.sel); render(); });
      const sa=$('#cfselall'); if(sa) sa.onchange=()=>{ const vis=$$('[data-sel]').map(x=>x.dataset.sel); vis.forEach(id=>sa.checked?campSel.add(id):campSel.delete(id)); render(); };
      on('#cfdelsel',()=>campDeleteMany([...campSel])); on('#cfobjsel',()=>campObjMany([...campSel])); sync();
      on('#exp',()=>{ const list=m.campaigns.filter(x=>inBrand(x)&&(!campFilt.status||x.status===campFilt.status)&&(!campFilt.segment||x.segment===campFilt.segment)); campExportList(list); }); on('#cfimp',()=>campImport(null)); return; }
    on('#exp',()=>campExportOne(c)); on('#cfedit',()=>campForm(c)); on('#resadd',()=>campResultForm(c)); on('#resimp',()=>campImport(c)); on('#adadd',()=>campAdForm(c));
    on('#cfactivate',()=>{ c.status='Activa'; campAutoStatus(c); logAct(`Activaste la campaña ${c.name}`); render(); toast(c.status==='Programada'?`Campaña programada: empieza el ${fdate(c.start)}`:'Campaña activa'); });
    on('#cfdup',()=>campDuplicate(c)); on('#cfdel',()=>campDelete(c));
    $$('[data-resedit]').forEach(b=>b.onclick=()=>campResultForm(c,b.dataset.resedit));
    $$('[data-resdel]').forEach(b=>b.onclick=()=>campResultDelete(c,b.dataset.resdel));
    $$('[data-adedit]').forEach(b=>b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); campAdForm(c,b.dataset.adedit); });
    $$('[data-addel]').forEach(b=>b.onclick=()=>campAdDelete(c,b.dataset.addel));
    $$('[data-admode]').forEach(b=>b.onclick=()=>{ const [aid,mode]=b.dataset.admode.split('|'), a=(c.ads||[]).find(x=>x.id===aid); if(!a) return; const box=$(`[data-adprev="${aid}"]`); if(box) box.innerHTML=cfAdPreview(c,{...a,format:mode==='story'?'Historia':(a.format==='Historia'?'Imagen':a.format)},mode); b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); });
    $$('[data-cfpix]').forEach(b=>b.onclick=()=>{ brandModal(+b.dataset.cfpix,{pixels:true}); setTimeout(()=>{ const f=$(cfSource(c)==='google'?'#bgt':'#bpx'); if(f) f.focus(); },60); });
  };
})();
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('[data-cfcopy]'); if(!b) return; const i=document.getElementById(b.dataset.cfcopy); if(!i) return; i.select();
  try{ navigator.clipboard.writeText(i.value).then(()=>toast('Copiado'),()=>toast('Seleccioná el texto y copialo')); }catch(_){ toast('Seleccioná el texto y copialo'); } });

/* ---------- Unidad de negocio: píxel de Meta y etiqueta de Google (y no perder campos al editar) ---------- */
(function(){
  const _bm=brandModal;
  brandModal=function(i,opts){
    const edit=i!=null, prev=edit&&S.brands[i]?{...S.brands[i]}:null;
    const r=_bm(i); const ok=$('#ok'), body=$('#layer .modal-body'); if(!ok||!body||!$('#bnm')) return r;
    const b=prev||{};
    body.insertAdjacentHTML('beforeend',`<details class="cf-pixels" ${b.pixelMeta||b.googleTag||(opts&&opts.pixels)?'open':''}><summary class="small"><b>Medición en tu web</b> <span class="muted">(opcional)</span></summary>
      <p class="small muted" style="margin:8px 0">Los ID que tenés instalados en la web de esta unidad. Las campañas avisan si faltan. Brandazo no los instala por vos.</p>
      ${F('bpx','ID del píxel de Meta',`value="${esc(b.pixelMeta||'')}" inputmode="numeric" maxlength="20" placeholder="Ej.: 123456789012345"`,'Administrador de eventos → Orígenes de datos.')}
      ${F('bgt','Etiqueta de Google',`value="${esc(b.googleTag||'')}" maxlength="20" placeholder="Ej.: G-AB12CD34EF o AW-123456789"`,'Google Analytics o Google Ads → Etiqueta de Google.')}</details>`);
    const orig=ok.onclick;
    ok.onclick=async ev=>{ const px=$('#bpx').value.replace(/\s/g,''), gt=$('#bgt').value.trim().toUpperCase();
      let good=fieldErr($('#bpx'),px&&!/^\d{10,20}$/.test(px)?'El ID del píxel son solo números (entre 10 y 20)':'');
      good=fieldErr($('#bgt'),gt&&!/^(G|AW|GT|DC)-[A-Z0-9]{4,16}$/.test(gt)?'Tiene que empezar con G-, AW- o GT- (por ejemplo G-AB12CD34EF)':'')&&good; if(!good) return;
      const n0=S.brands.length; await orig(ev);
      const idx=edit?i:(S.brands.length>n0?S.brands.length-1:-1); if(idx<0||!S.brands[idx]) return;
      if(edit&&prev){ Object.keys(prev).forEach(k=>{ if(!['name','color'].includes(k)&&S.brands[idx][k]===undefined) S.brands[idx][k]=prev[k]; }); }
      if(px) S.brands[idx].pixelMeta=px; else delete S.brands[idx].pixelMeta;
      if(gt) S.brands[idx].googleTag=gt; else delete S.brands[idx].googleTag;
      if(location.hash.startsWith('#/app/campanas')) render(); };
    return r; };
})();
