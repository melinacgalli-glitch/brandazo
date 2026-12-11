/* =====================================================================
   SITIO REAL (nube): nada simulado a la vista (revisión previa al lanzamiento, 11/12/2026)
   - «UI Kit» (pantalla interna de componentes) no se muestra.
   - Métricas: solo lo que hay de verdad (General con datos reales + Google Ads cuando está conectado).
   - Seguridad: lo que existe de verdad; lo que falta dice «Próximamente».
   - Roles: qué hace cada rol hoy, sin una matriz editable que no se aplica.
   El prototipo local (sin nube) queda como estaba.
   ===================================================================== */
(function(){
  if(typeof CLOUD==='undefined'||!CLOUD.on) return;
  const cloudCo=()=>!!(S.company&&S.company.cloud);
  document.documentElement.classList.add('bz-cloud');
  const st=document.createElement('style'); st.textContent='.bz-cloud [data-a=kit],.bz-cloud a[href="#/ui-kit"]{display:none!important}'; document.head.appendChild(st);
  { const _r=render; render=function(){ if(/^#\/ui-kit/.test(location.hash)){ location.replace('#/app/inicio'); return; } return _r.apply(this,arguments); }; }

  /* Métricas */
  const Mv=VIEWS.metricas, _mv=Mv.view, _mb=Mv.bind;
  const realMetrics=()=>{ const m=M(), ym=iso(new Date()).slice(0,7);
    const pub=m.contents.filter(c=>c.status==='Publicado'&&String(c.date||'').slice(0,7)===ym).length, plan=m.contents.filter(c=>String(c.date||'').slice(0,7)===ym).length;
    const camps=m.campaigns.filter(c=>c.status==='Activa').length;
    const card=(l,v,h,href)=>`<a class="stat" href="${href}" style="text-decoration:none;color:inherit"><div class="l">${l}</div><div class="v">${v}</div><div class="small muted">${h}</div></a>`;
    return `<div class="page-head"><div><h1>Métricas</h1><p class="muted">Lo que ya se mide con tus datos reales.</p></div></div>
    <div class="tabs" role="tablist"><a class="tab" role="tab" href="#/app/metricas/general" aria-selected="true">General</a><a class="tab" role="tab" href="#/app/metricas/anuncios" aria-selected="false">Google Ads</a></div>
    <div class="stat-grid">${card('Contenidos publicados este mes',pub,`de ${plan} planificados`,'#/app/contenidos/lista')}${card('Campañas activas',camps,'Ver campañas','#/app/campanas')}${card('Ventas y clientes','Ver','Cobrado, vendido y clientes nuevos: CRM → Resumen','#/app/crm/resumen')}</div>
    <div class="alert alert-info" style="margin-top:16px">${ic('info')}<div><b>Próximamente:</b> alcance, interacción y seguidores de las redes, y el embudo completo (de la publicación a la venta). Aparecen cuando se conecten las redes. No mostramos números estimados.</div></div>`; };
  Mv.view=function(tab){ if(cloudCo()&&tab!=='anuncios') return realMetrics(); return _mv.call(this,tab); };
  Mv.bind=function(tab){ if(cloudCo()&&tab!=='anuncios') return; return _mb.call(this,tab); };

  /* Seguridad y datos */
  if(typeof cfgSeg==='function'){ const _cs=cfgSeg; cfgSeg=function(){ if(!cloudCo()) return _cs();
    const row=(t,d,b)=>`<div class="settings-row"><div><b>${t}</b><div class="small muted">${d}</div></div>${b}</div>`;
    return `<div class="grid g-dash"><section class="card span-8"><div class="card-head"><h3>Aislamiento de datos</h3><span class="badge badge-ok">${ic('shield')} Activo</span></div>
      <p>Cada empresa es un espacio cerrado: contactos, ventas, contenidos y campañas de <b>${esc(S.company.name)}</b> no son visibles desde otras empresas, aunque las administre la misma persona. Lo controla el servidor, no la pantalla.</p></section>
      <section class="card span-4"><h3 style="margin-bottom:12px">Tu cuenta</h3>${row('Sesión',esc(C.user&&C.user.email||''),'<button class="btn btn-sm" id="segout">Cerrar sesión</button>')}${row('Contraseña','Te mandamos un enlace para crear una nueva','<button class="btn btn-sm" id="segpw">Cambiar</button>')}</section>
      <section class="card span-12"><h3 style="margin-bottom:12px">Próximamente</h3>${row('Verificación en dos pasos','Todavía no está disponible.','<span class="badge">Próximamente</span>')}${row('Exportar todos los datos','Mientras tanto, cada lista del CRM se descarga en CSV. Para una copia completa, escribinos.','<span class="badge">Próximamente</span>')}${row('Registro de actividad del equipo','Hoy queda registrado en el servidor; la pantalla para verlo llega pronto.','<span class="badge">Próximamente</span>')}</section></div>`; };
    const _bc=bConfig; bConfig=function(tab){ _bc(tab); if(tab!=='seguridad'||!cloudCo()) return;
      const o=$('#segout'); if(o) o.onclick=()=>cloudSignOut();
      const p=$('#segpw'); if(p) p.onclick=async()=>{ p.classList.add('is-loading'); try{ await sendReset(C.user.email); toast('Te mandamos el enlace a '+C.user.email); }catch(e){ toast(e.message||'No se pudo mandar el enlace.'); } p.classList.remove('is-loading'); }; }; }

  /* Roles y permisos: lo que de verdad se aplica hoy */
  if(typeof cfgRoles==='function'){ const _cr=cfgRoles; cfgRoles=function(){ if(!cloudCo()) return _cr(); S.rolesReviewed=true;
    const R=[['Dueño','Todo, incluido el plan de la empresa.'],['Admin','Todo menos el plan: invita al equipo, cambia roles, manda envíos de mail, prende automatizaciones, bloquea horarios.'],
      ['Ventas','Carga y atiende ventas, cotizaciones y reservas; puede ganar cotizaciones y cambiar el estado de una venta.'],['Atención','Carga ventas y reservas y atiende contactos. No cancela ventas ni gana cotizaciones.'],
      ['Marketing','Estrategia, contenidos, campañas y contactos. Arma envíos de mail (los confirma Dueño o Admin). No carga ventas.']];
    return `<p class="muted" style="max-width:680px;margin-bottom:16px">Esto es lo que puede hacer cada rol hoy, y lo controla el servidor (aunque alguien lo intente por fuera de la pantalla, no puede). Todavía cualquier persona del equipo puede editar estrategia, contenidos y campañas.</p>
      <div class="bz-roles">${R.map(([r,d])=>`<section class="card"><h3 style="margin-bottom:6px">${r}</h3><p class="small">${d}</p></section>`).join('')}</div>
      <div class="alert alert-info" style="margin-top:16px">${ic('info')}<div><b>Próximamente:</b> roles a medida y permisos por unidad de negocio.</div></div>`; }; }
})();
