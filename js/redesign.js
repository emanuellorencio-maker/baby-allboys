'use strict';
const VIEWS={inicio:'Inicio',fixture:'Fixture',resultados:'Resultados',tablas:'Tablas',ranking:'Ranking'};
const CODES={c:'A',i:'B',mat1:'M1',mat4:'M4'};
const ICONS={inicio:'<path d="m3 10 9-7 9 7v10H6V10"/><path d="M10 20v-7h4v7"/>',fixture:'<rect x="4" y="5" width="16" height="16" rx="1"/><path d="M8 3v4m8-4v4M4 11h16m-11 4h2m3 0h2"/>',resultados:'<path d="M5 4h14v16H5zM8 8h8m-8 4h3m3 0h2m-8 4h3m3 0h2"/>',tablas:'<path d="M4 20V10h4v10m2 0V4h4v16m2 0V7h4v13M2 20h20"/>',ranking:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 1v5m-4 2h8"/>'};
let DB={},CONFIG={},DIRECTORY={},CRESTS=[],META={},MANUAL={},NEWS=[],LIVE=null,LIVE_ERROR=false,DATA_ERRORS={},loadedAt=0,refreshing=false,state={z:'c',view:'inicio',cat:'general',tournament:'clausura',round:'',filter:'todos',search:''};
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f\\"']/g,'').replace(/\s+/g,' ').trim().toUpperCase();
const own=(team,z=state.z)=>norm(team)===norm(CONFIG[z]?.equipo);
const number=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&/^\d+$/.test(String(v).trim())?Number(v):null;
const club=(name,z=state.z)=>Object.values(DIRECTORY).find(c=>norm(c.nombre)===norm(name)&&c.sedes?.[z]);
const venue=(name,z=state.z)=>{const entries=Object.values(DIRECTORY).filter(c=>norm(c.nombre)===norm(name)&&c.sedes?.[z]);if(entries.length!==1)return '';const s=entries[0].sedes[z];return s?.direccion&&s.localidad&&/\d/.test(s.direccion)&&!/[\/|]|confirmar|pendiente|sin direcci[oó]n|s\/n/i.test(s.direccion+' '+s.localidad)?[s.direccion,s.localidad].join(', '):''};
const sourceUrl=(view='fechas-clausura',z=state.z)=>`https://fefi.com.ar/2026-torneo-anual-baby-futbol/?zona=${({c:state.tournament==='apertura'&&view.startsWith('tablas')?'c':'d',i:'i',mat1:'1',mat4:'4'})[z]}&vista=${view}`;
const mapUrl=address=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address);
const dateObj=iso=>new Date(iso+'T12:00:00-03:00');
const dateFmt=(iso,options={day:'numeric',month:'short'})=>iso?dateObj(iso).toLocaleDateString('es-AR',{...options,timeZone:'America/Argentina/Buenos_Aires'}):'Fecha a confirmar';
const fnum=f=>Number(String(f).replace(/\D/g,''));
const rawResult=(fid,z=state.z)=>(DB[z]?.results?.general?.[fid]||[]).find(p=>own(p.local,z)||own(p.visitante,z));
const hasPublishedResult=r=>!!r&&(Object.values(r.resultados||{}).some(v=>[v?.local,v?.visitante].some(x=>x!==null&&x!==undefined&&String(x).trim()!==''&&String(x).trim()!=='-'))||[r.pts_local,r.pts_visitante].some(x=>number(x)>0));
const result=(fid,z=state.z)=>{const r=rawResult(fid,z);return hasPublishedResult(r)?r:null};
const fixedDay=(now=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const next=(z=state.z)=>DB[z].fixture.find(p=>p.fecha_iso>=fixedDay()&&p.condicion!=='Libre'&&!['verificado','suspendido'].includes(p.estado)&&!result(p.fecha_id,z)&&!/postergado/i.test(p.estado+' '+p.estado_fuente));
const latestFixture=(z=state.z)=>[...DB[z].fixture].reverse().find(p=>p.fecha_iso<fixedDay());
const latestResult=(z=state.z)=>[...DB[z].fixture].reverse().find(p=>p.fecha_iso<=fixedDay()&&p.condicion!=='Libre'&&result(p.fecha_id,z));
const label=(z=state.z)=>CONFIG[z].etiqueta;
const roundOptions=()=>DB[state.z].fixture.filter(p=>p.fecha_iso<=fixedDay());
const opponent=(p,z=state.z)=>own(p.local,z)?p.visitante:p.local;
const status=(p,z=state.z)=>p.condicion==='Libre'?'Libre':/postergado/i.test(p.estado+' '+p.estado_fuente)?'Postergado':/suspendido/i.test(p.estado+' '+p.estado_fuente)?'Suspendido':result(p.fecha_id,z)?(result(p.fecha_id,z)._manual?'Carga manual':/previo/i.test(result(p.fecha_id,z).estado)?'Preliminar':/verificado/i.test(result(p.fecha_id,z).estado)?'Verificado':'Resultado publicado'):DATA_ERRORS[z]?.results?'Resultados no disponibles':p.fecha_iso<fixedDay()?'Sin resultado publicado':'Programado';
function initials(s){return norm(s).replace(/\b(CLUB|C\.|S\.|Y|D\.|A\.|F\.|C)\b/g,'').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('')||'FC'}
function crest(name,z=state.z,small=false){if(norm(name)==='LIBRE')return '';const cl=club(name,z),sd=cl?.sedes[z];let src=own(name,z)?'logo.png':'';if(!src&&sd){const allowed=CRESTS.filter(c=>c.estado==='verificado'&&(!/confirmar/i.test(sd.direccion)||(z==='c'&&norm(name)==='CLUB ATLETICO SAN TELMO'&&c.identidadConfirmadaPorUsuario===true))&&c.zona===z&&norm(c.nombre)===norm(name)&&norm(c.direccion)===norm(sd.direccion)&&norm(c.localidad)===norm(sd.localidad)&&c.fuenteFefi===sd.fuente&&/^https:\/\//.test(c.fuenteIdentidad||'')&&/^https:\/\//.test(c.fuenteEscudo||'')&&/^assets\/escudos\/[a-z0-9-]+\.(png|webp|jpg|svg)$/.test(c.archivo||''));if(allowed.length===1)src=allowed[0].archivo}return `<span class="crest ${small?'small ':''}${own(name,z)?'own':src?'':'fallback'}" aria-hidden="true">${src?`<img src="${esc(src)}" alt="" loading="lazy" data-fallback="${esc(initials(name))}">`:esc(initials(name))}</span>`}
function navButton(view,mobile=false){return `<button type="button" data-view="${view}" ${state.view===view?'aria-current="page"':''}>${mobile?`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${ICONS[view]}</svg>`:''}${VIEWS[view]}</button>`}
function share(p,results=false){
  let text=`Baby All Boys · ${label()}\n${p.fecha}\n${p.condicion==='Libre'?'Fecha libre':p.local+' vs '+p.visitante}`;
  if(p.reprogramacion)text+='\n'+p.reprogramacion.nota;
  if(results){
    const r=result(p.fecha_id);
    text+='\nEstado de jornada: '+status(p)+'.';
    if(r?._manual)text+='\nCarga manual del club; no equivale a verificación FEFI.';
    if(/previo/i.test(r?.estado))text+='\nResultado preliminar · FEFI: '+r.estado+'.';
    else if(r?.estado)text+='\nEstado FEFI: '+r.estado+'.';
    text+='\n'+Object.entries(r?.resultados||{}).map(([cat,v])=>{
      const special=[v.local,v.visitante].some(x=>x!==null&&x!==undefined&&String(x).trim()!==''&&!['-','—'].includes(String(x).trim())&&number(x)===null);
      return special?`${cat} (estado FEFI): Local ${v.local??'—'}; Visitante ${v.visitante??'—'}`:`${cat}: ${v.local??'—'} – ${v.visitante??'—'}`;
    }).join('\n')+'\n'+freshnessText();
  }else text+='\n'+(p.condicion==='Libre'?'Fecha libre':`${p.condicion} · Horario a confirmar`);
  const params=new URLSearchParams({zona:state.z,vista:results?'resultados':'fixture'});
  if(results){params.set('fecha',p.fecha_id);if(state.cat!=='general')params.set('categoria',state.cat)}
  text+=`\nhttps://baby-allboys.vercel.app/?${params}`;
  return 'https://wa.me/?text='+encodeURIComponent(text);
}
function reprogramNote(p){return p?.reprogramacion?`<p class="muted">${esc(p.reprogramacion.nota)}</p>`:''}
function addressLine(p,z=state.z,verifiedOnly=false){
  if(p.condicion==='Libre')return '';
  if(verifiedOnly){
    const info=matchdayVenue(p,z);
    return info?`<span>${esc(info.address)}</span>${info.map?`<a href="${esc(info.map)}" target="_blank" rel="noopener" aria-label="Cómo llegar a la sede de ${esc(label(z))}: ${esc(p.local)}">Cómo llegar ↗</a>`:'<span>Mapa pendiente de verificación.</span>'}<a class="venue-source" href="${esc(info.source)}" target="_blank" rel="noopener">Fuente de la sede: FEFI</a>`:'<span>Dirección y mapa pendientes de confirmación.</span>';
  }
  const address=venue(p.local,z),precise=matchdayVenue(p,z);return address?`<span>${esc(address)}</span><a href="${esc(precise?.map||mapUrl(address))}" target="_blank" rel="noopener">Cómo llegar ↗</a><button class="copy-location" type="button" data-copy-address="${esc(address)}">Copiar</button>`:'<span>Dirección a confirmar con el club</span>';
}

const CLAUSURA_2026_ZONES={c:'D',i:'I',mat1:'MAT1',mat4:'MAT4'};
function archiveVerified(hasUpcoming, day=fixedDay()){
  return !hasUpcoming && day>'2026-11-14' && META.torneo==='clausura-2026' &&
    Object.entries(CLAUSURA_2026_ZONES).every(([z,zone])=>{
      const data=META.fuentes?.[z], errors=DATA_ERRORS[z];
      return errors && !errors.fixture && !errors.results && data?.zona===zone && data.fechas===15 &&
        Array.isArray(data.sin_resultado_publicado) && data.sin_resultado_publicado.length===0;
    });
}
function fixtureSource(z=state.z){
  const archived=META.torneo==='clausura-2026' &&
    META.fuentes?.[z]?.fuente_fixture===sourceUrl('fechas-clausura',z);
  return {url:sourceUrl(archived?'fechas-clausura':'fixture-clausura',z),
          label:archived?'Resultados FEFI':'Fixture FEFI'};
}
function emptyHero(p){
  if(!archiveVerified(!!p))return '<h2>Próxima fecha a confirmar</h2><p>Revisá el fixture completo.</p>';
  const q=new URLSearchParams({zona:state.z,vista:'resultados',fecha:'F15'});
  if(state.cat!=='general')q.set('categoria',state.cat);
  return `<h2>Clausura 2026 finalizado</h2><p>Última fecha: 14 de noviembre.</p><a href="?${esc(q.toString())}">Ver resultados de la fecha 15</a>`;
}

function hero(){if(state.view!=='inicio')return `<section class="compact-title"><div class="wrap"><h1>${esc(label())}</h1><p>FEFI · ${esc(CONFIG[state.z].zona)}<br>Temporada 2026</p></div></section>`;const p=next();return `<section class="hero"><div class="wrap hero-inner"><div class="hero-copy"><span class="eyebrow">FLORESTA · ${esc(window.BABY?.tournament?.nombre||'FEFI')}</span><h1>EL BABY.<br><span>A UN TOQUE.</span></h1><p>Tu tira, el próximo cruce y todos los resultados.</p><div class="hero-index"><span><b>04</b> TIRAS</span><span><b>01</b> PASIÓN</span><span><b>2026</b> TEMPORADA</span></div></div><article class="next-panel">${p?`<div class="next-head"><span class="eyebrow">PRÓXIMO PARTIDO · ${esc(label())}</span><strong>FECHA ${fnum(p.fecha_id)}</strong></div><div class="matchup"><div class="match-team">${crest(p.local)}<strong>${esc(p.local)}</strong><small>Local</small></div><span class="vs">VS</span><div class="match-team">${crest(p.visitante)}<strong>${esc(p.visitante)}</strong><small>Visitante</small></div></div><div class="match-date"><span class="date-big">${dateFmt(p.fecha_iso,{day:'2-digit'})}</span><div class="date-copy"><strong>${dateFmt(p.fecha_iso,{weekday:'long'})} · ${dateFmt(p.fecha_iso,{month:'long'})} ${dateFmt(p.fecha_iso,{year:'numeric'})}</strong><span>${esc(p.horario||'Horario a confirmar con el club')}</span></div><span class="date-chip">${p.condicion==='Local'?'EN CASA':'VISITANTE'}</span></div><div class="match-address">${addressLine(p)}${reprogramNote(p)}</div>`:emptyHero(p)}</article></div></section>`}
function contextualSourceUrl(){return state.view==='fixture'?fixtureSource().url:sourceUrl(state.view==='tablas'?'tablas-'+state.tournament:'fechas-clausura')}
function sourceNote(){const data=state.view==='tablas'&&state.tournament==='apertura'?DB[state.z]?.opening:META;const dt=new Date(data?.verificado||data?.actualizado);const stale=!Number.isFinite(dt.getTime())||Date.now()-dt.getTime()>3*86400000;return `<div class="info-band"><p>${esc(freshnessText())}${stale?' · La fuente puede tener novedades pendientes de sincronización.':''}${navigator.onLine===false?' · Sin conexión: se muestran los datos disponibles en este dispositivo.':''}</p><a href="${contextualSourceUrl()}" target="_blank" rel="noopener">Consultar FEFI ↗</a></div>`}
function freshnessText(){const data=state.view==='tablas'&&state.tournament==='apertura'?DB[state.z]?.opening:META;const dt=new Date(data?.verificado||data?.actualizado);return Number.isFinite(dt.getTime())?'Fuente FEFI consultada el '+dt.toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'})+' (Argentina)':'Fecha de consulta FEFI no disponible'}
function sectionHead(title,kicker='CLAUSURA 2026',action=''){return `<div class="section-head"><div><span class="eyebrow">${esc(kicker)}</span><h2>${esc(title)}</h2></div>${action}</div>`}
// Public destination checks: FEFI addresses and map cards reviewed on 2026-10-17.
// Match the source address as well as the team/zone so a changed venue cannot reuse an old map.
const MATCHDAY_MAPS={
  c:{team:'C. S. y D. MORAN',address:'PEDRO MORÁN 2446',locality:'CABA',query:'Pedro Morán 2446, CABA, Argentina'},
  i:{team:'ALL BOYS "B"',address:'CHIVILCOY 1998, FLORESTA',locality:'CAPITAL FEDERAL',query:'Chivilcoy 1998, Ciudad Autónoma de Buenos Aires, Argentina'},
  mat1:{team:'LOS ALBOS',address:'CHIVILCOY 1998',locality:'CABA',query:'Chivilcoy 1998, Ciudad Autónoma de Buenos Aires, Argentina'},
  mat4:{team:'EL TIFON DE BOYACA',address:'PUNTA ARENA 1271',locality:'CABA',query:'Punta Arenas 1271, C1427 Cdad. Autónoma de Buenos Aires, Argentina',placeId:'ChIJJWFaVQ62vJURjjnkzHBEeLA'}
};
function matchdayVenue(p,z){
  if(p.condicion==='Libre')return null;
  const entries=Object.values(DIRECTORY).filter(c=>norm(c.nombre)===norm(p.local)&&c.sedes?.[z]);
  if(entries.length!==1)return null;
  const s=entries[0].sedes[z],address=String(s.direccion||'').trim(),locality=String(s.localidad||'').trim();
  if(!address||!locality||/[\/|]/.test(address)||!/\d/.test(address)||/confirmar|pendiente|sin direcci[oó]n|s\/n/i.test(address+' '+locality))return null;
  try{const u=new URL(s.fuente);if(u.origin!=='https://fefi.com.ar'||u.pathname!=='/2026-torneo-anual-baby-futbol/'||u.searchParams.get('vista')!=='direcciones'||u.searchParams.get('zona')!==({c:'d',i:'i',mat1:'1',mat4:'4'})[z])return null;}catch{return null}
  const verified=MATCHDAY_MAPS[z];
  const map=verified&&norm(verified.team)===norm(p.local)&&norm(verified.address)===norm(address)&&norm(verified.locality)===norm(locality)?mapUrl(verified.query)+(verified.placeId?'&query_place_id='+encodeURIComponent(verified.placeId):''):'';
  return {address:[address,locality].join(', '),source:s.fuente,map};
}
function confirmedMatchTime(p){
  // A generic activity schedule is not confirmation of this match's starting time.
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.horario||'')||p.horario_fecha!==p.fecha_iso)return null;
  try{const u=new URL(p.horario_fuente);if(!['https://fefi.com.ar','https://caallboys.com.ar'].includes(u.origin))return null;return {time:p.horario,source:u.href};}catch{return null}
}
// Match-specific times supplied by the user from final journey flyers.
// No private artwork, file IDs or private links are included in the app.
const FLYER_HOURS={
  c:{local:'C. S. y D. MORAN',visitante:'ALL BOYS "A"',condicion:'Visitante',rows:[['2019','14:15'],['2013','15:00'],['2018','15:40'],['2014','16:30'],['2017','17:20'],['2016','18:10'],['2015','19:00']]},
  i:{local:'ALL BOYS "B"',visitante:'LIGA FOMENTO VILLA MITRE',condicion:'Local',rows:[['2019','14:15'],['2018','15:00'],['2014','15:40'],['2013','16:30'],['2017','17:20'],['2016','18:10'],['2015','19:00']]},
  mat1:{local:'LOS ALBOS',visitante:'C. A. VIRGEN DEL CARMEN',condicion:'Local',rows:[['2013','08:30'],['2014/15','09:15'],['2016/17','10:00'],['2018/19','10:45'],['2020/21','11:15']]}
};
function flyerHours(p,z){
  const f=FLYER_HOURS[z];
  if(!f||!p||fixedDay()!=='2026-10-17'||p.fecha_iso!=='2026-10-17'||p.fecha_id!=='F11'||p.torneo!=='clausura-2026'||p.condicion!==f.condicion||norm(p.local)!==norm(f.local)||norm(p.visitante)!==norm(f.visitante)||['Suspendido','Postergado'].includes(status(p,z)))return null;
  return f.rows;
}
function matchdayHours(p,z){
  const rows=flyerHours(p,z);
  if(rows)return `<table class="day-schedule"><caption>Horarios del flyer de la jornada · Argentina</caption><thead><tr><th scope="col">Categoría</th><th scope="col">Hora</th></tr></thead><tbody>${rows.map(([cat,time])=>`<tr><th scope="row">${esc(cat)}</th><td><time datetime="2026-10-17T${time}:00-03:00">${time}</time></td></tr>`).join('')}</tbody></table>`;
  const time=confirmedMatchTime(p);
  return `<p>${time?`Horario confirmado: <time>${esc(time.time)}</time> (Argentina) · <a href="${esc(time.source)}" target="_blank" rel="noopener">Fuente del horario</a>`:'Horario pendiente de confirmación.'}</p>`;
}

function matchdayRows(day=fixedDay()){
  return Object.keys(CONFIG).map(z=>{
    const matches=(DB[z]?.fixture||[]).filter(p=>p.fecha_iso===day&&p.torneo==='clausura-2026');
    return {z,p:matches.length===1?matches[0]:null,unavailable:!!DATA_ERRORS[z]?.fixture||!DB[z]||matches.length>1};
  });
}
function matchday(){
  const day=fixedDay(),rows=matchdayRows(day),playing=rows.some(({z,p,unavailable})=>p&&!unavailable&&p.condicion!=='Libre'&&!['Suspendido','Postergado'].includes(status(p,z)));
  return `<section class="home-fours matchday" data-day="${day}" aria-labelledby="matchday-title"><div class="mini-title"><h3 id="matchday-title">${playing?'Hoy jugamos':'Hoy, las cuatro tiras'}</h3><time datetime="${day}">${dateFmt(day,{day:'numeric',month:'long',year:'numeric'})} · Argentina</time></div><p class="muted">${playing?'Las cuatro tiras, con la sede del equipo local.':rows.some(r=>r.unavailable)?'Hay información pendiente de confirmar.':'No hay partidos programados para hoy en el fixture cargado.'}</p><div class="four-grid">${rows.map(({z,p,unavailable})=>{
    const free=p?.condicion==='Libre';
    return `<article class="matchday-card" data-day-team="${z}" aria-labelledby="day-title-${z}"><div class="tira-top"><strong>${CODES[z]}</strong><span class="status outline">${esc(CONFIG[z].zona)}</span></div><h4 id="day-title-${z}">${esc(label(z))}</h4>${unavailable?'<p>Jornada pendiente de confirmación.</p>':!p?'<p>Sin partido hoy.</p>':free?'<p>Fecha libre. Sin partido hoy.</p>':`<p class="day-opponent">vs ${esc(opponent(p,z))}</p><p>${esc(p.condicion)} · ${esc(p.fecha_id)} · ${esc(status(p,z))}</p>${matchdayHours(p,z)}${reprogramNote(p)}<p class="day-venue">Sede: ${esc(p.local)}</p><div class="match-address day-address">${addressLine(p,z,true)}</div>`}<div class="day-actions"><button type="button" class="text-btn" data-team="${z}" data-view="fixture" ${p&&!unavailable?`data-round="${esc(p.fecha_id)}"`:''} aria-label="Ver ${p&&!unavailable?esc(p.fecha):'fixture'} de ${esc(label(z))}">${p&&!unavailable?'Ver fecha '+esc(p.fecha_id):'Ver fixture'}</button><a href="${esc(fixtureSource(z).url)}" target="_blank" rel="noopener">${fixtureSource(z).label}</a></div></article>`;
  }).join('')}</div></section>`;
}

function home(){const p=next(),past=latestFixture(),last=latestResult(),rows=DB[state.z].table.general||[];const oi=rows.findIndex(x=>own(x.equipo));let selected=rows.slice(Math.max(0,oi-2),Math.min(rows.length,Math.max(5,oi+3)));if(selected.length>5)selected=selected.slice(-5);return `${sectionHead('Tu jornada, de un vistazo.',`${label()} · ZONA ${CONFIG[state.z].zona}`,'<button class="text-btn" data-action="help">¿Qué significa cada estado?</button>')}<div class="dashboard"><section><h3 class="section-label">EN AGENDA · ${dateFmt(fixedDay(),{day:'numeric',month:'long'}).toUpperCase()}</h3><div class="journey-list">${p?journey(p,'PRÓXIMO','fixture'):''}${past?journey(past,'ÚLTIMA FECHA','resultados'):''}${last&&last.fecha_id!==past?.fecha_id?journey(last,'ÚLTIMO PUBLICADO','resultados'):''}</div></section><section><div class="mini-title"><h3 class="section-label">ASÍ ESTÁ LA TIRA</h3><button class="text-btn" data-view="tablas">Tabla completa ↗</button></div><table class="mini-table"><thead><tr><th>Pos.</th><th>Equipo</th><th>Pts</th></tr></thead><tbody>${selected.map((r,i)=>`<tr class="${own(r.equipo)?'own-row':''}"><td>${esc(r.posicion??rows.indexOf(r)+1)}</td><td>${esc(r.equipo)}</td><td>${esc(r.pts)}</td></tr>`).join('')}</tbody></table><p class="muted" style="font-size:10px;margin:11px 0 0">General · Clausura · puntos oficiales FEFI</p></section></div>${matchday()}${sourceNote()}`}
function journey(p,kicker,view){return `<div class="journey-row"><div class="day">${dateFmt(p.fecha_iso,{day:'2-digit'})}<span>${dateFmt(p.fecha_iso,{month:'short'}).replace('.','').toUpperCase()}</span></div><div><small>${kicker} · ${p.fecha_id}</small><strong>${p.condicion==='Libre'?'Fecha libre':esc(opponent(p))}</strong><small>${p.condicion==='Libre'?'Sin partido':p.condicion==='Local'?'En casa':'De visitante'}</small></div><div><span class="status ${view==='fixture'?'black':''}">${status(p)==='Programado'?'A confirmar horario':status(p)}</span><button class="arrow-btn" data-view="${view}" data-round="${p.fecha_id}" aria-label="Ver ${view} de ${esc(p.fecha)}">↗</button></div></div>`}
function fixtureCard(p){const st=status(p),r=result(p.fecha_id),n=next();return `<article class="fixture ${n?.fecha_id===p.fecha_id?'is-next':''}" data-round-id="${p.fecha_id}" aria-label="${esc(p.fecha)}${p.condicion==='Libre'?' — fecha libre':''}"><div class="fixture-header"><span class="round">${p.fecha_id}</span><span class="date">${dateFmt(p.fecha_iso,{day:'numeric',month:'long'})}</span><span class="status ${n?.fecha_id===p.fecha_id?'black':''}">${n?.fecha_id===p.fecha_id?'Próximo':esc(st)}</span></div>${p.condicion==='Libre'?`<div class="fixture-team"><strong>${esc(label())} · fecha libre</strong></div><p class="muted" style="font-size:11px">No hay partido programado.</p>`:`<div class="fixture-team">${crest(p.local,state.z,true)}<strong>${esc(p.local)}</strong></div><div class="fixture-team">${crest(p.visitante,state.z,true)}<strong>${esc(p.visitante)}</strong></div>`}<div class="venue-line">${p.condicion==='Libre'?'':`${esc(p.condicion)}${p.fecha_iso>=fixedDay()?' · '+esc(p.horario||'Horario a confirmar'):''}<br>`+addressLine(p)}</div>${reprogramNote(p)}<div class="fixture-bottom">${r||p.fecha_iso<fixedDay()?`<button data-view="resultados" data-round="${p.fecha_id}">${r?'Ver resultados':'Ver estado'}</button>`:'<span></span>'}<a href="${esc(share(p))}" target="_blank" rel="noopener">Compartir ↗</a></div></article>`}
function fixture(){const all=DB[state.z].fixture;if(state.round){if(all.some(p=>p.fecha_id===state.round)){state.filter='todos';state.search=''}else state.round='';}const rows=all.filter(p=>(state.filter==='todos'||p.condicion===state.filter||state.filter==='proximas'&&p.fecha_iso>=fixedDay())&&norm(`${p.local} ${p.visitante} ${p.fecha} ${p.fecha_id}`).includes(norm(state.search)));return `${sectionHead('El calendario completo.',`${label()} · CLAUSURA 2026`)}<div class="toolbar"><div class="segmented" role="group" aria-label="Filtrar fixture">${[['todos','Todas'],['proximas','Próximas'],['Local','En casa'],['Visitante','Visitante']].map(([f,t])=>`<button data-filter="${f}" aria-pressed="${state.filter===f}">${t}</button>`).join('')}</div><div class="search-field"><label class="sr-only" for="fixture-search" hidden>Buscar rival o fecha</label><input id="fixture-search" type="search" aria-label="Buscar rival o fecha" placeholder="Buscar rival o fecha…" value="${esc(state.search)}"></div></div><p class="muted" style="font-size:11px" id="fixture-count">${rows.length} de ${all.length} fechas · local y visitante en el orden oficial</p><div class="fixtures">${rows.map(fixtureCard).join('')||'<div class="empty">No hay fechas con ese filtro. <button class="text-btn" data-action="clear-filters">Limpiar filtros</button></div>'}</div>${sourceNote()}`}
function categorySelector(allLabel='Todas las categorías'){return `<div class="select-field"><label for="category-select">Categoría</label><select id="category-select"><option value="general">${allLabel}</option>${CONFIG[state.z].categorias.map(c=>`<option value="${c}" ${state.cat===c?'selected':''}>${c}</option>`).join('')}</select></div>`}
function rawScore(v){return v===null||v===undefined||v===''?'<span class="no-score">—</span>':esc(v)}
function results(){const options=roundOptions();if(!options.some(p=>p.fecha_id===state.round))state.round=options.at(-1)?.fecha_id;const p=DB[state.z].fixture.find(p=>p.fecha_id===state.round);if(!p)return '<div class="empty">No hay fechas para mostrar.</div>';const r=result(p.fecha_id),last=latestResult(),idx=options.findIndex(x=>x.fecha_id===p.fecha_id);const cats=CONFIG[state.z].categorias.filter(c=>state.cat==='general'||c===state.cat);const preliminary=/previo/i.test(r?.estado);return `${sectionHead('Cada categoría cuenta.',`${label()} · RESULTADOS`,'<button class="text-btn" data-action="help">Ayuda con los estados</button>')}<div class="toolbar"><div class="round-nav"><button data-step="-1" ${idx===0?'disabled':''} aria-label="Fecha anterior">←</button><div class="select-field"><label for="round-select">Jornada</label><select id="round-select">${options.map(f=>`<option value="${f.fecha_id}" ${f.fecha_id===p.fecha_id?'selected':''}>${f.fecha_id} · ${dateFmt(f.fecha_iso)}${f.condicion==='Libre'?' · libre':result(f.fecha_id)?'':' · pendiente'}</option>`).join('')}</select></div><button data-step="1" ${idx===options.length-1?'disabled':''} aria-label="Fecha siguiente">→</button></div>${categorySelector()}</div><div class="results-layout"><article class="result-board">${reprogramNote(p)}<div class="result-intro"><span>${dateFmt(p.fecha_iso,{day:'numeric',month:'long',year:'numeric'})}</span><span class="status ${r&&!preliminary?'black':''}">${esc(status(p))}</span></div>${p.condicion==='Libre'?`<div class="pending-result"><span class="pending-symbol">—</span><h3>Esta fecha, libre.</h3><p>${esc(label())} no tuvo partido.${r?' Los puntos administrativos se conservan según FEFI.':''}</p>${r?`<strong>${esc(own(r.local)?r.pts_local:r.pts_visitante)} puntos otorgados</strong>`:''}</div>`:`<div class="matchup"><div class="match-team">${crest(p.local)}<strong>${esc(p.local)}</strong><small>Local</small></div><div class="points">${r?`${esc(r.pts_local??'—')}–${esc(r.pts_visitante??'—')}`:'—'}<small>${r?'PUNTOS DE JORNADA':'SIN MARCADOR'}</small></div><div class="match-team">${crest(p.visitante)}<strong>${esc(p.visitante)}</strong><small>Visitante</small></div></div>`}${r?`<table class="score-table"><thead><tr><th>Categoría</th><th>Local</th><th>Visitante</th></tr></thead><tbody>${cats.map(c=>{const v=r.resultados?.[c]||{};const special=[v.local,v.visitante].some(v=>v!==null&&v!==undefined&&number(v)===null);return `<tr><td>${esc(c)}${special?'<span class="category-flag">ESTADO FEFI</span>':''}</td><td class="score">${rawScore(v.local)}</td><td class="score">${rawScore(v.visitante)}</td></tr>`}).join('')}</tbody></table><div class="result-notes"><span>${r._manual?'Carga manual del club; no equivale a verificación FEFI.':preliminary?'Resultado preliminar · FEFI: Previo.':'Puntos de jornada informados por FEFI. Los marcadores por categoría son goles; GP y NP se conservan como estados.'}</span><a href="${esc(share(p,true))}" target="_blank" rel="noopener">Compartir resultados ↗</a></div>`:p.condicion==='Libre'?'':`<div class="pending-result"><span class="pending-symbol">···</span><h3>${status(p)==='Postergado'?'Jornada postergada.':status(p)==='Suspendido'?'Jornada suspendida.':DATA_ERRORS[state.z]?.results?'No pudimos cargar los resultados.':'Todavía no hay resultado publicado.'}</h3><p>${DATA_ERRORS[state.z]?.results?'Intentá actualizar los datos. No interpretamos un error de conexión como una fecha pendiente.':'La fuente cargada no incluye un resultado para esta fecha. Consultá FEFI para ver novedades.'}</p>${last?`<button class="button-black" data-round="${last.fecha_id}" data-view="resultados">Ver último resultado · ${last.fecha_id}</button>`:''}</div>`}</article><aside><div class="aside-card"><span class="eyebrow">EN CONTEXTO</span><h3>Los puntos no son goles.</h3><p>El total de arriba corresponde a la jornada de la tira. Abajo podés consultar el marcador de cada categoría.</p><button data-action="help">Entender GP, NP y otros estados ↗</button></div><div class="aside-card"><span class="eyebrow">LO QUE VIENE</span><h3>${next()?esc(opponent(next())):'Por confirmar'}</h3><p>${next()?dateFmt(next().fecha_iso,{weekday:'long',day:'numeric',month:'long'}):''}<br>${esc(next()?.horario||'Horario a confirmar')}</p><button data-view="fixture" data-filter="proximas">Ver próximas fechas ↗</button></div></aside></div>${sourceNote()}`}
function tables(){const source=state.tournament==='apertura'?DB[state.z].opening:DB[state.z].table;const rows=state.cat==='general'?source.general:source.categorias?.[state.cat]||[];const my=rows.find(r=>own(r.equipo));return `${sectionHead('La tabla, sin vueltas.',`${label()} · POSICIONES`)}<div class="toolbar"><div class="segmented" role="group" aria-label="Elegir torneo">${['clausura','apertura'].map(t=>`<button data-tournament="${t}" aria-pressed="${state.tournament===t}">${t==='clausura'?'Clausura':'Apertura'} 2026</button>`).join('')}</div>${categorySelector('Tabla general')}</div>${my?`<div class="table-highlight"><div class="position">${esc(my.posicion??rows.indexOf(my)+1)}°<small>POSICIÓN</small></div><div class="summary-copy"><strong>${esc(my.equipo)}</strong>${state.cat==='general'?'Todas las categorías':`Categoría ${esc(state.cat)}`} · Zona ${state.z==='c'&&state.tournament==='apertura'?'C':CONFIG[state.z].zona}</div><div class="position">${esc(my.pts)}<small>PUNTOS</small></div></div>`:''}<div class="table-box"><table class="standings"><thead><tr><th>Pos.</th><th>Equipo</th><th title="Partidos jugados">PJ</th><th title="Ganados">G</th><th title="Empatados">E</th><th title="Perdidos">P</th><th>Pts</th></tr></thead><tbody>${rows.map((r,i)=>`<tr class="${own(r.equipo)?'own-row':''}"><td>${esc(r.posicion??i+1)}</td><td><div class="team-cell">${crest(r.equipo,state.z,true)}<span>${esc(r.equipo)}</span></div></td><td>${esc(r.pj)}</td><td>${esc(r.g)}</td><td>${esc(r.e)}</td><td>${esc(r.p)}</td><td>${esc(r.pts)}</td></tr>`).join('')}</tbody></table></div><div class="table-caption"><span>PJ: jugados · G: ganados · E: empatados · P: perdidos<br>Posiciones y puntos oficiales; se respetan empates de posición.</span><a href="${sourceUrl('tablas-'+state.tournament)}" target="_blank" rel="noopener">Fuente FEFI · ${state.tournament} ↗</a></div>${sourceNote()}`}
function rankingRows(){return CONFIG[state.z].categorias.map(cat=>{const s={cat,pj:0,g:0,e:0,p:0,gf:0,gc:0,matches:[]};for(const [fid,matches] of Object.entries(DB[state.z].results.general).sort((a,b)=>fnum(a[0])-fnum(b[0])))for(const m of matches){if(!own(m.local)&&!own(m.visitante))continue;const v=m.resultados?.[cat],l=number(v?.local),r=number(v?.visitante);if(l===null||r===null||norm(m.local)==='LIBRE'||norm(m.visitante)==='LIBRE')continue;const gf=own(m.local)?l:r,gc=own(m.local)?r:l,type=gf>gc?'g':gf<gc?'p':'e';s.pj++;s.gf+=gf;s.gc+=gc;s[type]++;s.matches.push({fid,gf,gc,type,rival:opponent(m)})}s.index=s.g*3+s.e;s.eff=s.pj?Math.round(s.index/(3*s.pj)*100):0;s.dg=s.gf-s.gc;s.last=s.matches.at(-1);s.best=[...s.matches].filter(x=>x.gf>x.gc).sort((a,b)=>(b.gf-b.gc)-(a.gf-a.gc)||b.gf-a.gf)[0];s.worst=[...s.matches].filter(x=>x.gf<x.gc).sort((a,b)=>(a.gf-a.gc)-(b.gf-b.gc)||b.gc-a.gc)[0];s.streak=s.last?(()=>{let n=0;for(let i=s.matches.length-1;i>=0&&s.matches[i].type===s.last.type;i--)n++;return s.last.type.toUpperCase()+n})():'—';return s}).sort((a,b)=>b.gf-a.gf||b.g-a.g)}
function ranking(){const rows=rankingRows(),match=x=>x?`${x.gf}–${x.gc} vs ${esc(x.rival)} (${x.fid})`:'Sin datos';return `${sectionHead('Los números del Baby.',`${label()} · RANKING POR CATEGORÍA`)}<p class="muted" style="font-size:12px;margin-bottom:24px">Ordenado por goles a favor. Calculado solo con marcadores numéricos publicados; no incluye GP, NP ni resultados sin informar.</p><div class="table-box"><table class="standings ranking-table"><thead><tr><th>Categoría</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GC</th><th>GF</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.cat)}</td><td>${r.pj}</td><td>${r.g}</td><td>${r.e}</td><td>${r.p}</td><td>${r.gc}</td><td>${r.gf}</td></tr>`).join('')}</tbody></table></div><div class="table-caption"><span>No incluye GP, NP, fechas libres ni marcadores sin publicar. Los totales pueden diferir de PJ y puntos de la tabla oficial.</span><button class="text-btn" data-view="tablas">Ver posiciones oficiales ↗</button></div><div class="ranking-details">${rows.map(r=>`<details><summary>Categoría ${esc(r.cat)} <span>${r.pj?'Forma y promedios':'Sin resultados numéricos'} +</span></summary><div class="ranking-detail-grid"><p>Promedio GF / GC<strong>${r.pj?(r.gf/r.pj).toFixed(2):'—'} / ${r.pj?(r.gc/r.pj).toFixed(2):'—'}</strong></p><p>Diferencia de gol<strong>${r.dg}</strong></p><p>Racha<strong>${r.streak}</strong></p><p>Efectividad 3/1/0<strong>${r.eff}%</strong></p></div><p>Mejor victoria: ${match(r.best)}</p><p>Mayor derrota: ${match(r.worst)}</p><p>Último resultado: ${match(r.last)}</p><small>La efectividad usa un índice de 3 por victoria, 1 por empate y 0 por derrota. No representa los puntos oficiales FEFI.</small></details>`).join('')}</div>${sourceNote()}`}

function readState(){
  const p=new URLSearchParams(location.search),hashZone=(location.hash.match(/zona-([a-z0-9]+)/i)||[])[1];
  // Explicit selection links are complete: a missing category means All.
  const preference=!p.has('zona')&&!p.has('categoria')&&!hashZone&&p.get('modo')!=='insta'?savedPreference():null;
  const z=p.get('zona')||hashZone||preference?.z;
  state.z=Object.hasOwn(CONFIG,z==='d'?'c':z)?(z==='d'?'c':z):'c';
  state.view=VIEWS[p.get('vista')]?p.get('vista'):p.get('modo')==='insta'||location.hash.includes('resultados')?'resultados':'inicio';
  const cat=p.has('categoria')?p.get('categoria'):preference?.cat;
  state.cat=CONFIG[state.z].categorias.includes(cat)?cat:'general';
  state.tournament=p.get('torneo')==='apertura'?'apertura':'clausura';state.round=p.get('fecha')||'';
  state.filter=['todos','proximas','Local','Visitante'].includes(p.get('filtro'))?p.get('filtro'):'todos';
  state.search='';state.insta=p.get('modo')==='insta';state.teamChosen=!state.insta||!!z;
}
function saveURL(replace=false){const p=new URLSearchParams({zona:state.z,vista:state.view});if(state.insta)p.set('modo','insta');if(state.cat!=='general')p.set('categoria',state.cat);if(state.tournament!=='clausura')p.set('torneo',state.tournament);if(state.round&&['resultados','fixture'].includes(state.view))p.set('fecha',state.round);if(state.filter!=='todos'&&state.view==='fixture')p.set('filtro',state.filter);history[replace?'replaceState':'pushState']({},'',location.pathname+'?'+p)}
const FAVORITE_KEY='babyAllBoysFavoriteTira';
function savedPreference(){
  try{
    const raw=localStorage.getItem(FAVORITE_KEY);
    if(Object.hasOwn(CONFIG,raw))return {z:raw,cat:'general'}; // Older saved-tira format.
    const saved=JSON.parse(raw);
    if(!saved||saved.version!==1||!Object.hasOwn(CONFIG,saved.z))return null;
    return {z:saved.z,cat:CONFIG[saved.z].categorias.includes(saved.cat)?saved.cat:'general'};
  }catch{return null}
}
function savedTeam(){return savedPreference()?.z||null}
function favoriteDescription(preference){return label(preference.z)+' · '+(preference.cat==='general'?'Todas las categorías':'Categoría '+preference.cat)}
function updateFavoriteControls(){
  const saved=savedPreference(),matches=saved?.z===state.z&&saved?.cat===state.cat;
  $('#favorite').textContent=matches?'✓ Preferencia guardada':'☆ Guardar tira y categoría';
  $('#favorite').setAttribute('aria-pressed',String(matches));
  $('#favorite').setAttribute('aria-label','Guardar preferencia: '+favoriteDescription(state));
  $('#favorite-summary').textContent=saved?'Guardado en este navegador: '+favoriteDescription(saved)+'.':'Elegí una categoría en Resultados o Tablas y guardala para próximas visitas.';
  $('#favorite-clear').hidden=!saved;
}
function saveFavorite(){
  try{
    localStorage.setItem(FAVORITE_KEY,JSON.stringify({version:1,z:state.z,cat:state.cat}));
    updateFavoriteControls();toast('Preferencia guardada: '+favoriteDescription(state));
  }catch{toast('No se pudo guardar en este navegador. Podés seguir usando la web.')}
}
function clearFavorite(){
  try{
    localStorage.removeItem(FAVORITE_KEY);updateFavoriteControls();$('#favorite').focus();
    toast('Preferencia eliminada de este navegador.');
  }catch{toast('No se pudo borrar la preferencia en este navegador.')}
}
// Renders replace controls. Remember their logical identity before removing them.
function captureRenderFocus(){
  const element=document.activeElement;
  const scope=element?.closest('#top-nav,#mobile-nav,#team-nav,#hero,#content');
  if(!scope)return null;
  const round=element.closest('[data-round-id]')?.getAttribute('data-round-id');
  const attributes=element.getAttributeNames().filter(name=>name.startsWith('data-')||name==='href').map(name=>[name,element.getAttribute(name)]);
  return {element,id:element.id,scope:scope.id,round,attributes};
}
function focusContent(round,scroll=false){
  const card=round?[...document.querySelectorAll('.fixture[data-round-id]')].find(el=>el.getAttribute('data-round-id')===round):null;
  const target=card||(state.view==='inicio'?$('#hero h1'):null)||$('#main');
  if(target){target.tabIndex=-1;target.focus({preventScroll:true});if(scroll)target.scrollIntoView({behavior:'instant',block:card?'center':'start'})}
}
function restoreRenderFocus(saved){
  if(!saved||saved.element.isConnected||document.activeElement!==document.body)return;
  let scope=document.getElementById(saved.scope);
  if(saved.round)scope=[...scope?.querySelectorAll('[data-round-id]')||[]].find(el=>el.getAttribute('data-round-id')===saved.round);
  const matches=saved.id?[document.getElementById(saved.id)]:saved.attributes.length?(scope?[scope,...scope.querySelectorAll('button,a,input,select,textarea,summary')]:[]).filter(el=>saved.attributes.every(([name,value])=>el.getAttribute(name)===value)):[];
  let target=matches.length===1?matches[0]:null;
  if(target?.disabled&&saved.attributes.some(([name])=>name==='data-step'))target=$('#round-select');
  if(!target&&saved.attributes.some(([name,value])=>name==='data-action'&&value==='clear-filters'))target=$('#fixture-search');
  if(target===scope&&saved.round)target.tabIndex=-1;
  if(target&&!target.disabled&&!target.closest('[hidden],[inert]')&&target.getClientRects().length)target.focus({preventScroll:true});
  else focusContent();
}
function render(scroll=false){$('#top-nav').innerHTML=Object.keys(VIEWS).map(v=>navButton(v)).join('');$('#mobile-nav').innerHTML=Object.keys(VIEWS).map(v=>navButton(v,true)).join('');$('#hero').innerHTML=hero();$('#team-nav').innerHTML=Object.keys(CONFIG).map(z=>`<button data-team="${z}" aria-pressed="${state.z===z}"><span class="team-code">${CODES[z]}</span><span class="team-copy"><strong>${esc(label(z))}</strong><small>ZONA ${esc(CONFIG[z].zona)}</small></span></button>`).join('');updateFavoriteControls();$('#content').innerHTML=({inicio:home,fixture,resultados:results,tablas:tables,ranking})[state.view]();document.title=`${VIEWS[state.view]} · ${label()} · Baby All Boys`;renderLive();renderNews();document.dispatchEvent(new CustomEvent('baby:statechange',{detail:{...state}}));if(scroll)$('#main').scrollIntoView({behavior:'instant',block:'start'});}
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');setTimeout(()=>$('#toast').classList.remove('show'),2800)}
function change(updates,{scroll=false,replace=false}={}){const viewChanged=updates.view&&updates.view!==state.view;Object.assign(state,updates);if(state.view==='fixture'&&!updates.round&&(updates.view||Object.hasOwn(updates,'filter')||Object.hasOwn(updates,'search')))state.round='';render(scroll);saveURL(replace);if(viewChanged||state.view==='fixture'&&updates.round)focusContent(state.view==='fixture'?state.round:null,true)}
document.addEventListener('click',e=>{const t=e.target.closest('button,a');if(!t)return;if(t.dataset.team){e.preventDefault();const z=t.dataset.team;change({z,cat:'general',round:t.dataset.round||'',search:'',teamChosen:true,view:t.dataset.view||(state.insta?'resultados':state.view)},{scroll:!!t.dataset.view});return}if(t.dataset.view){e.preventDefault();const u={view:t.dataset.view};if(t.dataset.round)u.round=t.dataset.round;if(t.dataset.filter)u.filter=t.dataset.filter;change(u,{scroll:state.view==='inicio'&&u.view!=='inicio'});if(u.view==='inicio')window.scrollTo({top:0,behavior:'instant'});return}if(t.dataset.filter){change({filter:t.dataset.filter});return}if(t.dataset.tournament){change({tournament:t.dataset.tournament});return}if(t.dataset.step){const opts=roundOptions(),index=opts.findIndex(p=>p.fecha_id===state.round);const p=opts[index+Number(t.dataset.step)];if(p)change({round:p.fecha_id});return}if(t.dataset.action==='refresh'){refreshData();return}if(t.dataset.copyAddress){copyAddress(t);return}if(t.dataset.action==='live'){document.querySelector('#live-hero-wrap')?.scrollIntoView({behavior:'smooth'});return}if(t.dataset.action==='help'){$('#help-dialog').showModal();return}if(t.dataset.action==='clear-filters'){change({filter:'todos',search:''});return}if(t.id==='favorite'){saveFavorite();return}if(t.id==='favorite-clear')clearFavorite();});
document.addEventListener('change',e=>{if(e.target.id==='category-select')change({cat:e.target.value});if(e.target.id==='round-select')change({round:e.target.value})});
document.addEventListener('input',e=>{if(e.target.id==='fixture-search'){state.round='';state.search=e.target.value;saveURL(true);const start=e.target.selectionStart;$('#content').innerHTML=fixture();const i=$('#fixture-search');i.focus();i.setSelectionRange?.(start,start)}});
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.dataset.fallback){const p=e.target.parentElement;p.classList.add('fallback');p.textContent=e.target.dataset.fallback}},true);
window.addEventListener('popstate',()=>{readState();render();focusContent(state.view==='fixture'?state.round:null,true)});
$('#help-dialog').addEventListener('click',e=>{if(e.target===$('#help-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close()}});
async function loadJSON(path){const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw new Error(path+' '+r.status);return r.json()}
function renderLive(){const wrap=$('#live-hero-wrap');if(!wrap)return;if(!LIVE||LIVE.activo!==true){wrap.innerHTML=`<div class="camera-offline"><span aria-hidden="true">◉</span><strong>Cámara del club</strong><span>${LIVE_ERROR?'No se pudo consultar la jornada en vivo. Intentaremos nuevamente.':'El enlace aparecerá cuando habiliten la transmisión de local.'}</span></div>`;return}const z=String(LIVE.zona||state.z).toLowerCase(),validZ=CONFIG[z]?z:state.z;const camera=window.BabyCamera?.link(LIVE)||'';wrap.innerHTML=`<article class="live-board"><div class="live-heading"><span class="status black">EN VIVO</span><span>${esc(label(validZ))} · ${esc(LIVE.categoria||'Jornada')}</span><span>${esc(LIVE.estado||'Previa')}${LIVE.minuto?' · '+esc(LIVE.minuto)+"′":''}</span></div><div class="live-match"><strong>${esc(LIVE.local||'Local')}</strong><span>${esc(LIVE.goles_local??'—')} – ${esc(LIVE.goles_visitante??'—')}</span><strong>${esc(LIVE.visitante||'Visitante')}</strong></div>${camera?`<a class="button-black" href="${esc(camera)}" target="_blank" rel="noopener">Ver cámara del club · YouTube ↗</a>`:'<p>Cámara no habilitada para esta jornada.</p>'}</article>`}
async function loadLive(){if(document.hidden)return;try{const data=await loadJSON('/api/live');LIVE=data.live;LIVE_ERROR=false}catch{LIVE=null;LIVE_ERROR=true}renderLive()}
function safeNews(item){if(!item||typeof item!=='object')return null;let u;try{u=new URL(item.url||item.link||'')}catch{return null}if(u.protocol!=='https:'||!['caallboys.com.ar','www.caallboys.com.ar','allboysdeprimera.com.ar','www.allboysdeprimera.com.ar'].includes(u.hostname))return null;const clean=(v,n)=>String(v??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,n);const title=clean(item.titulo,120);return title?{url:u.href,title,tag:clean(item.tag||item.fuente||'Actualidad',36),date:clean(item.fecha,20),description:clean(item.descripcion||item.resumen||'',220)}:null}
async function loadNews(){const data=await optionalJSON('data/noticias_allboys.json',null);NEWS=Array.isArray(data)?data.map(safeNews).filter(Boolean).slice(0,4):[];renderNews()}
function renderNews(){const el=$('#noticias-allboys');if(!el)return;el.innerHTML=NEWS.length?NEWS.map(n=>`<a class="news-card" href="${esc(n.url)}" target="_blank" rel="noopener"><small>${esc(n.tag)}${n.date?' · '+esc(n.date):''}</small><h3>${esc(n.title)}</h3><p>${esc(n.description)}</p><span>Leer en la fuente ↗</span></a>`).join(''):'<p class="news-empty">No se pudieron cargar las noticias. <a href="https://caallboys.com.ar/actualidad/" target="_blank" rel="noopener">Consultá las novedades en la web oficial ↗</a></p>'}
async function copyAddress(button){const address=button.dataset.copyAddress;if(!address)return;try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(address);toast('Dirección copiada')}catch{toast('No se pudo copiar. Seleccioná y copiá la dirección que se muestra.')}}
function searchIndex(){const z=state.z,items=[];(DB[z]?.fixture||[]).forEach(p=>items.push({view:'fixture',round:p.fecha_id,title:`${p.fecha} · ${p.local} vs ${p.visitante}`,detail:p.condicion,text:`${p.fecha} ${p.fecha_id} ${p.local} ${p.visitante}`}));const tb=DB[z]?.table||{};[['general',tb.general||[]],...Object.entries(tb.categorias||{})].forEach(([cat,rows])=>rows.forEach(r=>items.push({view:'tablas',cat,title:r.equipo,detail:`${cat==='general'?'General':cat} · ${r.pts??'—'} pts · PJ ${r.pj??'—'}`,text:`${r.equipo} ${cat}`})));Object.entries(DB[z]?.results?.general||{}).forEach(([fid,matches])=>matches.forEach(p=>{items.push({view:'resultados',round:fid,title:`${fid} · ${p.local} vs ${p.visitante}`,detail:`${p._manual?'Carga manual':p.estado||'Resultado publicado'}`,text:`${fid} ${p.fecha} ${p.local} ${p.visitante}`});Object.entries(p.resultados||{}).forEach(([cat,v])=>items.push({view:'resultados',round:fid,cat,title:`${fid} · Categoría ${cat}`,detail:`${p.local} ${v.local??'—'} – ${v.visitante??'—'} ${p.visitante}`,text:`${fid} ${cat} ${p.local} ${p.visitante}`}))}));return items}
function searchGlobal(){const input=$('#global-search-input'),box=$('#global-search-results');if(!input||!box)return;const q=norm(input.value);if(!q){box.innerHTML='';return}const found=searchIndex().filter(x=>norm(x.text).includes(q)).slice(0,40);box.innerHTML=found.length?`<p>${found.length} coincidencias${found.length===40?' (se muestran las primeras 40)':''} · ${esc(label())}</p>`+found.map(x=>`<button type="button" class="search-result" data-search-view="${x.view}" data-search-round="${x.round||''}" data-search-cat="${x.cat||'general'}"><strong>${esc(x.title)}</strong><small>${esc(x.detail)}</small><span>${VIEWS[x.view]} ↗</span></button>`).join(''):'<p>No encontramos coincidencias en esta tira.</p>'}
document.addEventListener('input',e=>{if(e.target.id==='global-search-input')searchGlobal()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-search-view]');if(!b)return;const u={view:b.dataset.searchView,round:b.dataset.searchRound,cat:b.dataset.searchCat,tournament:'clausura',filter:'todos',search:''};change(u,{scroll:true});$('#global-search').open=false;focusContent(u.view==='fixture'?u.round:null,true)});
document.addEventListener('baby:statechange',()=>{searchGlobal()});
setInterval(()=>{loadLive();const today=document.querySelector('.matchday[data-day]');if(today&&today.dataset.day!==fixedDay())render()},18000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){loadLive();if(Date.now()-loadedAt>5*60*1000)refreshData()}});
async function optionalJSON(path,fallback){try{return await loadJSON(path)}catch{return fallback}}
function mergeManual(z,base,fixture,manual=MANUAL){const combined=JSON.parse(JSON.stringify(base||{}));combined.general||={};combined.categorias||={};Object.entries(manual?.[z]||{}).forEach(([fid,value])=>{if(!value)return;const records=(Array.isArray(value)?value:[value]).filter(p=>p?.torneo&&p.torneo===base?.torneo);if(records.length)combined.general[fid]=records.map(p=>({...p,fecha_id:p.fecha_id||fid,fecha:p.fecha||fixture.find(f=>f.fecha_id===fid)?.fecha||fid,_manual:true}))});return combined}
async function loadZone(z,manual=MANUAL,errorsByZone=DATA_ERRORS){const paths={fixture:`data/${z}/fixture.json`,results:`data/${z}/resultados.json`,table:`data/${z}/tabla.json`,opening:`data/apertura-2026/${z}/tabla.json`};const out={fixture:[],results:{general:{}},table:{general:[],categorias:{}},opening:{general:[],categorias:{}}};const errors={};await Promise.all(Object.entries(paths).map(async([key,path])=>{try{const data=await loadJSON(path);if(key==='fixture'&&!Array.isArray(data))throw Error('Formato de fixture incorrecto');if(key==='opening'&&(data.torneo!=='apertura-2026'||data.zona!==({c:'C',i:'I',mat1:'MAT1',mat4:'MAT4'})[z]))throw Error('Torneo o zona incorrectos');out[key]=data}catch(e){errors[key]=true}}));out.fixture.sort((a,b)=>a.fecha_iso.localeCompare(b.fecha_iso));out.results=mergeManual(z,out.results,out.fixture,manual);errorsByZone[z]=errors;return out}
async function fetchData(){
  // Stage a complete attempt without changing the last published UI snapshot.
  const t=await loadJSON('data/torneo.json');if(!t.tiras)throw Error('Configuración de torneo inválida');
  const config=t.tiras;
  const [d,c,m,manualA]=await Promise.all([optionalJSON('data/clubes-direcciones.json',{}),optionalJSON('data/clubes-escudos.json',[]),optionalJSON('data/estado-fefi.json',{}),optionalJSON('data/resultados_manual.json',null)]);
  const manual=manualA||await optionalJSON('resultados_manual.json',{}),errors={};
  const zones=await Promise.all(Object.keys(config).map(async z=>[z,await loadZone(z,manual,errors)]));
  if(zones.every(([z])=>errors[z].fixture))throw Error('No se pudo cargar ningún fixture');
  CONFIG=config;DIRECTORY=d;CRESTS=c;META=m;MANUAL=manual;DATA_ERRORS=errors;DB=Object.fromEntries(zones);loadedAt=Date.now();
  window.BABY={state,DB,CONFIG,number,own,status,next,result,sourceUrl,tournament:t,mergeManual};return t;
}
function renderDataErrors(){const errors=DATA_ERRORS[state.z]||{};const relevant=state.view==='fixture'?['fixture','results']:state.view==='resultados'||state.view==='ranking'?['fixture','results']:state.view==='tablas'?[state.tournament==='apertura'?'opening':'table']:Object.keys(errors);if(!relevant.some(k=>errors[k]))return;$('#content').insertAdjacentHTML('afterbegin','<div class="data-alert" role="alert">No se pudo cargar parte de la información de esta tira. <button data-action="refresh">Volver a intentar</button></div>')}
const originalRender=render;render=function(scroll=false){const focused=captureRenderFocus();document.body.classList.toggle('modo-insta',!!state.insta);originalRender(scroll);if(state.insta&&!state.teamChosen)$('#content').innerHTML='<div class="empty"><h2>Elegí tu tira</h2><p>Tocá A, B, M1 o M4 para consultar sus resultados.</p></div>';renderDataErrors();$('#source-info').innerHTML=esc(freshnessText())+'<br>Baby All Boys · Sitio no oficial · <a href="'+contextualSourceUrl()+'" target="_blank" rel="noopener">Fuente oficial FEFI ↗</a>';restoreRenderFocus(focused)};
async function refreshData(){if(refreshing)return;refreshing=true;const btn=document.querySelector('[data-action="refresh"]');if(btn)btn.disabled=true;try{await fetchData();if(!CONFIG[state.z])state.z=Object.keys(CONFIG)[0];render();toast(Object.values(DATA_ERRORS).some(x=>Object.keys(x).length)?'Actualización parcial: hay datos que no se pudieron cargar':'Datos actualizados')}catch(e){toast('No se pudieron actualizar los datos. Se conserva lo que ya estaba cargado.')}finally{refreshing=false;if(btn?.isConnected)btn.disabled=false}}
async function init(){try{await fetchData();readState();render();saveURL(true);if(state.view==='fixture'&&state.round)focusContent(state.round,true);loadNews();loadLive();}catch(e){console.error(e);$('#content').innerHTML='<div class="empty"><h2>No se pudieron cargar los datos.</h2><p>Revisá tu conexión y volvé a intentar.</p><button class="button-black" onclick="location.reload()">Volver a cargar</button> <a class="text-btn" href="https://fefi.com.ar/2026-torneo-anual-baby-futbol/" target="_blank" rel="noopener">Consultar FEFI ↗</a></div>'}}
init();
