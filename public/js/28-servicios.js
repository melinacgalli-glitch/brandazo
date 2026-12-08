/* =====================================================================
   SERVICIOS DE PAGO ÚNICO (p. ej. una consultoría), en pesos o en dólares
   - Catálogo: M().services = [{id, name, priceMinor, currency:'ARS'|'USD', brand}] (Configuración → Productos y servicios).
   - Venta: un pago, y la persona pasa a Cliente. La guarda el servidor (enrollments con type:'servicio', currency).
   - Lo que se vende en dólares se muestra y se suma en dólares: nunca se mezcla con los pesos.
   ===================================================================== */
const svcList=()=>{ const m=M(); m.services=m.services||[]; return m.services; };
const svcFmt=(m,cur)=>cur==='USD'?'USD '+((m||0)/100).toLocaleString('es-AR',{maximumFractionDigits:2}):evMoney(m||0);
function svcForm(i,unit){ const list=svcList(), edit=i!=null, s=edit?list[i]:{name:'',priceMinor:null,currency:'ARS',brand:unit||(S.brands[0]||{}).name||''};
  modal(edit?'Editar servicio':'Nuevo servicio',`<p class="small muted" style="margin-bottom:12px">Un servicio que se paga una sola vez (por ejemplo, una consultoría).</p>
    ${S.brands.length>1?`<div class="field"><label for="svu">Unidad</label><select class="select" id="svu">${S.brands.map(b=>`<option ${b.name===s.brand?'selected':''}>${esc(b.name)}</option>`).join('')}</select></div>`:''}
    ${F('svn','Nombre',`value="${esc(s.name)}" maxlength="120" placeholder="Ej.: Consultoría 1:1 · programa de 4 semanas"`)}
    <div class="form-grid"><div class="field"><label for="svc">Moneda</label><select class="select" id="svc"><option value="ARS" ${s.currency!=='USD'?'selected':''}>Pesos ($)</option><option value="USD" ${s.currency==='USD'?'selected':''}>Dólares (USD)</option></select></div>
    <div class="field"><label for="svp">Precio</label><input class="input" id="svp" inputmode="decimal" style="text-align:right" value="${s.priceMinor?evPesos(s.priceMinor):''}" placeholder="Ej.: 390"><span class="err" role="alert"></span></div></div>`,
    `<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="svok">${edit?'Guardar':'Agregar servicio'}</button>`);
  $('#svok').onclick=()=>{ const n=$('#svn'), v=n.value.trim(), pr=evParseMoney($('#svp').value);
    if(![fieldErr(n,!v?'Escribí el nombre':list.some((x,j)=>j!==i&&x.name.toLowerCase()===v.toLowerCase())?'Ya hay un servicio con ese nombre':''),fieldErr($('#svp'),!pr?'Escribí el precio':'')].every(Boolean)) return;
    const o={id:edit?s.id:uid(),name:v,priceMinor:pr,currency:$('#svc').value==='USD'?'USD':'ARS',brand:$('#svu')?$('#svu').value:s.brand,active:true};
    if(edit) list[i]=o; else list.push(o); layerDirty=false; closeLayer(); render(); toast(edit?'Servicio guardado':`Servicio «${v}» agregado`); };
}
function svcSaleForm(pre={},svcId){ const list=svcList(); if(!list.length){ toast('Primero cargá el servicio en Configuración → Productos y servicios'); return svcForm(); }
  modal('Venta de un servicio',`${lcContactFields()}
    <div class="field"><label for="ssv">Servicio</label><select class="select" id="ssv">${list.map(s=>`<option value="${s.id}" ${s.id===svcId?'selected':''}>${esc(s.name)} · ${svcFmt(s.priceMinor,s.currency)}${S.brands.length>1?' · '+esc(s.brand):''}</option>`).join('')}</select></div>
    <div class="form-grid"><div class="field"><label for="ssa">Importe pagado <span id="sscur" class="muted"></span></label><input class="input" id="ssa" inputmode="decimal" style="text-align:right"><span class="hint small muted">Cambialo si tuvo descuento.</span><span class="err" role="alert"></span></div>
      ${F('ssd','Fecha de pago',`type="date" max="${ymd()}" value="${ymd()}"`)}</div>
    <div class="form-grid"><div class="field"><label for="ssm">Forma de pago</label><select class="select" id="ssm"><option value="transferencia">Transferencia</option><option value="mercadopago">Mercado Pago</option><option value="efectivo">Efectivo</option><option value="otro">Otro</option></select></div>
      ${F('ssr','N.º de operación (opcional)','maxlength="80"')}</div>
    ${F('ssn','Notas (opcional)','maxlength="1000"')}`,`<button class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="ssok">Registrar venta</button>`);
  lcBindContact(pre);
  const sync=()=>{ const s=list.find(x=>x.id===$('#ssv').value); $('#ssa').value=evPesos(s.priceMinor); $('#sscur').textContent=s.currency==='USD'?'(en dólares)':'(en pesos)'; };
  $('#ssv').onchange=sync; sync();
  $('#ssok').onclick=async e=>{ const ct=lcCheckContact(), am=evParseMoney($('#ssa').value), d=$('#ssd').value;
    if(![!!ct,fieldErr($('#ssa'),!am?'Revisá el importe':''),fieldErr($('#ssd'),!d?'Elegí la fecha de pago':d>ymd()?'No puede ser futura':'')].every(Boolean)) return;
    const s=list.find(x=>x.id===$('#ssv').value), b=e.currentTarget; b.classList.add('is-loading'); b.disabled=true;
    try{ const {ok,j}=await lcPost({kind:'enrollment',brand:s.brand,contact:ct,enr:{type:'servicio',courseId:s.id,courseName:s.name,amountMinor:am,currency:s.currency,paidDate:d,payMethod:$('#ssm').value,payRef:$('#ssr').value.trim(),notes:$('#ssn').value.trim()}});
      if(!ok){ lcErrors(j,{'contact.name':'#mnn','contact.phone':'#mnp','contact.email':'#mne','enr.amountMinor':'#ssa','enr.paidDate':'#ssd'}); b.classList.remove('is-loading'); b.disabled=false; return; }
      layerDirty=false; closeLayer(); render(); toast(`Venta registrada: ${s.name} · ${svcFmt(am,s.currency)}${j.match==='new'?' · contacto nuevo':''}`); }
    catch(_){ b.classList.remove('is-loading'); b.disabled=false; toast('Sin conexión: no se guardó.'); } };
}

