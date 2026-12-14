/* ================= DONNÉES LOCALES & ÉTAT INITIAL ================= */
const STORAGE_KEY = 'voxplan_state_v1';

const defaultState = {
  postits: [
    { id: 1, cat: 'Maison :', text: 'Ramasser courrier', x: 32, y: 34, color: '#fef08a', rot: -2 },
    { id: 2, cat: 'Bureau :', text: 'Relire le dossier projet', x: 255, y: 42, color: '#fbcfe8', rot: 1.5 },
    { id: 3, cat: 'Idée :', text: 'Tester nouvelle interface rapide', x: 145, y: 215, color: '#bbf7d0', rot: -1 },
    { id: 4, cat: 'Rappel :', text: 'Appeler docteur', x: 375, y: 195, color: '#bae6fd', rot: 2 }
  ],
  agenda: [
    { id: 101, hour: '14:00', title: 'Récupérer mamie', color: 'blue', alert: false },
    { id: 102, hour: '17:00', title: 'Sortie / Précommande console', color: 'orange', alert: true }
  ],
  checklist: [
    { id: 201, text: 'Passer à la boîte aux lettres', done: false },
    { id: 202, text: 'Acheter chocolat Lindt', done: false }
  ],
  tree: [
    { id: 301, step: '1er Plan :', title: 'Lancer le projet', done: true },
    { id: 302, step: '2e Plan :', title: 'Matériel & Outils', done: false },
    { id: 303, step: '3e Plan :', title: 'Finalisation & Test', done: false },
    { id: 304, step: 'Finalité :', title: 'Lancement officiel', done: false }
  ],
  inbox: [
    { id: 401, text: 'Idée cadeau anniversaire un tel' },
    { id: 402, text: 'Message important à envoyer ce soir' },
    { id: 403, text: 'Prendre rdv docteur fin janvier' }
  ],
  parsedDraft: []
};

let state = loadState();

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? { ...defaultState, ...JSON.parse(saved) } : structuredClone(defaultState);
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateBadges();
}

function updateBadges() {
  const badge = document.getElementById('inboxBadge');
  if (badge) badge.textContent = `${state.inbox.length} à classer`;
}

/* ================= NAVIGATION ENTRE LES VUES ================= */
function switchView(viewName) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.top-nav button').forEach(b => b.classList.remove('active'));
  const navBtn = document.getElementById(`nav-${viewName}`);
  if (navBtn) navBtn.classList.add('active');

  if (viewName === 'postits') renderPostits();
  if (viewName === 'agenda') renderAgenda();
  if (viewName === 'lists') renderChecklist();
  if (viewName === 'tree') renderTree();
  if (viewName === 'inbox') renderInbox();
  if (viewName === 'memo' && state.parsedDraft.length === 0) reparseFromTextarea();
}

/* ================= SON DE PAPIER & BIP ALERTE (WEB AUDIO SANS FICHIER) ================= */
function playPaperSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch {}
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {}
}

/* ================= DÉCOUPAGE PAR RÈGLES (SANS IA) ================= */
function parseSentenceRules(rawText) {
  const parts = rawText
    .split(/\b(?:puis|ensuite|et surtout|et)\b|,/i)
    .map(s => s.trim())
    .filter(Boolean);

  return parts.map((chunk, idx) => {
    const hourMatch = chunk.match(/\b(\d{1,2})\s*[hH:]\s*(\d{0,2})\b/);
    let hour = null;
    if (hourMatch) {
      const hh = hourMatch[1].padStart(2, '0');
      const mm = (hourMatch[2] || '00').padStart(2, '0');
      hour = `${hh}:${mm}`;
    }
    const isUrgent = /précommande|urgent|important|ne pas oublier|alerte/i.test(chunk);
    return {
      id: Date.now() + idx,
      text: chunk.charAt(0).toUpperCase() + chunk.slice(1),
      hour,
      isUrgent,
      selected: true
    };
  });
}

function processSpeechText() {
  const input = document.getElementById('quickInput');
  const val = input.value.trim();
  if (!val) {
    switchView('memo');
    return;
  }
  document.getElementById('transcriptArea').value = val;
  state.parsedDraft = parseSentenceRules(val);
  renderParsedItems();
  switchView('memo');
  input.value = '';
}

function reparseFromTextarea() {
  const val = document.getElementById('transcriptArea').value.trim();
  state.parsedDraft = parseSentenceRules(val);
  renderParsedItems();
}

