/* =====================================================================
   CONTENIDOS → APROBACIONES · TAMBIÉN LOS CONTENIDOS EN «REVISIÓN»
   Los contenidos que pasan a «Revisión» (copy y piezas listos) aparecen en la bandeja de Aprobaciones,
   con su número en la solapa, igual que las ideas presentadas en las planificaciones.
   «Revisar» abre el contenido con «Aprobar» y «Pedir cambios» (lo de siempre).
   ===================================================================== */
const revList=()=>M().contents.filter(c=>c.status==='Revisión'&&inBrand(c)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
(function(){
  if(typeof vApprovals!=='function'||typeof edPendingCount!=='function') return;
  const _n=edPendingCount; edPendingCount=function(){ return _n()+revList().length; };
  const _v=vApprovals, _b=bApprovals;
  vApprovals=function(){ let h=_v(); const l=revList();
    const thumb=c=>{ const f=(c.files||[]).find(x=>x.url&&(x.t==='image'||/^image\//.test(x.contentType||''))); const v=(c.files||[]).find(x=>x.t==='video');
      return `<span class="rv-th" style="background:${brandOf(c.brand).color}${f?`;background-image:url('${esc(f.url)}')`:''}">${f?'':ic(v?'video':fmtIcon(c.format))}</span>`; };
    const sec=`<section style="margin-bottom:24px"><h3 style="margin-bottom:12px">Contenidos en revisión <span class="small muted">(${l.length})</span></h3>
      ${l.length?`<div class="card" style="padding:4px 20px">${l.map(c=>`<div class="ed-adj rv-row">${thumb(c)}<div style="flex:1;min-width:0"><b>${esc(c.title||'Sin título')}</b>
          <div class="small muted">${esc(c.brand)} · ${esc(c.channel)} · ${esc(c.format)} · ${fdate(c.date)}${c.time?' '+esc(c.time):''} · ${esc(c.owner||'—')}${(c.files||[]).length?` · ${c.files.length} pieza${c.files.length>1?'s':''}`:''}</div></div>
          <button class="btn btn-sm btn-primary" data-arev="${esc(c.id)}">Revisar</button></div>`).join('')}</div>`
        :`<div class="card empty" style="padding:20px"><p class="muted small">No hay contenidos esperando revisión${curBrand()?` en ${esc(curBrand().name)}`:''}. Aparecen acá cuando alguien toca «Enviar a revisión».</p></div>`}</section>`;
    const i=h.indexOf('<section'); h=i>=0?h.slice(0,i)+sec+h.slice(i):h+sec;
    return h.replace('Planificaciones e ideas que esperan aprobación estratégica.','Contenidos para revisar e ideas de las planificaciones que esperan aprobación.')
      .replace('<p class="small muted">La aprobación creativa de copys y piezas se suma a esta bandeja en la Fase 2.</p>','')
      .replace('<h3 style="margin-bottom:12px">Para aprobar <span','<h3 style="margin-bottom:12px">Ideas para aprobar <span'); };
  bApprovals=function(){ _b(); $$('[data-arev]').forEach(b=>b.onclick=()=>{ const c=M().contents.find(x=>x.id===b.dataset.arev); if(c) contentEditor(c); }); };
  if(typeof VIEWS!=='undefined'&&VIEWS.contenidos){ /* la vista usa vApprovals/bApprovals por nombre: no hace falta reasignar */ }
})();
