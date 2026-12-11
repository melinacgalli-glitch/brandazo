/* =====================================================================
   CONTENIDOS · DUEÑO O ADMIN PUEDEN SALTEAR LA APROBACIÓN DE LA IDEA
   El circuito normal sigue igual para el equipo (una idea pasa a producción cuando se aprueba en su planificación).
   Dueño o Admin, además, pueden «Pasar a producción» o «Marcar como publicado» directamente:
   queda registrada su aprobación (ideaApproval.direct = true) en el contenido.
   Desde Borrador, Revisión o Aprobado también pueden marcar como publicado (p. ej. si ya se publicó a mano).
   ===================================================================== */
const pdAdmin=()=>['Dueño','Admin'].includes((S.company||{}).myRole)||!(S.company&&S.company.cloud);
let pdCur=null;   // el contenido que está abierto en el editor (la copia de trabajo)
(function(){
  if(typeof flowActions!=='function') return;
  const _f=flowActions;
  flowActions=function(c){ pdCur=c; const h=_f(c); if(!pdAdmin()) return h;
    if(c.status==='Idea'&&c.ideaSt!=='aprobada')
      return `<span class="small muted ed-flow-note">Como ${esc(roleLabel((S.company||{}).myRole||'Dueño'))}, podés pasarla sin la aprobación de la planificación.</span><button class="btn" data-act="save">Guardar idea</button><button class="btn" data-act="draft" data-pdok>Pasar a producción</button><button class="btn btn-primary" data-act="publish" data-pdok>Marcar como publicado</button>`;
    if(['Borrador','Revisión','Aprobado'].includes(c.status)) return h+`<button class="btn" data-act="publish" data-pdok>Marcar como publicado</button>`;
    return h; };
  // Antes de que el editor guarde: dejar registrada la aprobación de quien lo hace
  document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('#layer [data-pdok]'); if(!b||!pdCur||!pdAdmin()) return;
    if(pdCur.ideaSt!=='aprobada'){ pdCur.ideaSt='aprobada'; pdCur.ideaApproval={by:S.user.name,onBehalfOf:null,at:new Date().toISOString(),version:pdCur.ideaVersion||1,direct:true}; } },true);
})();
