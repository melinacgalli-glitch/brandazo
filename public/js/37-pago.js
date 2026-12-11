/* =====================================================================
   PAGO DE PLANES CON LINK DE MERCADO PAGO (11/12/2026)
   - Links de pago que generó Melina en Mercado Pago, uno por plan (confirmado por ella: Emprendé, Equipo, Pro).
   - El pago NO activa el plan solo: no hay aviso automático de Mercado Pago todavía. Quien paga avisa con un mail
     (empresa, plan y email ya completos) y la plataforma activa el plan a mano. La pantalla lo dice tal cual.
   - Solo Dueño o Admin pueden pagar el plan de la empresa.
   ===================================================================== */
const BZ_PAGO={emprende:'https://mpago.la/265e8G4',equipo:'https://mpago.la/1Ge9xru',pro:'https://mpago.la/2K7f9nE'};
function bzPayBtn(p,curK,bp){ const url=BZ_PAGO[p.k]; if(!url||!S.company||!S.company.cloud) return '';
  if(p.k===curK&&bp&&bp.status==='activo') return '';
  return `<button class="btn ${p.top?'btn-primary':''} bz-pay" data-bzpay="${p.k}" style="width:100%;margin-top:12px">${p.k===curK?'Pagar mi plan':'Pasar a '+esc(p.n)}</button>`; }
function bzPayModal(k){ const p=BZ_PLANES.find(x=>x.k===k), url=BZ_PAGO[k]; if(!p||!url) return;
  if(!bzCan('empresa')){ toast('Solo el Dueño o un Admin pueden cambiar el plan de la empresa'); return; }
  const c=S.company, who=(C.user&&C.user.email)||'';
  const subj=`Pagué el plan ${p.n} de Brandazo · ${c.name}`;
  const body=`Hola, ya pagué el plan ${p.n} con Mercado Pago.\n\nEmpresa: ${c.name}\nCódigo de la empresa: ${c.tid}\nMi email en Brandazo: ${who}\nNombre o email de la cuenta de Mercado Pago con la que pagué: \n`;
  modal(`Pasar al plan ${p.n}`,`<p><b>USD ${p.usd} por mes</b>, que Mercado Pago cobra en pesos.</p>
    <ol class="bz-pay-steps" style="margin:16px 0 0 18px;display:grid;gap:12px">
      <li><b>Pagá en Mercado Pago.</b> Se abre en otra pestaña.<div style="margin-top:8px"><a class="btn btn-primary" id="bzpgo" href="${url}" target="_blank" rel="noopener noreferrer">${ic('dollar')} Ir a Mercado Pago</a></div></li>
      <li><b>Avisanos que pagaste.</b> El mail ya lleva tu empresa y el plan; sumale con qué cuenta de Mercado Pago pagaste.<div style="margin-top:8px"><a class="btn" id="bzpmail" href="mailto:${BZ_CONTACTO}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}">${ic('mail')} Avisar que pagué</a></div></li>
    </ol>
    <p class="small muted" style="margin-top:16px">El plan se activa a mano cuando vemos el pago (en general, en el día hábil). Mientras tanto seguís usando Brandazo como hasta ahora y no se borra nada.</p>`,
    `<button class="btn" data-close>Cerrar</button>`); }
(function(){ const _b=bConfig;
  bConfig=function(tab){ _b(tab); if(tab!=='plan') return; $$('[data-bzpay]').forEach(b=>b.onclick=()=>bzPayModal(b.dataset.bzpay)); };
})();
