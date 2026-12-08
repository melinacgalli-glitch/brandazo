/* =====================================================================
   CONTENIDOS · VISTA PREVIA CON LAS PIEZAS REALES (mockup de Instagram)
   Usa las imágenes y videos adjuntos del contenido:
   - Post: la primera pieza en 4:5, con acciones y copy.
   - Carrusel (o post con varias piezas): todas, en orden, con flechas, contador y puntos.
   - Historia: 9:16 con barras de progreso (una por pieza).
   - Reel / Video: 9:16 con el video reproduciéndose (sin sonido) y el copy encima.
   Sin piezas adjuntas queda la vista de siempre (color de la marca y título). Blog y Email no cambian.
   ===================================================================== */
const pvMedia=c=>(c.files||[]).filter(f=>f&&f.url&&(f.t==='image'||f.t==='video'||/^(image|video)\//.test(f.contentType||'')))
  .map(f=>({url:f.url,video:f.t==='video'||/^video\//.test(f.contentType||''),n:f.n||''}))
  .sort((a,b)=>a.n.localeCompare(b.n,'es',{numeric:true,sensitivity:'base'}));   // «pieza 2» antes que «pieza 10»
const pvOne=(m,cls='')=>m.video?`<video class="pv-m ${cls}" src="${esc(m.url)}" muted loop playsinline autoplay preload="metadata"></video>`:`<img class="pv-m ${cls}" src="${esc(m.url)}" alt="${esc(m.n)}" loading="lazy">`;
const PV_ICO={ heart:'M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11z', chat:'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z', send:'M21 4 3 11l7 3 3 7z', save:'M6 3h12v18l-6-4-6 4z' };
const pvI=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PV_ICO[k]}"/></svg>`;
(function(){
  if(typeof preview!=='function') return;
  const _p=preview;
  preview=function(c){
    if(c.channel==='Blog'||c.channel==='Email') return _p(c);
    const media=pvMedia(c); if(!media.length) return _p(c);
    const b=brandOf(c.brand), h=esc(brandHandle(b.name||'')), av=`<span class="avatar sm" style="background:${b.color}">${initials(b.name||'')}</span>`;
    const cap=`<b>${h}</b> ${esc(c.copy||'')}${c.hashtags?` <span style="color:var(--magenta-text)">${esc(c.hashtags)}</span>`:''}`;
    const vertical=c.format==='Historia'||c.format==='Reel'||(c.format==='Video'&&c.channel!=='YouTube');
    if(c.format==='Historia'){
      return `<div class="pv pv-story" data-pv data-i="0" data-n="${media.length}"><div class="pv-bars">${media.map((_,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</div>
        <div class="pv-top">${av}<b>${h}</b><span>ahora</span></div><div class="pv-track">${media.map(m=>`<div class="pv-slide">${pvOne(m)}</div>`).join('')}</div>
        ${media.length>1?`<button type="button" class="pv-nav prev" data-pvgo="-1" aria-label="Anterior">‹</button><button type="button" class="pv-nav next" data-pvgo="1" aria-label="Siguiente">›</button>`:''}
        <div class="pv-reply">Enviar mensaje</div></div>`;
    }
    if(vertical){
      return `<div class="pv pv-reel" data-pv data-i="0" data-n="${media.length}"><div class="pv-track">${media.map(m=>`<div class="pv-slide">${pvOne(m)}</div>`).join('')}</div>
        <div class="pv-side">${pvI('heart')}${pvI('chat')}${pvI('send')}</div>
        <div class="pv-over"><div class="pv-who">${av}<b>${h}</b></div><div class="pv-cap">${esc(c.copy||'')}</div></div></div>`;
    }
    const many=media.length>1;
    return `<div class="ig pv-feed"><div class="ig-h">${av}${h}<span class="small muted" style="margin-left:auto;font-weight:400">${esc(c.format)}${many?` · ${media.length} piezas`:''}</span></div>
      <div class="pv pv-post" data-pv data-i="0" data-n="${media.length}"><div class="pv-track">${media.map(m=>`<div class="pv-slide">${pvOne(m)}</div>`).join('')}</div>
        ${many?`<span class="pv-count">1/${media.length}</span><button type="button" class="pv-nav prev" data-pvgo="-1" aria-label="Pieza anterior">‹</button><button type="button" class="pv-nav next" data-pvgo="1" aria-label="Pieza siguiente">›</button>`:''}</div>
      <div class="pv-acts">${pvI('heart')}${pvI('chat')}${pvI('send')}<span class="pv-grow"></span>${many?`<span class="pv-dots">${media.slice(0,10).map((_,i)=>`<i class="${i===0?'on':''}"></i>`).join('')}</span><span class="pv-grow"></span>`:''}${pvI('save')}</div>
      <div class="ig-c">${cap}</div></div>`;
  };
  /* Pasar de pieza (carrusel e historias) */
  document.addEventListener('click',e=>{ const g=e.target.closest&&e.target.closest('[data-pvgo]'); if(!g) return; e.preventDefault(); e.stopPropagation();
    const box=g.closest('[data-pv]'), n=+box.dataset.n; let i=Math.max(0,Math.min(n-1,(+box.dataset.i)+(+g.dataset.pvgo))); box.dataset.i=i;
    box.querySelector('.pv-track').style.transform=`translateX(-${i*100}%)`;
    const cnt=box.querySelector('.pv-count'); if(cnt) cnt.textContent=`${i+1}/${n}`;
    const dots=(box.closest('.ig')||box).querySelectorAll('.pv-dots i, .pv-bars i'); dots.forEach((d,k)=>d.classList.toggle('on',box.classList.contains('pv-story')?k<=i:k===i));
    box.querySelector('.pv-nav.prev').hidden=i===0; box.querySelector('.pv-nav.next').hidden=i===n-1; },true);
})();
