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
      const rest=clean(w.text.replace(/^j'ai\s+/i,'').replace(/^rendez-vous\s*/i,''));
      out.push({type:'event',title:rest?cap('Rendez-vous '+rest):'Rendez-vous',day:w.day||'today',time:w.time});continue;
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
const KEY='voxplan-v2'; /* mêmes clés que la version téléphone : aucune donnée écrasée */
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
    <p>${esc(p.title)}</p>
    ${(p.day||p.time)?`<span class="badge">${esc(dayLabel(p.day))}${p.time?' · '+p.time.replace(':','h'):''}</span>`:''}
    <div class="row">
      <button data-act="toggle-postit" data-id="${p.id}">${p.done?'Rouvrir':'Fait'}</button>
      ${long&&!p.done?`<button data-act="split-postit" data-id="${p.id}">Découper en plusieurs post-its</button>`:''}
      <button data-act="del-postit" data-id="${p.id}" aria-label="Décoller">✕</button>
    </div></article>`;
}
function render(){
  $('#board').innerHTML=state.postits.length?state.postits.map(postitHTML).join(''):'<p class="empty">Aucun post-it pour aujourd’hui. Dicte ou écris tes choses à faire du jour, elles se colleront ici.</p>';
  const remaining=state.postits.filter(p=>!p.done).length;
  $('#badge-postits').textContent=remaining||'';$('#badge-postits').style.display=remaining?'inline-block':'none';
  $('#lists').innerHTML=state.lists.length?state.lists.map(l=>{
    const left=l.items.filter(i=>!i.done).length;
    const pct=l.items.length?Math.round((l.items.length-left)/l.items.length*100):0;
    return `<section class="card"><h3>${esc(l.name)}</h3><div class="progress"><i style="width:${pct}%"></i></div><p class="muted">${left?`Plus que ${left} à prendre`:'Tout est pris ✓'}</p>
    ${l.items.map(i=>`<label class="item ${i.done?'done':''}"><input type="checkbox" data-act="toggle-item" data-list="${l.id}" data-id="${i.id}" ${i.done?'checked':''}><span>${esc(i.text)}</span>${i.done?'<em class="fait">Fait</em>':''}</label>`).join('')}
    <div class="row"><input placeholder="Ajouter…" data-add-item="${l.id}"><button class="ghost" data-act="del-list" data-id="${l.id}">Supprimer la liste</button></div></section>`;
  }).join(''):'<p class="empty">Aucune liste. Dicte tes courses en vrac, une ligne par produit.</p>';
  $('#events').innerHTML=state.events.length?[...state.events].sort((a,b)=>(a.day+(a.time||'')).localeCompare(b.day+(b.time||''))).map(e=>
    `<section class="card event"><div class="when"><b>${e.time?e.time.replace(':','h'):'—'}</b><small>${esc(dayLabel(e.day))}</small></div><div class="what"><strong>${esc(e.title)}</strong><span class="muted">${esc(dayLabel(e.day))}${e.time?' à '+e.time.replace(':','h'):''}</span></div><button class="ghost" data-act="del-event" data-id="${e.id}" aria-label="Supprimer">✕</button></section>`).join('')
    :'<p class="empty">Aucun rendez-vous. Dicte un rendez-vous avec son jour et son heure, il se rangera ici.</p>';
  $('#trees').innerHTML=state.trees.length?state.trees.map(t=>`<section class="card"><h3>${esc(t.title)}</h3><p class="muted">${t.mode==='comparer'?'Comparer les possibilités face à face, puis retenir la meilleure.':'Faire évoluer : possibilités, chemin, idée finale.'}</p>${t.best?`<p class="best-banner">${t.mode==='comparer'?'La meilleure':'Idée finale'} : ${esc((t.branches.find(b=>b.id===t.best)||{}).title||'')}</p>`:''}
    ${t.branches.map(b=>`<div class="branch"><strong>${esc(b.title)}</strong>
      <div class="grid">
      ${['cost','delay','pros','risks'].map((k,i)=>`<label>${['Coût','Délai','Avantage','Risque'][i]}<input data-branch="${t.id}|${b.id}|${k}" value="${esc(b[k]||'')}" placeholder="—"></label>`).join('')}
      </div><button class="ghost" data-act="best-branch" data-id="${t.id}|${b.id}">${t.mode==='comparer'?'La meilleure':'Idée finale'}</button> <button class="ghost" data-act="del-branch" data-id="${t.id}|${b.id}">Retirer</button></div>`).join('')}
    ${t.branches.length>1?`<h4>Versions comparées</h4><table><tr><th></th>${t.branches.map(b=>`<th>${esc(b.title)}</th>`).join('')}</tr>
      ${[['cost','Coût'],['delay','Délai'],['pros','Avantage'],['risks','Risque']].map(([k,l])=>`<tr><th>${l}</th>${t.branches.map(b=>`<td>${esc(b[k]||'—')}</td>`).join('')}</tr>`).join('')}</table>`:''}
    <div class="row"><input placeholder="Nouvelle possibilité" data-add-branch="${t.id}"><button class="ghost" data-act="del-tree" data-id="${t.id}">Supprimer l’arbre</button></div></section>`).join('')
    :'<p class="empty">Aucune idée pour le moment. Écrivez votre idée de départ ci-dessus.</p>';
  $('#inbox').innerHTML=state.inbox.length?state.inbox.map(x=>`<section class="card row between"><span>${esc(x.text)}</span><span class="row"><button class="ghost" data-act="inbox-postit" data-id="${x.id}">Post-it</button><button class="ghost" data-act="del-inbox" data-id="${x.id}">✕</button></span></section>`).join('')
    :'<p class="empty">Rien à trier. Tout est rangé ✓</p>';
  $('#sound-btn').textContent=state.sound?'Son papier : oui':'Son papier : non';
}

/* ---------- Aperçu J'ai compris ---------- */
let proposals=[];
const TYPE_LABEL={postit:'📌 Post-it',list:'🛒 Liste',event:'📅 Rendez-vous',tree:'🌳 Arbre d’idées',inbox:'❓ À trier'};
function showProposals(list){
  proposals=list;
  $('#proposals').innerHTML=list.length?`<h3 class="understood">J’ai compris</h3><p class="muted">Vérifie, corrige si besoin, puis je range.</p>`+list.map((p,i)=>`<section class="card proposal">
    <div class="type">${TYPE_LABEL[p.type]}</div>
    ${p.type==='list'?`<input data-prop="${i}|name" value="${esc(p.name)}"><textarea data-prop="${i}|items" rows="${p.items.length}">${esc(p.items.join('\n'))}</textarea>`
      :`<input data-prop="${i}|title" value="${esc(p.title||p.text||'')}">`}
    ${(p.type==='postit'||p.type==='event')?`<div class="row"><select data-prop="${i}|day">
      <option value="today" ${p.day==='today'?'selected':''}>Aujourd’hui</option>
      <option value="tomorrow" ${p.day==='tomorrow'?'selected':''}>Demain</option>
      ${p.day&&p.day!=='today'&&p.day!=='tomorrow'?`<option value="${p.day}" selected>${dayLabel(p.day)}</option>`:''}</select>
      <input type="time" data-prop="${i}|time" value="${p.time||''}"></div>`:''}
    <button class="ghost" data-act="drop-prop" data-id="${i}">Retirer</button></section>`).join('')
    +`<div class="confirm-row"><button class="primary" data-act="confirm">C’est bon, range tout</button><button class="ghost" data-act="cancel-props">Annuler</button></div>`
    :'<p class="empty">Je n’ai rien compris, réessayez autrement.</p>';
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
  proposals=[];$('#proposals').innerHTML=`<p class="ok">Rangé : ${Object.entries(counts).map(([k,v])=>v+' '+TYPE_LABEL[k].slice(2).toLowerCase()+(v>1?'s':'')).join(', ')} ✓</p>`;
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
function dictate(target){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){alert('La dictée vocale n’est pas disponible dans ce navigateur. Utilisez le micro du clavier.');target.focus();return;}
  const r=new SR();r.lang='fr-FR';r.interimResults=true;
  const micBtn=$('#mic');micBtn.classList.add('listening');
  r.onend=()=>micBtn.classList.remove('listening');
  r.onresult=e=>{target.value=[...e.results].map(x=>x[0].transcript).join(' ');};
  r.onerror=()=>{micBtn.classList.remove('listening');alert('Dictée interrompue. Réessayez ou utilisez le micro du clavier.');};
  r.start();
}
function init(){
  $$('.tab').forEach(t=>t.onclick=()=>{$$('.tab').forEach(x=>x.classList.toggle('active',x===t));
    $$('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+t.dataset.tab));});
  $('#understand').onclick=()=>{const v=$('#dictation').value.trim();if(v)showProposals(classify(v));};
  $('#mic').onclick=()=>dictate($('#dictation'));
  $('#mic-postit').onclick=()=>dictate($('#postit-input'));
  $('#add-postit').onclick=()=>{const v=$('#postit-input').value.trim();if(v){addPostitsDirect(v);$('#postit-input').value='';}};
  $('#sound-btn').onclick=()=>{state.sound=!state.sound;save();render();if(state.sound)paperSound(true);};
  $('#new-list').onclick=()=>{state.lists.push({id:uid(),name:'Courses',items:[]});save();render();};
  $('#new-tree').onclick=()=>{const v=$('#tree-input').value.trim();if(v){state.trees.push({id:uid(),title:cap(clean(v)),mode:$('#tree-mode').value,branches:[],best:null});$('#tree-input').value='';save();render();}};
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
}
document.addEventListener('DOMContentLoaded',init);
}