/* Catálogo: sección «Servicios» en cada unidad */
(function(){
  if(typeof cfgCatalogo!=='function') return;
  const _c=cfgCatalogo, _b=bCatalogo;
  cfgCatalogo=function(){ let h=_c(); const list=svcList();
    S.brands.forEach(b=>{ const mine=list.map((s,i)=>[s,i]).filter(([s])=>s.brand===b.name);
      const sec=mine.length?`<h4 class="vr-sub">Servicios (pago único)</h4>${mine.map(([s,i])=>`<div class="settings-row"><div style="flex:1;min-width:0"><b>${esc(s.name)}</b><div class="small muted">${s.currency==='USD'?'En dólares':'En pesos'}</div></div><div class="num" style="white-space:nowrap">${svcFmt(s.priceMinor,s.currency)}</div><button class="btn btn-sm" data-csv="${i}">Editar</button><button class="btn btn-sm btn-primary" data-csvsale="${esc(s.id)}">Registrar venta</button></div>`).join('')}`:'';
      const anchor=`<button class="btn btn-sm" data-cnewpl="${esc(b.name)}">`; const k=h.indexOf(anchor); if(k<0) return;
      const start=h.lastIndexOf('<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">',k);
      h=h.slice(0,start)+sec+h.slice(start,k)+`<button class="btn btn-sm" data-cnewsv="${esc(b.name)}">${ic('plus')} Servicio</button>`+h.slice(k); });
    return h.replace('Los planes y cursos se cargan acá','Los planes, cursos y servicios se cargan acá'); };
  bCatalogo=function(){ _b(); $$('[data-csv]').forEach(x=>x.onclick=()=>svcForm(+x.dataset.csv)); $$('[data-cnewsv]').forEach(x=>x.onclick=()=>svcForm(null,x.dataset.cnewsv)); $$('[data-csvsale]').forEach(x=>x.onclick=()=>svcSaleForm({},x.dataset.csvsale)); };
})();

/* Ficha del contacto: servicios comprados y «Registrar venta» → Servicio */
(function(){
  if(typeof evContacto!=='function') return;
  const _ec=evContacto;
  evContacto=function(id){ _ec(id); const l=SVC.items.filter(x=>x.contactId===id), body=$('#layer .drawer [style*="overflow:auto"]'); if(!body||!l.length) return;
    const s=document.createElement('section'); s.className='card';
    s.innerHTML=`<h3 style="margin-bottom:12px">Servicios (${l.length})</h3>${l.map(x=>{ const [sl,sc]=ENR_ST[x.status]||[x.status,'']; return `<div class="settings-row" style="gap:12px;align-items:center"><div style="flex:1;min-width:0"><b>${esc(x.courseName)}</b><div class="small muted">${esc(x.brand)} · ${evDate(x.paidDate)}${x.payMethod?` · ${esc(x.payMethod)}`:''}${x.payRef?` · op. ${esc(x.payRef)}`:''}</div></div><span class="badge ${sc}">${sl}</span><b class="mono">${svcFmt(x.amountMinor,x.currency)}</b>${x.status==='paid'?`<button class="btn btn-sm" data-svccancel="${esc(x.id)}">Anular</button>`:''}</div>`; }).join('')}`;
    body.appendChild(s);
    $$('#layer [data-svccancel]').forEach(b=>b.onclick=()=>{ const r=SVC.items.find(x=>x.id===b.dataset.svccancel); if(r) lcStatus('enr-status',r,'cancelled','Anular la venta'); });
  };
  new MutationObserver(()=>{ const box=$('#layer [data-rs="inscripcion"]'); if(!box||$('#layer [data-rs="servicio"]')) return;
    box.insertAdjacentHTML('afterend',`<button type="button" class="btn" data-rs="servicio">${ic('check')} Servicio (pago único)</button>`);
    $('#layer [data-rs="servicio"]').onclick=()=>{ const pre=window.__lcPre||{}; closeLayer(); svcSaleForm(pre); };
  }).observe(document.getElementById('layer'),{childList:true,subtree:true});
})();