function renderParsedItems() {
  const container = document.getElementById('parsedItemsContainer');
  container.innerHTML = '';
  state.parsedDraft.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'parsed-item';

    const left = document.createElement('div');
    left.className = 'parsed-item-left';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = item.selected;
    cb.onchange = () => { state.parsedDraft[index].selected = cb.checked; };

    const label = document.createElement('span');
    label.textContent = item.text;

    left.appendChild(cb);
    left.appendChild(label);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.gap = '6px';

    if (item.hour) {
      const t1 = document.createElement('span');
      t1.className = 'tag-pill tag-agenda';
      t1.textContent = `Agenda - ${item.hour}`;
      right.appendChild(t1);
    } else {
      const t2 = document.createElement('span');
      t2.className = 'tag-pill tag-today';
      t2.textContent = "Aujourd'hui";
      right.appendChild(t2);
    }

    if (item.isUrgent) {
      const t3 = document.createElement('span');
      t3.className = 'tag-pill tag-alert';
      t3.textContent = 'Alerte sonore';
      right.appendChild(t3);
    }

    row.appendChild(left);
    row.appendChild(right);
    container.appendChild(row);
  });
}

function validateParsedItems() {
  state.parsedDraft.filter(i => i.selected).forEach(item => {
    if (item.hour) {
      state.agenda.push({
        id: Date.now() + Math.random(),
        hour: item.hour,
        title: item.text,
        color: item.isUrgent ? 'orange' : 'blue',
        alert: item.isUrgent
      });
    } else {
      state.checklist.push({
        id: Date.now() + Math.random(),
        text: item.text,
        done: false
      });
    }
  });
  saveState();
  switchView('agenda');
}

function sendAllToInbox() {
  state.parsedDraft.filter(i => i.selected).forEach(item => {
    state.inbox.unshift({ id: Date.now() + Math.random(), text: item.text });
  });
  saveState();
  switchView('inbox');
}

/* ================= DICTÉE VOCALE NAVIGATEUR (WEB SPEECH API) ================= */
const micBtn = document.getElementById('mainMicBtn');
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = 'fr-FR';
  recognition.interimResults = false;

  micBtn.addEventListener('click', () => {
    micBtn.classList.add('recording');
    document.getElementById('waveLeft').classList.add('listening');
    document.getElementById('waveRight').classList.add('listening');
    document.getElementById('micStatusTitle').textContent = 'Écoute en cours...';
    recognition.start();
  });

  recognition.onresult = (event) => {
    const spoken = event.results[0][0].transcript;
    document.getElementById('quickInput').value = spoken;
    processSpeechText();
  };

  recognition.onend = () => {
    micBtn.classList.remove('recording');
    document.getElementById('waveLeft').classList.remove('listening');
    document.getElementById('waveRight').classList.remove('listening');
    document.getElementById('micStatusTitle').textContent = 'Parler maintenant';
  };
} else {
  micBtn.addEventListener('click', () => {
    document.getElementById('quickInput').focus();
  });
}

/* ================= POST-ITS SUR TABLEAU LIÈGE ================= */
let dragging = null;

function renderPostits() {
  const board = document.getElementById('corkBoard');
  board.querySelectorAll('.postit-note').forEach(n => n.remove());

  state.postits.forEach(note => {
    const el = document.createElement('div');
    el.className = 'postit-note';
    el.style.left = `${note.x}px`;
    el.style.top = `${note.y}px`;
    el.style.backgroundColor = note.color;
    el.style.transform = `rotate(${note.rot}deg)`;

    el.innerHTML = `
      <div>
        <span class="postit-cat">${note.cat || 'Mémo :'}</span>
        <span>${note.text}</span>
      </div>
      <div class="postit-footer">
        <button onclick="removePostit(${note.id})">✕</button>
      </div>
    `;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      playPaperSound();
      const bRect = board.getBoundingClientRect();
      const nRect = el.getBoundingClientRect();
      dragging = {
        note,
        el,
        offsetX: e.clientX - nRect.left,
        offsetY: e.clientY - nRect.top,
        bRect
      };
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragging || dragging.note.id !== note.id) return;
      const maxX = Math.max(0, dragging.bRect.width - el.offsetWidth);
      const maxY = Math.max(0, dragging.bRect.height - el.offsetHeight);
      note.x = Math.min(maxX, Math.max(0, Math.round(e.clientX - dragging.bRect.left - dragging.offsetX)));
      note.y = Math.min(maxY, Math.max(0, Math.round(e.clientY - dragging.bRect.top - dragging.offsetY)));
      el.style.left = `${note.x}px`;
      el.style.top = `${note.y}px`;
    });

    el.addEventListener('pointerup', () => {
      if (dragging && dragging.note.id === note.id) {
        dragging = null;
        saveState();
      }
    });

    board.appendChild(el);
  });
}

function addPostit() {
  const input = document.getElementById('newPostitText');
  const txt = input.value.trim();
  if (!txt) return;
  const palette = ['#fef08a', '#fbcfe8', '#bbf7d0', '#bae6fd'];
  state.postits.push({
    id: Date.now(),
    cat: 'Mémo :',
    text: txt,
    x: 40 + (state.postits.length * 35) % 300,
    y: 40 + (state.postits.length * 28) % 200,
    color: palette[state.postits.length % palette.length],
    rot: Number((Math.random() * 4 - 2).toFixed(1))
  });
  input.value = '';
  playPaperSound();
  saveState();
  renderPostits();
}

