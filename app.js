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
  const days=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
  let dm=s.match(new RegExp('\\b('+days.join('|')+')( prochain)?\\b','i'));
  if(dm){const now=new Date();let add=(days.indexOf(dm[1].toLowerCase())-now.getDay()+7)%7;if(add===0)add=7;const d=new Date(now);d.setDate(now.getDate()+add);day=d.toISOString().slice(0,10);s=s.replace(dm[0],' ');}
  s=s.replace(/\s+à\s*$/i,'');
  return{time,day,text:clean(s)};
}
function segmentTasks(text){
  let t=' '+clean(text)+' ';
  t=t.replace(/\b(ensuite|puis|et puis|après ça|apres ca)\b/gi,'|');
  t=t.replace(/,\s*(je dois|il faut|je veux aller|rendez-vous|je vais)\b/gi,'|$1');
  t=t.replace(/\s+(je dois|il faut)\s+/gi,'|$1 ');
  return t.split('|').map(clean).filter(Boolean);
}
const FOOD=/\b(lait|pain|fraises?|concombres?|beurre|œufs?|oeufs?|fromage|pâtes|riz|poulet|viande|poisson|légumes?|fruits?|pommes?|bananes?|tomates?|salade|café|sucre|farine|huile|yaourts?|jambon|eau|jus|céréales|chocolat)\b/i;
function classify(text){
  const out=[];
  for(const seg of segmentTasks(text)){
    const w=extractWhen(seg);
    // Liste de courses : énumération d'aliments / "je veux du X, du Y"
    const items=seg.split(/,|\bet\b/).map(x=>clean(clean(x).replace(/^(je veux|il faut|acheter|prendre|je dois acheter)\s+/i,'').replace(/^(du|de la|des|de l'|le|la|les|un|une)\s+/i,''))).filter(Boolean);
    const foodCount=items.filter(i=>FOOD.test(i)).length;
    if((items.length>=2&&foodCount>=2)||/^(liste|courses)\s*:/i.test(seg)){
      out.push({type:'list',name:'Courses',items:items.map(cap)});continue;
    }
    if(/\brendez-vous\b|\brdv\b/i.test(seg)||/\b(dentiste|médecin|docteur|réunion|entretien)\b/i.test(seg)&&w.time){
      const title=cap(clean(w.text.replace(/^j'ai\s+/i,'').replace(/^rendez-vous\s+(chez\s+)?/i,'').replace(/^(chez\s+)/,'')))||'Rendez-vous';
      out.push({type:'event',title:title==='Rendez-vous'?'Rendez-vous':cap('Rendez-vous '+(title.replace(/^le |^la /,'').toLowerCase())),day:w.day||'today',time:w.time});continue;
    }
    if(/\barbre\b|\bidée\s*:/i.test(seg)||/\bpartir en vacances\b/i.test(seg)){
      out.push({type:'tree',title:cap(clean(w.text.replace(/^arbre\s*:?\s*/i,'')))});continue;
    }
    if(seg.length<3){out.push({type:'inbox',text:cap(seg)});continue;}
    let title=clean(w.text.replace(/^(je dois|il faut|je veux|pense-bête\s*:?)\s+/i,''));
    if(w.day&&w.day!=='today'){out.push({type:'event',title:cap(title),day:w.day,time:w.time});continue;}
    out.push({type:'postit',title:cap(title),day:'today',time:w.time});
  }
  return out;
}
function splitPostit(text){return classify(text).filter(x=>x.type==='postit'||x.type==='event').map(x=>({title:x.title,day:x.day,time:x.time}));}
if(typeof module!=='undefined')module.exports={classify,segmentTasks,splitPostit,extractWhen};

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
  const long=p.title.length>60||splitPostit(p.title).length>1;
  return `<article class="postit ${p.done?'done':''}" style="background:${p.color}">
    <p class="hand">${esc(p.title)}</p>
    ${(p.day||p.time)?`<span class="badge">${esc(dayLabel(p.day))}${p.time?' · '+p.time.replace(':','h'):''}</span>`:''}
    <div class="actions">
      <button data-act="toggle-postit" data-id="${p.id}">${p.done?'Rouvrir':'Fait'}</button>
      ${long&&!p.done?`<button data-act="split-postit" data-id="${p.id}">Découper en plusieurs post-its</button>`:''}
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
    ${t.branches.map(b=>`<div class="branch ${t.best===b.id?'best':''}"><strong>${esc(b.title)}</strong>
      <div class="grid">
      ${['cost','delay','pros','risks'].map((k,i)=>`<label>${['Coût','Délai','Avantage','Risque'][i]}<input data-branch="${t.id}|${b.id}|${k}" value="${esc(b[k]||'')}" placeholder="—"></label>`).join('')}
      </div><div class="actions"><button class="ghost-btn" data-act="best-branch" data-id="${t.id}|${b.id}">${t.mode==='comparer'?'La meilleure':'Idée finale'}</button><button class="ghost-btn" data-act="del-branch" data-id="${t.id}|${b.id}">Retirer</button></div></div>`).join('')}
    ${t.branches.length>1?`<h4>Versions comparées</h4><table><tr><th></th>${t.branches.map(b=>`<th>${esc(b.title)}</th>`).join('')}</tr>
      ${[['cost','Coût'],['delay','Délai'],['pros','Avantage'],['risks','Risque']].map(([k,l])=>`<tr><th>${l}</th>${t.branches.map(b=>`<td>${esc(b[k]||'—')}</td>`).join('')}</tr>`).join('')}</table>`:''}
    <div class="add-inline"><input placeholder="Nouvelle possibilité" data-add-branch="${t.id}" aria-label="Nouvelle possibilité"><button class="ghost-btn" data-act="del-tree" data-id="${t.id}">Supprimer l’arbre</button></div></section>`).join('')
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
  $('#proposals').innerHTML=list.length?`<h2 class="proposals-head">J'ai compris :</h2><p class="proposals-sub">Corrige ce qu'il faut, puis confirme. Rien n'est rangé avant ton tap.</p>`+list.map((p,i)=>`<section class="card proposal ${p.type}">
    <span class="type">${TYPE_LABEL[p.type]}</span>
    ${p.type==='list'?`<input data-prop="${i}|name" value="${esc(p.name)}"><textarea data-prop="${i}|items" rows="${p.items.length}">${esc(p.items.join('\n'))}</textarea>`
      :`<input data-prop="${i}|title" value="${esc(p.title||p.text||'')}">`}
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
    proposals[i][k]=k==='items'?el.value.split('\n').map(clean).filter(Boolean):el.value;});
}
function confirmProposals(){
  readProposals();let counts={};
  for(const p of proposals){
    counts[p.type]=(counts[p.type]||0)+1;
    if(p.type==='postit'&&p.day&&p.day!=='today')state.events.push({id:uid(),title:p.title,day:p.day,time:p.time||null});
    else if(p.type==='postit')state.postits.push({id:uid(),title:p.title,day:'today',date:TODAY_ISO,time:p.time||null,done:false,color:COLORS[state.postits.length%COLORS.length]});
    if(p.type==='list')state.lists.push({id:uid(),name:p.name||'Courses',items:p.items.map(t=>({id:uid(),text:t,done:false}))});
    if(p.type==='event')state.events.push({id:uid(),title:p.title,day:p.day,time:p.time||null});
    if(p.type==='tree')state.trees.push({id:uid(),title:p.title,mode:p.mode||'evoluer',branches:[],best:null});
    if(p.type==='inbox')state.inbox.push({id:uid(),text:p.text||p.title});
  }
  proposals=[];$('#dictation').value='';syncUnderstand();$('#proposals').innerHTML=`<p class="saved">Rangé : ${Object.entries(counts).map(([k,v])=>v+' '+TYPE_LABEL[k].toLowerCase()+(v>1?'s':'')).join(', ')} ✓</p>`;
  save();render();paperSound(true);
}

/* ---------- Actions ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const{id,act}=b.dataset;
  if(act==='confirm')confirmProposals();
  if(act==='cancel-props'){proposals=[];$('#proposals').innerHTML='';}
  if(act==='drop-prop'){readProposals();proposals.splice(+id,1);showProposals(proposals);}
  if(act==='toggle-postit'){const p=state.postits.find(x=>x.id===id);p.done=!p.done;paperSound(!p.done);save();render();}
  if(act==='del-postit'){state.postits=state.postits.filter(x=>x.id!==id);paperSound(false);save();render();}
  if(act==='split-postit'){const p=state.postits.find(x=>x.id===id);const parts=splitPostit(p.title);
    if(parts.length>1){state.postits=state.postits.filter(x=>x.id!==id);
      parts.forEach((x,i)=>{if(x.day&&x.day!=='today')state.events.push({id:uid(),title:x.title,day:x.day,time:x.time||null});else state.postits.push({id:uid(),title:x.title,day:'today',date:TODAY_ISO,time:x.time||null,done:false,color:COLORS[i%COLORS.length]});});
      paperSound(true);}save();render();}
  if(act==='del-list'){state.lists=state.lists.filter(x=>x.id!==id);save();render();}
  if(act==='del-event'){state.events=state.events.filter(x=>x.id!==id);save();render();}
  if(act==='del-tree'){state.trees=state.trees.filter(x=>x.id!==id);save();render();}
  if(act==='best-branch'){const[t,br]=id.split('|');state.trees.find(x=>x.id===t).best=br;save();render();}
  if(act==='del-branch'){const[t,br]=id.split('|');const tr=state.trees.find(x=>x.id===t);tr.branches=tr.branches.filter(x=>x.id!==br);save();render();}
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
  if(el.dataset.addBranch&&el.value.trim()){state.trees.find(x=>x.id===el.dataset.addBranch).branches.push({id:uid(),title:cap(clean(el.value)),cost:'',delay:'',pros:'',risks:''});save();render();}
  if(el.id==='postit-input'&&el.value.trim()){addPostitsDirect(el.value);el.value='';}
});
function addPostitsDirect(text){
  const parts=splitPostit(text);
  const list=parts.length?parts:[{title:cap(clean(text)),day:'today',time:null}];
  list.forEach((x,i)=>{if(x.day&&x.day!=='today')state.events.push({id:uid(),title:x.title,day:x.day,time:x.time||null});
    else state.postits.push({id:uid(),title:x.title,day:'today',date:TODAY_ISO,time:x.time||null,done:false,color:COLORS[(state.postits.length+i)%COLORS.length]});});
  save();render();paperSound(true);
  $('#postit-msg').textContent=list.length>1?`Découpé en ${list.length} éléments ✓ (aujourd’hui en post-its, demain en agenda)`:'Post-it collé ✓';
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
  $('#new-tree').onclick=()=>{const v=$('#tree-input').value.trim();if(v){state.trees.push({id:uid(),title:cap(clean(v)),mode:$('#tree-mode').value,branches:[],best:null});$('#tree-input').value='';save();render();}};
  render();
  if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js?v=20261217-1617').then(r=>r.update()).catch(()=>{});
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!sessionStorage.getItem('voxplan-reloaded')){sessionStorage.setItem('voxplan-reloaded','1');location.reload();}});}
}
document.addEventListener('DOMContentLoaded',init);
}
