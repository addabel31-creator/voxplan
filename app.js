'use strict';
/* Voxplan autonome — tri local, aucune donnée ne quitte l'appareil. */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const cap=s=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const clean=s=>s.replace(/\beuh+\b/gi,' ').replace(/\s+/g,' ').replace(/^[,.;\s]+|[,.;\s]+$/g,'').trim();

function extractWhen(t){
  let time=null,day=null,s=t;
  let m=s.match(/(\d{1,2})\s*h\s*(\d{2})?\b/i)||s.match(/(\d{1,2})\s*heures?\s*(\d{2})?\b/i);
  if(m){time=String(+m[1]).padStart(2,'0')+':'+(m[2]||'00');s=s.replace(m[0],' ');}
  if(/\bmidi\b/i.test(s)){time=time||'12:00';s=s.replace(/\bà midi\b|\bmidi\b/gi,' ');}
  if(/\bdemain\b/i.test(s)){day='tomorrow';s=s.replace(/\bdemain\b/gi,' ');}
  if(/aujourd'hui/i.test(s)){day='today';s=s.replace(/aujourd'hui/gi,' ');}
  if(/\bce soir\b/i.test(s)){day='today';time=time||'19:00';s=s.replace(/\bce soir\b/gi,' ');}
  if(/\bcet après-midi\b/i.test(s)){day='today';time=time||'14:00';s=s.replace(/\bcet après-midi\b/gi,' ');}
  if(/\bce matin\b/i.test(s)){day='today';s=s.replace(/\bce matin\b/gi,' ');}
  const days=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  let dm=s.match(new RegExp('\\b('+days.join('|')+')( prochain)?\\b','i'));
  if(dm){const now=new Date();let add=(days.indexOf(dm[1].toLowerCase())-now.getDay()+7)%7;if(add===0&&dm[2])add=7;const d=new Date(now);d.setDate(now.getDate()+add);day=d.toISOString().slice(0,10);s=s.replace(dm[0],' ');}
  s=s.replace(/\s+à\s*$/i,'');
  return{time,day,text:clean(s)};
}
function segmentTasks(text){
  let t=' '+clean(text)+' ';
  t=t.replace(/\b(ensuite|puis|et puis|après ça|apres ca)\b/gi,'|');
  t=t.replace(/,\s*(je dois|il faut|je veux aller|rendez-vous|je vais)\b/gi,'|$1');
  t=t.replace(/\s+(je dois|il faut)\s+/gi,'|$1 ');
  t=t.replace(/\s+(?=(demain|après-demain|aujourd'hui)\s+[a-zàâäéèêëîïôöùûüç]+(?:er|ir|re|oir)\b)/gi,'|');
  t=t.replace(/\s+et\s+(?=idée\b)/gi,'|');
  t=t.replace(/,\s*(?=idée\b)/gi,'|');
  return t.split('|').map(clean).filter(Boolean);
}
const FOOD=/\b(lait|pain|fraises?|concombres?|beurre|œufs?|oeufs?|fromage|pâtes|riz|poulet|viande|poisson|légumes?|fruits?|pommes?|bananes?|tomates?|salade|café|sucre|farine|huile|yaourts?|jambon|eau|jus|céréales|chocolat|croissants?|brioches?|biscuits?|carottes?|oignons?|oranges?|citrons?|thon|miel|confiture|savon|shampoing|dentifrice|lessive|piles|ampoules?)\b/i;
/* Courses, même sans virgules : « je veux du lait des bananes du pain ».
   Une énumération d'achats n'est JAMAIS un post-it en vrac. */
function parseShopping(raw){
  let text=clean(raw);
  const explicit=/\b(courses|acheter|il me faut|je veux|prendre|ingrédients)\b/i.test(text);
  text=text.replace(/^(?:pour\s+)?(?:les\s+)?courses\s*:?\s*/i,'')
    .replace(/^liste(?:\s+de\s+courses)?\s*:?\s*/i,'')
    .replace(/^(?:je\s+veux|il\s+me\s+faut|il\s+faut|je\s+dois\s+acheter|acheter|prendre)\s+/i,'');
  if(!text.includes(','))text=text.replace(/\s+(?=(?:du|des|de la|de l')\s)/gi,', ');
  const items=text.split(/[,;]|\s+et\s+/i)
    .map(x=>clean(clean(x).replace(/^(?:je\s+veux|acheter|prendre)\s+/i,'')
      .replace(/^(?:du|des|de la|de l'|le|la|les|un|une)\s+/i,'').replace(/\s+et$/i,'')))
    .filter(x=>x.length>1);
  if(items.length<2)return null;
  if(items.some(i=>/^[a-zàâäéèêëîïôöùûüç]+(?:er|ir|re|oir)\s+(chez|à|au|aux|le|la|les)\b/i.test(i)))return null;
  if(items.some(i=>i.split(/\s+/).length>5))return null;
  const food=items.filter(i=>FOOD.test(i)).length;
  if(food>=2||(explicit&&food>=1)||/\b(courses|acheter)\b/i.test(raw))return items.map(cap);
  return null;
}
function parseTree(seg){
  if(!/\b(arbre|idée|comparer)\b/i.test(seg)&&!/\bpartir en vacances\b/i.test(seg))return null;
  let text=clean(seg.replace(/^(?:arbre|idée)\s*:?\s*/i,'').replace(/^comparer\s+/i,''));
  const mode=/\bcomparer\b/i.test(seg)?'comparer':'evoluer';
  let title=text,branches=[];
  const vac=text.match(/^(partir en vacances)\s+(.+)$/i);
  if(vac){title=vac[1];
    // « été ou hiver montagne ou mer » = quatre possibilités, pas trois.
    let opts=vac[2];
    for(let i=0;i<4;i++)opts=opts.replace(/(\S+)\s+ou\s+(\S+)\s+(\S+)\s+ou\s+/gi,'$1, $2, $3 ou ');
    branches=opts.split(/[,;]|\s+ou\s+/i).map(x=>cap(clean(x))).filter(Boolean);}
  else{
    const parts=text.split(/[,;]/).map(clean).filter(Boolean);
    if(parts.length>1){title=parts[0];branches=parts.slice(1).flatMap(x=>x.split(/\s+ou\s+/i)).map(x=>cap(clean(x))).filter(Boolean);}
    else if(/\s+ou\s+/i.test(text)){
      const opts=text.split(/\s+ou\s+/i).map(clean).filter(Boolean);
      if(opts.length>1&&opts.every(o=>o.split(/\s+/).length<=4)){title=opts[0];branches=opts.slice(1).map(cap);}
    }
  }
  return{type:'tree',title:cap(clean(title)),mode,branches};
}
function classify(text){
  const out=[];
  const whole=parseShopping(text);
  if(whole&&segmentTasks(text).length<=1){out.push({type:'list',name:'Liste de courses',items:whole});return out;}
  for(const seg of segmentTasks(text)){
    const w=extractWhen(seg);
    const items=parseShopping(seg);
    if(items){out.push({type:'list',name:'Liste de courses',items});continue;}
    const tree=parseTree(seg);
    if(tree){out.push(tree);continue;}
    if(/\brendez-vous\b|\brdv\b/i.test(seg)||(/\b(dentiste|médecin|docteur|réunion|entretien|formation)\b/i.test(seg)&&(w.time||w.day))){
      const title=cap(clean(w.text.replace(/^j'ai\s+/i,'').replace(/^rendez-vous\s+/i,'')))||'Rendez-vous';
      out.push({type:'event',title:title==='Rendez-vous'?'Rendez-vous':cap('Rendez-vous '+title.toLowerCase()),day:w.day||'today',time:w.time});continue;
    }
    if(seg.length<3){out.push({type:'inbox',text:cap(seg)});continue;}
    let title=clean(w.text.replace(/^(je dois|il faut|je veux|pense-bête\s*:?)\s+/i,''));
    if(w.day&&w.day!=='today'){out.push({type:'event',title:cap(title),day:w.day,time:w.time});continue;}
    out.push({type:'postit',title:cap(title),day:'today',time:w.time});
  }
  return out;
}
/* Séparer / reclasser : chaque chose à sa vraie place, liste comprise. */
function splitPostit(text){return classify(text);}
if(typeof module!=='undefined')module.exports={classify,segmentTasks,splitPostit,extractWhen,parseShopping,parseTree};

if(typeof document!=='undefined'){
/* ---------- État local ---------- */
const KEY='voxplan-v2';
let state={postits:[],lists:[],events:[],trees:[],inbox:[],sound:true};
try{Object.assign(state,JSON.parse(localStorage.getItem(KEY)||'{}'));}catch(e){}
const TODAY_ISO=new Date().toLocaleDateString('en-CA');
state.postits=(state.postits||[]).filter(p=>(p.date||TODAY_ISO)===TODAY_ISO&&(p.day==='today'||!p.day));
const save=()=>localStorage.setItem(KEY,JSON.stringify(state));
const COLORS=['#ffe58a','#ffd1dc','#c8f2c0','#bfe3ff','#e6d7ff','#ffe0b8'];
const dayLabel=d=>d==='today'?"Aujourd'hui":d==='tomorrow'?'Demain':d?new Date(d+'T12:00').toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}):'';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Son papier ---------- */
let audioCtx=null;
function paperSound(up=true){
  if(!state.sound)return;
  try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
    const dur=.18,buf=audioCtx.createBuffer(1,audioCtx.sampleRate*dur,audioCtx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,1.5);
    const src=audioCtx.createBufferSource();src.buffer=buf;
    const f=audioCtx.createBiquadFilter();f.type='bandpass';f.Q.value=.8;
    f.frequency.setValueAtTime(up?900:2200,audioCtx.currentTime);
    f.frequency.exponentialRampToValueAtTime(up?2600:700,audioCtx.currentTime+dur);
    const g=audioCtx.createGain();g.gain.value=.25;
    src.connect(f).connect(g).connect(audioCtx.destination);src.start();
  }catch(e){}
}

/* ---------- Rendu ---------- */
function postitHTML(p){
  const long=true;
  return `<article class="postit ${p.done?'done':''}" style="background:${p.color}">
    <p class="hand">${esc(p.title)}</p>
    ${(p.day||p.time)?`<span class="badge">${esc(dayLabel(p.day))}${p.time?' · '+p.time.replace(':','h'):''}</span>`:''}
    <div class="actions">
      <button data-act="toggle-postit" data-id="${p.id}">${p.done?'Rouvrir':'Fait'}</button>
      ${long&&!p.done?`<button data-act="split-postit" data-id="${p.id}">Séparer / reclasser</button>`:''}
      <button data-act="del-postit" data-id="${p.id}" aria-label="Décoller">✕</button>
    </div></article>`;
}
function render(){
  const open=state.postits.filter(p=>!p.done);
  const today=$('#today-board');
  if(open.length){
    today.hidden=false;
    today.innerHTML=`<div class="cork-head"><h2>Aujourd'hui</h2><p>${open.length} post-it${open.length>1?'s':''} à faire</p><button class="see-board" type="button" data-goto="postits">Voir le tableau</button></div>
    <div class="today-grid">${open.map(p=>`<button type="button" class="today-note" data-goto="postits" style="background:${p.color}" aria-label="Post-it du jour : ${esc(p.title)}. Ouvrir le tableau des post-its"><span class="hand">${esc(p.title)}</span>${p.time?`<span class="badge">${p.time.replace(':','h')}</span>`:''}</button>`).join('')}</div>`;
  }else{today.hidden=true;today.innerHTML='';}
  $('#board').innerHTML=state.postits.length?state.postits.map(postitHTML).join(''):'<p class="empty">Aucun post-it. Dictez : « ranger ma chambre, ensuite chercher les enfants à 14 heures ».</p>';
  const remaining=open.length;
  $('#badge-postits').textContent=remaining||'';$('#badge-postits').hidden=!remaining;
  $('#badge-trier').textContent=state.inbox.length||'';$('#badge-trier').hidden=!state.inbox.length;
  $('#lists').innerHTML=state.lists.length?state.lists.map(l=>{
    const left=l.items.filter(i=>!i.done).length;
    return `<section class="card list-card"><h3>${esc(l.name)}</h3><p class="muted">${left?`Plus que ${left} à prendre`:'Tout est pris ✓'}</p>
    ${l.items.map(i=>`<label class="item ${i.done?'done':''}"><input type="checkbox" data-act="toggle-item" data-list="${l.id}" data-id="${i.id}" ${i.done?'checked':''}><span>${esc(i.text)}</span>${i.done?'<em class="fait">Fait</em>':''}</label>`).join('')}
    <div class="add-inline"><input placeholder="Ajouter…" data-add-item="${l.id}" aria-label="Ajouter un article"><button class="ghost-btn" data-act="del-list" data-id="${l.id}">Supprimer la liste</button></div></section>`;
  }).join(''):'<p class="empty" style="margin-top:1rem">Aucune liste. Dictez vos courses en vrac.</p>';
  $('#events').innerHTML=state.events.length?[...state.events].sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time)).map(e=>{
    const d=e.day==='today'?new Date():e.day==='tomorrow'?new Date(Date.now()+864e5):new Date(e.day+'T12:00');
    return `<section class="card event-card"><div class="date-chip"><b>${d.getDate()}</b><span>${d.toLocaleDateString('fr-FR',{month:'short'})}</span></div><div class="grow"><strong>${esc(e.title)}</strong><div class="muted" style="text-transform:capitalize">${esc(dayLabel(e.day))}${e.time?' · '+e.time.replace(':','h'):''}</div></div><button class="icon-btn" data-act="del-event" data-id="${e.id}" aria-label="Supprimer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></section>`;
  }).join('')
    :'<p class="empty" style="margin-top:1rem">Aucun rendez-vous. Dictez : « rendez-vous chez le dentiste mardi prochain à 14h30 ».</p>';
  $('#trees').innerHTML=state.trees.length?state.trees.map(t=>`<section class="card tree-card"><h3>${esc(t.title)}</h3><p class="muted">${t.mode==='comparer'?'Comparer les possibilités face à face, puis retenir la meilleure.':'Faire évoluer : possibilités, chemin, idée finale.'}</p>${t.best?`<p class="best-line">${t.mode==='comparer'?'La meilleure':'Idée finale'} : ${esc((t.branches.find(b=>b.id===t.best)||{}).title||'')}</p>`:''}
    ${t.branches.map(b=>`<div class="branch ${t.best===b.id?'best':''}" style="${b.discarded?'opacity:.55':''}"><strong style="${b.discarded?'text-decoration:line-through':''}">${esc(b.title)}</strong>${b.discarded?' <em>Écartée</em>':''}
      <div class="grid">
      ${['cost','delay','pros','risks'].map((k,i)=>`<label>${['Coût','Délai','Avantage','Risque'][i]}<input data-branch="${t.id}|${b.id}|${k}" value="${esc(b[k]||'')}" placeholder="—"></label>`).join('')}
      </div>
      ${(b.children||[]).length?`<ol class="steps">${b.children.map(c=>`<li>${esc(c)}</li>`).join('')}</ol>`:''}
      <div class="add-inline"><input placeholder="Continuer ce chemin : et ensuite ?" data-add-step="${t.id}|${b.id}" aria-label="Continuer ce chemin"></div>
      <div class="actions"><button class="ghost-btn" data-act="best-branch" data-id="${t.id}|${b.id}">${t.mode==='comparer'?'La meilleure':'Idée finale'}</button><button class="ghost-btn" data-act="discard-branch" data-id="${t.id}|${b.id}">${b.discarded?'Reprendre':'Écarter'}</button><button class="ghost-btn" data-act="del-branch" data-id="${t.id}|${b.id}">Retirer</button></div></div>`).join('')}
    ${t.branches.length>1?`<h4>Versions comparées</h4><table><tr><th></th>${t.branches.map(b=>`<th>${esc(b.title)}</th>`).join('')}</tr>
      ${[['cost','Coût'],['delay','Délai'],['pros','Avantage'],['risks','Risque']].map(([k,l])=>`<tr><th>${l}</th>${t.branches.map(b=>`<td>${esc(b[k]||'—')}</td>`).join('')}</tr>`).join('')}</table>`:''}
    <div class="add-inline"><input placeholder="Possibilités : été, hiver, montagne… (plusieurs d'un coup)" data-add-branch="${t.id}" aria-label="Nouvelle possibilité"><button class="ghost-btn" data-act="del-tree" data-id="${t.id}">Supprimer l’arbre</button></div></section>`).join('')
    :'<p class="empty" style="margin-top:1rem">Aucune idée pour le moment. Écrivez votre idée de départ ci-dessus.</p>';
  $('#inbox').innerHTML=state.inbox.length?state.inbox.map(x=>`<section class="card event-card"><span class="grow">${esc(x.text)}</span><button class="ghost-btn" data-act="inbox-postit" data-id="${x.id}">Post-it</button><button class="icon-btn" data-act="del-inbox" data-id="${x.id}" aria-label="Supprimer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button></section>`).join('')
    :'<p class="empty" style="margin-top:1rem">Rien à trier. Tout est rangé ✓</p>';
  $('#sound-btn').innerHTML=(state.sound
    ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>Bruit de papier : oui'
    :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>Bruit de papier : non');
}

/* ---------- Aperçu J'ai compris ---------- */
let proposals=[];
const TYPE_LABEL={postit:'Post-it',list:'Liste',event:'Rendez-vous',tree:'Arbre d’idées',inbox:'À trier'};
function showProposals(list){
  proposals=list;
  $('#proposals').innerHTML=list.length?`<h2 class="proposals-head">J'ai compris :</h2><p class="proposals-sub">Chaque chose est séparée et dit où elle va. Pas la bonne place ? Touche la bonne catégorie. Rien n'est rangé avant ton tap.</p>`+list.map((p,i)=>`<section class="card proposal ${p.type}">
    <span class="type">${TYPE_LABEL[p.type]}</span> <strong>→ Va en ${DEST_LABEL[p.type]}${(p.type==='postit'||p.type==='event')&&p.day?' · '+dayLabel(p.day):''}${p.time?' · '+p.time.replace(':','h'):''}</strong>
    <div class="row" style="flex-wrap:wrap;margin:.4rem 0">${Object.keys(TYPE_LABEL).map(t=>`<button type="button" class="ghost-btn" data-act="prop-type" data-id="${i}|${t}" aria-pressed="${p.type===t}">${TYPE_LABEL[t]}</button>`).join('')}</div>
    ${p.type==='list'?`<input data-prop="${i}|name" value="${esc(p.name)}"><textarea data-prop="${i}|items" rows="${p.items.length}" aria-label="Articles, un par ligne">${esc(p.items.join('\n'))}</textarea>`
      :`<input data-prop="${i}|title" value="${esc(p.title||p.text||'')}">`}
    ${p.type==='tree'?`<textarea data-prop="${i}|branches" rows="${Math.max(2,(p.branches||[]).length)}" placeholder="Possibilités, une par ligne" aria-label="Possibilités, une par ligne">${esc((p.branches||[]).join('\n'))}</textarea>`:''}
    ${(p.type==='postit'||p.type==='event')?`<div class="row"><select data-prop="${i}|day">
      <option value="today" ${p.day==='today'?'selected':''}>Aujourd’hui</option>
      <option value="tomorrow" ${p.day==='tomorrow'?'selected':''}>Demain</option>
      ${p.day&&p.day!=='today'&&p.day!=='tomorrow'?`<option value="${p.day}" selected>${dayLabel(p.day)}</option>`:''}</select>
      <input type="time" data-prop="${i}|time" value="${p.time||''}"></div>`:''}
    <button class="ghost-btn" style="margin-top:.6rem" data-act="drop-prop" data-id="${i}">Retirer</button></section>`).join('')
    +`<div class="confirm-row"><button class="confirm" data-act="confirm">C'est bon, range tout</button><button class="cancel" data-act="cancel-props">Annuler</button></div>`
    :'<p class="empty" style="margin-top:1rem">Je n’ai rien compris, réessayez autrement.</p>';
  $('#proposals').scrollIntoView({behavior:'smooth'});
}
function readProposals(){
  $$('#proposals [data-prop]').forEach(el=>{const[i,k]=el.dataset.prop.split('|');if(!proposals[i])return;
    proposals[i][k]=(k==='items'||k==='branches')?el.value.split('\n').map(clean).filter(Boolean):el.value;});
}
const DEST_LABEL={postit:"post-it pour aujourd'hui",list:'liste de courses dans Listes',event:"rendez-vous dans l'Agenda",tree:"arbre d'idées",inbox:'à trier'};
function insertClassified(list){
  const counts={};
  for(const p of list){
    const type=(p.type==='postit'&&p.day&&p.day!=='today')?'event':p.type;
    counts[type]=(counts[type]||0)+1;
    if(type==='postit')state.postits.push({id:uid(),title:p.title,day:'today',date:TODAY_ISO,time:p.time||null,done:false,color:COLORS[state.postits.length%COLORS.length]});
    if(type==='list')state.lists.push({id:uid(),name:p.name||'Liste de courses',items:(p.items||[]).map(t=>({id:uid(),text:t,done:false}))});
    if(type==='event')state.events.push({id:uid(),title:p.title,day:p.day||'today',time:p.time||null});
    if(type==='tree')state.trees.push({id:uid(),title:p.title,mode:p.mode||'evoluer',branches:(p.branches||[]).map(t=>({id:uid(),title:t,cost:'',delay:'',pros:'',risks:'',children:[]})),best:null});
    if(type==='inbox')state.inbox.push({id:uid(),text:p.text||p.title});
  }
  return counts;
}
function countsLabel(counts){return Object.entries(counts).map(([k,v])=>v+' '+DEST_LABEL[k]+(v>1?'s':'')).join(', ');}
function confirmProposals(){
  readProposals();const counts=insertClassified(proposals);
  proposals=[];$('#dictation').value='';syncUnderstand();$('#proposals').innerHTML=`<p class="saved">Rangé : ${countsLabel(counts)} ✓</p>`;
  save();render();paperSound(true);
}

/* ---------- Actions ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const{id,act}=b.dataset;
  if(act==='confirm')confirmProposals();
  if(act==='cancel-props'){proposals=[];$('#proposals').innerHTML='';}
  if(act==='drop-prop'){readProposals();proposals.splice(+id,1);showProposals(proposals);}
  if(act==='prop-type'){readProposals();const[i,t]=id.split('|');const p=proposals[+i];if(p){p.type=t;
    if(t==='list'&&!p.items){p.name='Liste de courses';p.items=parseShopping(p.title||'')||[p.title||''].filter(Boolean);}
    if(t==='tree'&&!p.branches)p.branches=[];
    if((t==='postit'||t==='event')&&!p.title)p.title=p.name||'';
    if(t==='postit')p.day='today';if(t==='event'&&!p.day)p.day='tomorrow';
    showProposals(proposals);}}
  if(act==='toggle-postit'){const p=state.postits.find(x=>x.id===id);p.done=!p.done;paperSound(!p.done);save();render();}
  if(act==='del-postit'){state.postits=state.postits.filter(x=>x.id!==id);paperSound(false);save();render();}
  if(act==='split-postit'){const p=state.postits.find(x=>x.id===id);if(p){const parts=classify(p.title);
    const changed=parts.length>1||(parts.length===1&&parts[0].type!=='postit');
    if(changed){state.postits=state.postits.filter(x=>x.id!==id);const counts=insertClassified(parts);
      paperSound(true);save();render();
      const msg=$('#postit-msg');if(msg)msg.textContent='Séparé et reclassé : '+countsLabel(counts)+' ✓';
      if(counts.list&&!counts.postit)goTo('listes');else if(counts.tree&&!counts.postit)goTo('arbre');
      else if(counts.event&&!counts.postit)goTo('agenda');}
    else{const msg=$('#postit-msg');if(msg)msg.textContent="Une seule chose là-dedans, déjà à sa place : je la laisse comme elle est.";}}}
  if(act==='del-list'){state.lists=state.lists.filter(x=>x.id!==id);save();render();}
  if(act==='del-event'){state.events=state.events.filter(x=>x.id!==id);save();render();}
  if(act==='del-tree'){state.trees=state.trees.filter(x=>x.id!==id);save();render();}
  if(act==='best-branch'){const[t,br]=id.split('|');state.trees.find(x=>x.id===t).best=br;save();render();}
  if(act==='del-branch'){const[t,br]=id.split('|');const tr=state.trees.find(x=>x.id===t);tr.branches=tr.branches.filter(x=>x.id!==br);save();render();}
  if(act==='discard-branch'){const[t,br]=id.split('|');const b=state.trees.find(x=>x.id===t).branches.find(x=>x.id===br);b.discarded=!b.discarded;save();render();}
  if(act==='del-inbox'){state.inbox=state.inbox.filter(x=>x.id!==id);save();render();}
  if(act==='inbox-postit'){const x=state.inbox.find(y=>y.id===id);state.inbox=state.inbox.filter(y=>y.id!==id);
    state.postits.push({id:uid(),title:x.text,day:'today',date:TODAY_ISO,time:null,done:false,color:COLORS[0]});paperSound(true);save();render();}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.dataset.act==='toggle-item'){const l=state.lists.find(x=>x.id===el.dataset.list);const i=l.items.find(x=>x.id===el.dataset.id);i.done=el.checked;save();render();}
  if(el.dataset.branch){const[t,br,k]=el.dataset.branch.split('|');state.trees.find(x=>x.id===t).branches.find(x=>x.id===br)[k]=el.value;save();}
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter')return;const el=e.target;
  if(el.dataset.addItem&&el.value.trim()){state.lists.find(x=>x.id===el.dataset.addItem).items.push({id:uid(),text:cap(clean(el.value)),done:false});save();render();}
  if(el.dataset.addBranch&&el.value.trim()){const tr=state.trees.find(x=>x.id===el.dataset.addBranch);
    el.value.split(/[,;]|\s+ou\s+/i).map(x=>cap(clean(x))).filter(Boolean).forEach(title=>tr.branches.push({id:uid(),title,cost:'',delay:'',pros:'',risks:'',children:[]}));save();render();}
  if(el.dataset.addStep&&el.value.trim()){const[t,br]=el.dataset.addStep.split('|');const b=state.trees.find(x=>x.id===t).branches.find(x=>x.id===br);
    b.children=b.children||[];b.children.push(cap(clean(el.value)));save();render();}
  if(el.id==='postit-input'&&el.value.trim()){addPostitsDirect(el.value);el.value='';}
});
function addPostitsDirect(text){
  const parts=classify(text);
  const list=parts.length?parts:[{type:'postit',title:cap(clean(text)),day:'today',time:null}];
  const counts=insertClassified(list);
  save();render();paperSound(true);
  $('#postit-msg').textContent='Rangé : '+countsLabel(counts)+' ✓';
  if(counts.list&&!counts.postit)goTo('listes');
}

/* ---------- Dictée ---------- */
function micFail(msg){const e=$('#mic-error');e.textContent=msg;e.hidden=false;}
function dictate(target){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){micFail('La dictée vocale n’est pas disponible dans ce navigateur. Écris ou dicte avec le micro de ton clavier.');target.focus();return;}
  $('#mic-error').hidden=true;
  const r=new SR();r.lang='fr-FR';r.interimResults=true;
  const btn=$('#mic');
  r.onstart=()=>{btn.classList.add('listening');$('#mic-title').textContent='Je t’écoute… parle librement';$('#mic-sub').textContent='Touche à nouveau pour arrêter, puis lance le tri.';};
  r.onend=()=>{btn.classList.remove('listening');$('#mic-title').textContent='Touche le micro et dicte';$('#mic-sub').textContent='Ou écris / dicte avec le micro de ton clavier ci-dessous.';syncUnderstand();};
  r.onresult=e=>{target.value=[...e.results].map(x=>x[0].transcript).join(' ');syncUnderstand();};
  r.onerror=()=>micFail('Dictée interrompue. Réessaie ou utilise le micro du clavier.');
  try{r.start();}catch(e){micFail('Impossible de démarrer le micro. Écris ou dicte avec le clavier.');}
}
function syncUnderstand(){$('#understand').disabled=!$('#dictation').value.trim();}
function goTo(tab){$$('.tab').forEach(x=>x.classList.toggle('active',x.dataset.tab===tab));
  $$('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+tab));window.scrollTo({top:0});}
function init(){
  $$('.tab').forEach(t=>t.onclick=()=>goTo(t.dataset.tab));
  document.addEventListener('click',e=>{const g=e.target.closest('[data-goto]');if(g)goTo(g.dataset.goto);});
  $('#dictation').addEventListener('input',syncUnderstand);
  $('#understand').onclick=()=>{const v=$('#dictation').value.trim();if(v)showProposals(classify(v));};
  $('#mic').onclick=()=>dictate($('#dictation'));
  $('#mic-postit').onclick=()=>dictate($('#postit-input'));
  $('#add-postit').onclick=()=>{const v=$('#postit-input').value.trim();if(v){addPostitsDirect(v);$('#postit-input').value='';}};
  $('#sound-btn').onclick=()=>{state.sound=!state.sound;save();render();if(state.sound)paperSound(true);};
  $('#new-list').onclick=()=>{state.lists.push({id:uid(),name:'Courses',items:[]});save();render();};
  $('#new-tree').onclick=()=>{const v=$('#tree-input').value.trim();if(v){
    const branches=($('#tree-branches')?$('#tree-branches').value:'').split(/[\n,;]|\s+ou\s+/i).map(x=>cap(clean(x))).filter(Boolean)
      .map(title=>({id:uid(),title,cost:'',delay:'',pros:'',risks:'',children:[]}));
    state.trees.push({id:uid(),title:cap(clean(v)),mode:$('#tree-mode').value,branches,best:null});
    $('#tree-input').value='';if($('#tree-branches'))$('#tree-branches').value='';save();render();}};
  render();
  if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js?v=20261217-1748').then(r=>r.update()).catch(()=>{});
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!sessionStorage.getItem('voxplan-reloaded')){sessionStorage.setItem('voxplan-reloaded','1');location.reload();}});}
}
document.addEventListener('DOMContentLoaded',init);
}