function removePostit(id) {
  state.postits = state.postits.filter(p => p.id !== id);
  saveState();
  renderPostits();
}

/* ================= AGENDA ================= */
function renderAgenda() {
  const container = document.getElementById('agendaContainer');
  container.innerHTML = '';
  const sorted = [...state.agenda].sort((a, b) => a.hour.localeCompare(b.hour));
  sorted.forEach(ev => {
    const slot = document.createElement('div');
    slot.className = 'agenda-slot';
    slot.innerHTML = `
      <div class="agenda-hour">${ev.hour}</div>
      <div class="agenda-event ${ev.color === 'orange' ? 'event-orange' : 'event-blue'}">
        <span>${ev.hour} : ${ev.title}</span>
        ${ev.alert ? '<span class="bip-tag" onclick="playBeep()">🔔 BIP Alerte</span>' : ''}
      </div>
    `;
    container.appendChild(slot);
  });
}

/* ================= LISTES & COURSES ================= */
function renderChecklist() {
  const container = document.getElementById('checklistContainer');
  container.innerHTML = '';
  state.checklist.forEach(item => {
    const row = document.createElement('div');
    row.className = `check-row ${item.done ? 'checked' : ''}`;
    row.innerHTML = `
      <label style="display:flex; align-items:center; gap:10px; cursor:pointer;">
        <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleCheck(${item.id})" />
        <span>${item.text}</span>
      </label>
      <button class="btn-secondary" style="padding:4px 8px; font-size:11px;" onclick="deleteCheck(${item.id})">✕</button>
    `;
    container.appendChild(row);
  });
}

function addCheckItem() {
  const input = document.getElementById('newCheckInput');
  if (!input.value.trim()) return;
  state.checklist.push({ id: Date.now(), text: input.value.trim(), done: false });
  input.value = '';
  saveState();
  renderChecklist();
}

function toggleCheck(id) {
  const found = state.checklist.find(i => i.id === id);
  if (found) found.done = !found.done;
  saveState();
  renderChecklist();
}

function deleteCheck(id) {
  state.checklist = state.checklist.filter(i => i.id !== id);
  saveState();
  renderChecklist();
}

/* ================= ARBRE D'IDÉES & PLANS ================= */
function renderTree() {
  const container = document.getElementById('treeContainer');
  container.innerHTML = '';
  state.tree.forEach((node, idx) => {
    const col = document.createElement('div');
    col.className = 'tree-col';
    col.innerHTML = `
      <div class="tree-node ${node.done ? 'done' : ''}" onclick="toggleTreeNode(${node.id})">
        <small>${node.step}</small>
        <strong>${node.done ? '✓ ' : ''}${node.title}</strong>
      </div>
    `;
    container.appendChild(col);
    if (idx < state.tree.length - 1) {
      const arrow = document.createElement('div');
      arrow.className = 'tree-arrow';
      arrow.textContent = '→';
      container.appendChild(arrow);
    }
  });
}

function toggleTreeNode(id) {
  const node = state.tree.find(n => n.id === id);
  if (node) node.done = !node.done;
  saveState();
  renderTree();
}

/* ================= BOÎTE À TRIER ================= */
function renderInbox() {
  const container = document.getElementById('inboxContainer');
  container.innerHTML = '';
  state.inbox.forEach(item => {
    const card = document.createElement('div');
    card.className = 'inbox-card';
    card.innerHTML = `
      <div class="inbox-card-title">☐ ${item.text}</div>
      <div class="inbox-actions">
        <button class="chip-btn chip-postit" onclick="moveInbox(${item.id}, 'postit')">📝 Vers Post-it</button>
        <button class="chip-btn chip-agenda" onclick="moveInbox(${item.id}, 'agenda')">📅 Vers Agenda</button>
        <button class="chip-btn chip-list" onclick="moveInbox(${item.id}, 'list')">☑️ Vers Liste</button>
        <button class="chip-btn chip-tree" onclick="moveInbox(${item.id}, 'tree')">🌿 Vers Arbre</button>
      </div>
    `;
    container.appendChild(card);
  });
}

function moveInbox(id, dest) {
  const item = state.inbox.find(i => i.id === id);
  if (!item) return;
  state.inbox = state.inbox.filter(i => i.id !== id);

  if (dest === 'postit') {
    state.postits.push({ id: Date.now(), cat: 'Mémo :', text: item.text, x: 60, y: 60, color: '#fef08a', rot: -1 });
  } else if (dest === 'agenda') {
    state.agenda.push({ id: Date.now(), hour: '18:00', title: item.text, color: 'blue', alert: false });
  } else if (dest === 'list') {
    state.checklist.push({ id: Date.now(), text: item.text, done: false });
  } else if (dest === 'tree') {
    state.tree.push({ id: Date.now(), step: `${state.tree.length + 1}e Plan :`, title: item.text, done: false });
  }
  saveState();
  renderInbox();
}

updateBadges();
