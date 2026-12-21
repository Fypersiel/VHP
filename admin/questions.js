/* Éditeur de questions du portail formateur : modifier, ajouter, masquer, historique, signalements. */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const dt = d => new Date(d).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' });
  const clone = o => JSON.parse(JSON.stringify(o));
  const LET = 'abcdefghijklmnopqrstuvwxyz';
  const MODS = [['cadre-base', 'QCM Cadre de base'], ['test-op', 'Test opérationnel'], ['qcm-sa', 'QCM Secouriste / Ambulancier'], ['algorithme', 'Algorithme']];
  const MODN = Object.fromEntries(MODS);
  const PAGE_MOD = { 'qcm-secouriste': 'qcm-sa', entrainement: 'cadre-base', 'test-operationnel': 'test-op', algorithme: 'algorithme' };
  const KL = { item: 'QCM', match: 'Schéma', qcm: 'QCM', vf: 'Vrai ou faux', num: 'Chiffre clé', ord: 'Remise en ordre', q: 'Question', theme: 'Thème', fiche: 'Fiche', keys: 'Mots-clés', order: 'Remise en ordre', quiz: 'Quiz' };
  const ADD = { 'qcm-sa': ['item'], 'cadre-base': ['qcm', 'vf', 'num', 'ord'], 'test-op': ['q'], algorithme: ['quiz', 'order'] };
  const ACT = { ajout: 'Ajout', modification: 'Modification', masquage: 'Masquée', 'réaffichage': 'Réaffichée' };

  const S = { mod: 'cadre-base', rows: [], search: '', kind: '', hidden: false, rep: [], recent: [], loaded: '' };
  let root = null, E = null;
  const cl = () => VHP.client;

  const css = `#qed{display:grid;gap:16px}
#qed .qt td{vertical-align:top}#qed .qt .tx{max-width:520px}#qed tr.off td{opacity:.55}
#qed .acts{display:flex;gap:6px;flex-wrap:wrap}#qed .acts .btn{min-height:36px;padding:4px 10px;font-size:14px}
#qe-box{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.5);display:grid;place-items:start center;overflow:auto;padding:max(16px,env(safe-area-inset-top,0px)) 12px 40px}
#qe-box>form,#qe-box>div{background:var(--card);color:var(--ink);border-top:6px solid var(--red);border-radius:12px;padding:18px;width:100%;max-width:760px;display:grid;gap:14px;margin-top:2vh}
#qe-box h2{margin:0;font:700 28px "Barlow Condensed",sans-serif}
#qe-box label.f{display:grid;gap:4px;font-weight:600;font-size:15px}
#qe-box textarea,#qe-box input:not([type=radio]):not([type=checkbox]),#qe-box select{width:100%;font:inherit;font-size:16px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--soft);color:var(--ink)}
#qe-box textarea{min-height:80px;resize:vertical}
#qe-box fieldset{border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:grid;gap:6px;margin:0}#qe-box legend{font-weight:600;padding:0 6px}
.qe-li{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center}.qe-li .b{display:flex;gap:4px}
.qe-li .b button{min-width:36px;min-height:36px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font-size:15px}
.qe-li input[type=radio]{width:22px;height:22px;accent-color:var(--red)}.qe-li .lt{font-weight:700;min-width:22px;text-align:center}
#qe-box .hint{font-size:13px;color:var(--mute);font-weight:400;margin:0}
#qe-box .err{color:var(--redink);font-weight:600;margin:0}
#qe-box .foot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;position:sticky;bottom:-18px;background:var(--card);padding:10px 0}
#qe-box .chk{display:flex;gap:8px;align-items:center;font-size:15px}#qe-box .chk input{width:20px;height:20px;accent-color:var(--red)}
#qe-box .img{max-width:100%;max-height:260px;border-radius:8px;border:1px solid var(--line);justify-self:start}
.qe-h{border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:grid;gap:6px}.qe-h pre{margin:0;white-space:pre-wrap;font:14px/1.45 Barlow,sans-serif;background:var(--soft);padding:8px 10px;border-radius:8px}
.qe-h .cols{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media(max-width:640px){.qe-h .cols{grid-template-columns:1fr}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- lecture ---------- */
  const kindOf = r => r.kind === 'item' && r.data.type === 'match' ? 'match' : r.kind;
  const textOf = d => d.q || d.name || d.t || '';
  const themes = () => S.mod === 'test-op' ? S.rows.filter(r => r.kind === 'theme').map(r => ({ th: r.data.th, n: r.data.name })) : VHP.THEMES.map((t, i) => ({ th: i + 1, n: t.n }));
  const themeOf = d => d.th || (d.r ? VHP.themeOf(d.r) : 0);
  function group(r, serie) {
    if (S.mod === 'qcm-sa') return serie[r.id] ? 'Série ' + serie[r.id] : '';
    if (S.mod === 'cadre-base' || (S.mod === 'test-op' && r.kind === 'q')) { const t = themes().find(x => x.th === themeOf(r.data)); return t ? t.n : ''; }
    return '';
  }
  function pretty(kind, d) {
    if (!d) return '';
    const L = [];
    if (d.name) L.push('Thème : ' + d.name);
    if (d.sec) L.push('Section : ' + d.sec + (d.num ? ' · n° ' + d.num : ''));
    if (d.q) L.push(kind === 'num' ? d.q.replace('{}', '___') : d.q);
    if (kind === 'item' && Array.isArray(d.o)) d.o.forEach(([l, t]) => L.push((l === d.ans ? '✓ ' : '   ') + l + ') ' + t));
    else if (kind === 'match' && d.pairs) d.pairs.forEach(([l, t]) => L.push(l + ' : ' + t));
    else if (Array.isArray(d.o)) d.o.forEach((t, i) => L.push((i === d.a ? '✓ ' : '   ') + t));
    if (kind === 'vf') L.push('Réponse : ' + (d.a ? 'Vrai' : 'Faux'));
    if (kind === 'num') L.push('Réponses acceptées : ' + (d.a || []).join(' ; '));
    if (Array.isArray(d.s)) d.s.forEach((t, i) => L.push((i + 1) + '. ' + t));
    if (Array.isArray(d.items)) d.items.forEach(([h, t]) => L.push(h ? '# ' + t : '• ' + t));
    if (d.rows) d.rows.forEach(([a, b]) => L.push('• ' + a + (b ? ' : ' + b : '')));
    if (kind === 'keys') Object.keys(d).forEach(k => L.push(k + ' : ' + d[k].join(', ')));
    if (d.ex || d.e) L.push('Explication : ' + (d.ex || d.e));
    if (d.p) L.push('[Manœuvre]'); if (d.loc) L.push('[Propre au poste]');
    return L.join('\n');
  }

  async function loadRows() {
    const { data, error } = await cl().from('questions').select('id,kind,pos,data,hidden,updated_at').eq('module', S.mod).order('pos').range(0, 4999);
    if (error) { VHP.toast('Chargement impossible : ' + esc(error.message)); return; }
    S.rows = data || []; S.loaded = S.mod;
  }
  async function loadSide() {
    const [r, h] = await Promise.all([
      cl().from('reports').select('*').eq('traite', false).order('created_at', { ascending: false }).limit(200),
      cl().from('question_history').select('*').order('at', { ascending: false }).limit(30)
    ]);
    S.rep = r.data || []; S.recent = h.data || [];
  }
  async function refresh() { await Promise.all([loadRows(), loadSide()]); render(); }

  /* ---------- liste ---------- */
  function render() {
    if (!root || !document.body.contains(root)) return;
    const serie = {}; S.rows.filter(r => !r.hidden).forEach((r, i) => serie[r.id] = Math.floor(i / 19) + 1);
    const q = norm(S.search);
    const list = S.rows.filter(r => (S.hidden || !r.hidden) && (!S.kind || kindOf(r) === S.kind) &&
      (!q || norm(JSON.stringify(r.data, (k, v) => k === 'img' ? undefined : v)).includes(q)));
    const kinds = [...new Set(S.rows.map(kindOf))];
    const nHidden = S.rows.filter(r => r.hidden).length;
    let h = `<section class="card"><h2>Signalements${S.rep.length ? ` <span class="pill">${S.rep.length}</span>` : ''}</h2>` +
      (S.rep.length ? `<div class="scroll"><table class="qt"><thead><tr><th>Date</th><th>Par</th><th>Question signalée</th><th>Correction proposée</th><th></th></tr></thead><tbody>${S.rep.map(r => `<tr>
        <td class="n">${dt(r.created_at)}</td><td>${esc(r.nom || '—')}<br><span class="muted">${esc(MODN[r.module] || r.page || '')}</span></td>
        <td class="tx">${esc(r.question)}</td><td class="tx">${esc(r.correction)}</td>
        <td><div class="acts"><button class="btn" data-find="${r.id}">Trouver la question</button><button class="btn" data-done="${r.id}">Traité</button></div></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">Aucun signalement en attente. Les élèves signalent une erreur avec le bouton « ⚑ Signaler » sous chaque question.</p>') + '</section>';
    h += `<section class="card" id="qe-list"><h2>Questions</h2>
      <p class="muted">Tes modifications sont en ligne tout de suite pour les élèves. Chaque modification est gardée dans l'historique et peut être annulée.</p>
      <div class="bar"><select id="qe-mod" aria-label="Module">${MODS.map(([k, n]) => `<option value="${k}" ${S.mod === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <select id="qe-kind" aria-label="Type"><option value="">Tous les types</option>${kinds.map(k => `<option value="${k}" ${S.kind === k ? 'selected' : ''}>${KL[k] || k}</option>`).join('')}</select>
      <input id="qe-s" type="search" placeholder="Rechercher un mot dans les questions" aria-label="Rechercher dans les questions" value="${esc(S.search)}" style="flex:1 1 240px">
      <label><input type="checkbox" id="qe-h" ${S.hidden ? 'checked' : ''}> Afficher les masquées (${nHidden})</label></div>
      <div class="bar">${ADD[S.mod].map(k => `<button class="btn pri" data-add="${k}">+ Ajouter : ${KL[k]}</button>`).join('')}</div>
      <p class="muted">${S.loaded === S.mod ? list.length + ' élément(s)' : 'Chargement…'}</p>
      ${list.length ? `<div class="scroll"><table class="qt"><thead><tr><th>N°</th><th>Type</th><th>Question</th><th>${S.mod === 'qcm-sa' ? 'Série' : S.mod === 'algorithme' ? '' : 'Thème'}</th><th></th></tr></thead><tbody>${list.map((r, i) => {
        const d = r.data, num = S.mod === 'qcm-sa' ? d.n : S.mod === 'test-op' ? (d.num || '') : '';
        return `<tr class="${r.hidden ? 'off' : ''}"><td class="n">${esc(num)}</td><td>${KL[kindOf(r)] || r.kind}${r.hidden ? '<br><span class="pill">Masquée</span>' : ''}</td>
        <td class="tx">${esc(textOf(d).replace('{}', '___').slice(0, 220)) || '<span class="muted">' + esc(KL[r.kind]) + '</span>'}</td><td>${esc(group(r, serie))}</td>
        <td><div class="acts"><button class="btn" data-ed="${r.id}">Modifier</button><button class="btn" data-hide="${r.id}">${r.hidden ? 'Réafficher' : 'Masquer'}</button><button class="btn" data-hist="${r.id}">Historique</button></div></td></tr>`;
      }).join('')}</tbody></table></div>` : ''}</section>`;
    h += `<section class="card"><h2>Dernières modifications</h2>${S.recent.length ? `<div class="scroll"><table class="qt"><thead><tr><th>Date</th><th>Par</th><th>Module</th><th>Action</th><th>Question</th><th></th></tr></thead><tbody>${S.recent.map(x => `<tr>
      <td class="n">${dt(x.at)}</td><td>${esc(x.by_name || '—')}</td><td>${esc(MODN[x.module] || x.module)}</td><td>${esc(ACT[x.action] || x.action)}</td>
      <td class="tx">${esc(textOf((x.after || {}).data || {}).replace('{}', '___').slice(0, 160))}</td>
      <td><button class="btn" data-undo="${x.id}">Annuler</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune modification pour l\u2019instant.</p>'}</section>`;
    root.innerHTML = h;
    bind();
  }
  function bind() {
    const g = id => document.getElementById(id);
    g('qe-mod').onchange = async e => { S.mod = e.target.value; S.kind = ''; S.loaded = ''; render(); await loadRows(); render(); };
    g('qe-kind').onchange = e => { S.kind = e.target.value; render(); };
    g('qe-h').onchange = e => { S.hidden = e.target.checked; render(); };
    const s = g('qe-s'); s.oninput = () => { S.search = s.value; clearTimeout(s.t); s.t = setTimeout(() => { render(); const n = g('qe-s'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    root.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => openEdit(S.rows.find(r => r.id === +b.dataset.ed)));
    root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => openEdit(null, b.dataset.add));
    root.querySelectorAll('[data-hide]').forEach(b => b.onclick = () => toggleHide(S.rows.find(r => r.id === +b.dataset.hide)));
    root.querySelectorAll('[data-hist]').forEach(b => b.onclick = () => openHist(S.rows.find(r => r.id === +b.dataset.hist)));
    root.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => undo(S.recent.find(x => x.id === +b.dataset.undo)));
    root.querySelectorAll('[data-done]').forEach(b => b.onclick = () => doneReport(+b.dataset.done));
    root.querySelectorAll('[data-find]').forEach(b => b.onclick = () => findReport(S.rep.find(r => r.id === +b.dataset.find)));
  }

  /* ---------- actions ---------- */
  async function update(id, patch, okMsg) {
    const { error } = await cl().from('questions').update(patch).eq('id', id);
    if (error) { VHP.toast('Modification impossible : ' + esc(error.message)); return false; }
    VHP.toast(okMsg || 'Enregistré.', 2200); await refresh(); return true;
  }
  const toggleHide = r => r && update(r.id, { hidden: !r.hidden }, r.hidden ? 'Question réaffichée.' : 'Question masquée pour les élèves.');
  function undo(x) {
    if (!x) return;
    if (!x.before) return update(x.question_id, { hidden: true }, 'Ajout annulé : la question est masquée.');
    return update(x.question_id, { data: x.before.data, hidden: x.before.hidden }, 'Modification annulée.');
  }
  async function doneReport(id) {
    const { error } = await cl().from('reports').update({ traite: true, traite_par: VHP.user.id, traite_le: new Date().toISOString() }).eq('id', id);
    if (error) { VHP.toast('Impossible : ' + esc(error.message)); return; }
    S.rep = S.rep.filter(r => r.id !== id); render();
  }
  async function findReport(r) {
    if (!r) return;
    const m = r.module || PAGE_MOD[(r.page || '').split('/').filter(Boolean).pop()];
    let t = String(r.question || ''); if (t.includes(' — ')) t = t.slice(t.indexOf(' — ') + 3);
    t = t.split(/_{2,}/)[0].trim().slice(0, 50);
    S.search = t; S.kind = ''; S.hidden = true;
    if (m && MODN[m] && m !== S.mod) { S.mod = m; await loadRows(); }
    render(); const el = document.getElementById('qe-list'); if (el) el.scrollIntoView({ block: 'start' });
  }

  /* ---------- formulaire ---------- */
  function blank(k) {
    const maxN = Math.max(0, ...S.rows.map(r => +r.data.n || 0)), maxId = Math.max(-1, ...S.rows.map(r => r.kind === 'q' ? +r.data.id : -1));
    return ({
      item: { n: maxN + 1, type: 'mcq', q: '', o: [['a', ''], ['b', ''], ['c', '']], ans: 'a', ex: '', note: '' },
      qcm: { t: 'qcm', q: '', o: ['', '', ''], a: 0, e: '', r: '', th: 1 }, vf: { t: 'vf', q: '', a: 1, e: '', r: '', th: 1 },
      num: { t: 'num', q: '', a: [''], e: '', r: '', th: 1 }, ord: { t: 'ord', q: '', s: ['', '', ''], e: '', r: '', th: 1 },
      q: { th: (themes()[0] || {}).th || 1, id: maxId + 1, sec: '', num: '', q: '', p: false, loc: false, items: [[0, '']] },
      quiz: { q: '', o: ['', '', '', ''], a: 0, e: '' }, order: { q: '', s: ['', '', ''], e: '' }
    })[k];
  }
  const ta = (n, l, v, hint, rows) => `<label class="f">${l}${hint ? `<span class="hint">${hint}</span>` : ''}<textarea name="${n}" rows="${rows || 3}">${esc(v)}</textarea></label>`;
  const inp = (n, l, v, hint, extra) => `<label class="f">${l}${hint ? `<span class="hint">${hint}</span>` : ''}<input name="${n}" value="${esc(v)}" ${extra || ''}></label>`;
  function lst(n, legend, arr, o) {
    o = o || {};
    return `<fieldset><legend>${legend}</legend>${o.hint ? `<p class="hint">${o.hint}</p>` : ''}${arr.map((t, i) => `<div class="qe-li">
      ${o.radio ? `<input type="radio" name="${n}-ok" value="${i}" ${o.ok === i ? 'checked' : ''} aria-label="Bonne réponse : proposition ${i + 1}">` : `<span class="lt">${o.labels ? o.labels[i] || '' : i + 1}</span>`}
      <input data-l="${n}" value="${esc(t)}" aria-label="${legend} ${i + 1}">
      <span class="b"><button type="button" data-mv="${n}:${i}:-1" aria-label="Monter">↑</button><button type="button" data-mv="${n}:${i}:1" aria-label="Descendre">↓</button><button type="button" data-rm="${n}:${i}" aria-label="Retirer">✕</button></span></div>`).join('')}
      <button type="button" class="btn" data-addl="${n}" style="justify-self:start">+ Ajouter une ligne</button></fieldset>`;
  }
  const thSel = d => `<label class="f">Thème<span class="hint">Le thème décide quand la question apparaît pour les élèves (Modules en ligne).</span><select name="th">${themes().map(t => `<option value="${t.th}" ${themeOf(d) === t.th ? 'selected' : ''}>${t.th}. ${esc(t.n)}</option>`).join('')}</select></label>`;
  const ref = d => inp('r', 'Référence de la grille (facultatif)', d.r, 'Par exemple « Incendie Q12 ».');
  const ALPHA = i => LET[i].toUpperCase();

  function fields(k, d) {
    if (E.json) return ta('json', 'Contenu (mode avancé)', JSON.stringify(d, null, 2), 'Attention à garder un format valide.', 18);
    switch (k) {
      case 'item': return ta('q', 'Question', d.q) + lst('o', 'Propositions', d.o.map(x => x[1]), { radio: 1, ok: d.o.findIndex(x => x[0] === d.ans), hint: 'Coche la bonne réponse. Les lettres a, b, c… suivent l\u2019ordre des lignes.' }) + ta('ex', 'Explication (affichée après la réponse)', d.ex) + inp('note', 'Note (facultatif)', d.note);
      case 'match': return ta('q', 'Consigne', d.q) + (d.img ? `<img class="img" src="${d.img}" alt="Schéma actuel">` : '') +
        `<label class="f">Remplacer le schéma (facultatif)<span class="hint">Image JPG ou PNG, 1 Mo maximum.</span><input type="file" name="img" accept="image/*"></label>` +
        lst('pairs', 'Légendes, dans l\u2019ordre des lettres du schéma', d.pairs.map(x => x[1]), { labels: d.pairs.map((x, i) => ALPHA(i)) }) + ta('ex', 'Explication', d.ex);
      case 'qcm': return ta('q', 'Question', d.q) + lst('o', 'Propositions', d.o, { radio: 1, ok: d.a, hint: 'Coche la bonne réponse. L\u2019ordre est mélangé pour l\u2019élève.' }) + ta('e', 'Explication', d.e) + thSel(d) + ref(d);
      case 'vf': return ta('q', 'Affirmation', d.q) + `<label class="f">Réponse<select name="a"><option value="1" ${d.a ? 'selected' : ''}>Vrai</option><option value="0" ${d.a ? '' : 'selected'}>Faux</option></select></label>` + ta('e', 'Explication', d.e) + thSel(d) + ref(d);
      case 'num': return ta('q', 'Question', d.q.replace('{}', '___'), 'Écris ___ (trois tirets bas) à l\u2019endroit du chiffre à trouver.') + lst('a', 'Réponses acceptées', d.a, { hint: 'Une valeur par ligne, sans unité (ex. 36 et 36,0).' }) + ta('e', 'Explication', d.e) + thSel(d) + ref(d);
      case 'ord': return inp('q', 'Titre de la procédure', d.q) + lst('s', 'Étapes, dans le bon ordre', d.s) + ta('e', 'Explication', d.e) + thSel(d) + ref(d);
      case 'q': return `<label class="f">Thème<select name="th">${themes().map(t => `<option value="${t.th}" ${d.th === t.th ? 'selected' : ''}>${t.th}. ${esc(t.n)}</option>`).join('')}</select></label>` +
        inp('sec', 'Section', d.sec, '', 'list="qe-secs"') + `<datalist id="qe-secs">${[...new Set(S.rows.filter(r => r.kind === 'q').map(r => r.data.sec))].map(s => `<option value="${esc(s)}">`).join('')}</datalist>` +
        inp('num', 'Numéro', d.num) + ta('q', 'Question', d.q) +
        `<label class="chk"><input type="checkbox" name="p" ${d.p ? 'checked' : ''}> Manœuvre pratique</label><label class="chk"><input type="checkbox" name="loc" ${d.loc ? 'checked' : ''}> Propre au poste</label>` +
        ta('items', 'Points attendus', d.items.map(([h, t]) => (h ? '# ' : '') + t).join('\n'), 'Un point par ligne. Commence la ligne par # pour un sous-titre.', 8);
      case 'theme': return inp('name', 'Nom du thème', d.name);
      case 'quiz': return ta('q', 'Question', d.q) + lst('o', 'Propositions', d.o, { radio: 1, ok: d.a || 0, hint: 'Coche la bonne réponse. L\u2019ordre est mélangé pour l\u2019élève.' }) + ta('e', 'Explication', d.e);
      case 'order': return inp('q', 'Titre', d.q) + lst('s', 'Éléments, dans le bon ordre', d.s) + ta('e', 'Explication', d.e);
      default: E.json = true; return fields(k, d);
    }
  }
  /* relit le formulaire dans E.d */
  function sync() {
    const f = document.querySelector('#qe-box form'); if (!f) return;
    const v = n => f.elements[n] ? f.elements[n].value : undefined;
    const L = n => [...f.querySelectorAll(`[data-l="${n}"]`)].map(i => i.value);
    const ok = n => { const r = f.querySelector(`input[name="${n}-ok"]:checked`); return r ? +r.value : -1; };
    const d = E.d, k = E.kind;
    if (E.json) { try { E.d = JSON.parse(v('json')); E.jsonErr = ''; } catch (e) { E.jsonErr = 'Format invalide : ' + e.message; } return; }
    ['q', 'e', 'ex', 'note', 'r', 'sec', 'num', 'name'].forEach(n => { if (f.elements[n] && !(f.elements[n] instanceof RadioNodeList)) d[n] = v(n); });
    if (f.elements.th) d.th = +v('th');
    if (k === 'item') { const t = L('o'); d.o = t.map((x, i) => [LET[i], x]); d._ok = ok('o'); }
    if (k === 'match') d.pairs = L('pairs').map((x, i) => [ALPHA(i), x]);
    if (k === 'qcm' || k === 'quiz') { d.o = L('o'); d._ok = ok('o'); }
    if (k === 'vf') d.a = +v('a');
    if (k === 'num') { d.q = d.q.replace(/_{3,}/, '{}'); d.a = L('a'); }
    if (k === 'ord' || k === 'order') d.s = L('s');
    if (k === 'q') { d.p = f.elements.p.checked; d.loc = f.elements.loc.checked; d.items = v('items').split('\n').map(x => x.trim()).filter(Boolean).map(x => x.startsWith('#') ? [1, x.replace(/^#\s*/, '')] : [0, x]); }
  }
  /* nettoie et valide ; renvoie un message d'erreur ou '' */
  function finish() {
    if (E.json) return E.jsonErr || '';
    const d = E.d, k = E.kind, clean = a => a.map(x => String(x).trim());
    if ('q' in d && !String(d.q).trim() && k !== 'theme') return 'La question est vide.';
    if (k === 'item' || k === 'qcm' || k === 'quiz') {
      const texts = k === 'item' ? d.o.map(x => x[1]) : d.o, okI = d._ok;
      const keep = clean(texts).map((t, i) => [t, i === okI]).filter(x => x[0]);
      if (keep.length < 2) return 'Il faut au moins deux propositions.';
      if (!keep.some(x => x[1])) return 'Coche la bonne réponse.';
      if (k === 'item') { d.o = keep.map((x, i) => [LET[i], x[0]]); d.ans = LET[keep.findIndex(x => x[1])]; }
      else if (k === 'qcm') { d.o = keep.map(x => x[0]); d.a = keep.findIndex(x => x[1]); }
      else { d.o = [keep.find(x => x[1])[0], ...keep.filter(x => !x[1]).map(x => x[0])]; d.a = 0; }
      delete d._ok;
    }
    if (k === 'match') { d.pairs = d.pairs.filter(x => x[1].trim()).map((x, i) => [ALPHA(i), x[1].trim()]); if (d.pairs.length < 2) return 'Il faut au moins deux légendes.'; }
    if (k === 'num') { if (!d.q.includes('{}')) return 'Mets ___ (trois tirets bas) à l\u2019endroit du chiffre à trouver.'; d.a = clean(d.a).filter(Boolean); if (!d.a.length) return 'Donne au moins une réponse acceptée.'; }
    if (k === 'ord' || k === 'order') { d.s = clean(d.s).filter(Boolean); if (d.s.length < 2) return 'Il faut au moins deux étapes.'; }
    if (k === 'q' && !d.items.length) return 'Ajoute au moins un point attendu.';
    if (k === 'theme' && !String(d.name).trim()) return 'Le nom est vide.';
    if (d.r === '' && (k === 'qcm' || k === 'vf' || k === 'num' || k === 'ord')) d.r = (themes().find(t => t.th === d.th) || {}).n || '';
    return '';
  }

  function openEdit(row, newKind) {
    if (!row && !newKind) return;
    const k = row ? kindOf(row) : newKind;
    E = { row, kind: k, d: row ? clone(row.data) : blank(k), json: false, err: '' };
    drawEdit();
  }
  function drawEdit() {
    let o = document.getElementById('qe-box'); if (!o) { o = document.createElement('div'); o.id = 'qe-box'; document.body.appendChild(o); }
    const k = E.kind, mk = S.mod;
    o.innerHTML = `<form novalidate><h2>${E.row ? 'Modifier' : 'Ajouter'} : ${esc(KL[k] || k)}</h2><p class="muted">${esc(MODN[mk])}${E.row && E.row.updated_at ? ' · dernière modification le ' + dt(E.row.updated_at) : ''}</p>
      ${fields(k, E.d)}<p class="err" role="alert">${esc(E.err)}</p>
      <div class="foot">${k !== 'match' ? `<button type="button" class="btn" id="qe-json">${E.json ? 'Formulaire simple' : 'Mode avancé'}</button>` : ''}<button type="button" class="btn" id="qe-x">Annuler</button><button type="submit" class="btn pri">Enregistrer</button></div></form>`;
    const f = o.querySelector('form');
    o.onclick = e => { if (e.target === o) closeEdit(); };
    o.querySelector('#qe-x').onclick = closeEdit;
    const j = o.querySelector('#qe-json'); if (j) j.onclick = () => { sync(); if (E.json && E.jsonErr) { E.err = E.jsonErr; return drawEdit(); } E.json = !E.json; E.err = ''; drawEdit(); };
    f.querySelectorAll('[data-addl]').forEach(b => b.onclick = () => { sync(); listOf(b.dataset.addl).push(blankItem(b.dataset.addl)); drawEdit(); });
    f.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { sync(); const [n, i] = b.dataset.rm.split(':'); const a = listOf(n); a.splice(+i, 1); fixOk(n, +i, null); drawEdit(); });
    f.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { sync(); const [n, i, s] = b.dataset.mv.split(':'); const a = listOf(n), x = +i, y = x + +s; if (y < 0 || y >= a.length) return; [a[x], a[y]] = [a[y], a[x]]; fixOk(n, x, y); drawEdit(); });
    const fi = f.elements.img; if (fi && fi.type === 'file') fi.onchange = () => {
      const file = fi.files[0]; if (!file) return;
      if (file.size > 1048576) { E.err = 'Image trop lourde (1 Mo maximum).'; sync(); return drawEdit(); }
      const rd = new FileReader(); rd.onload = () => { sync(); E.d.img = rd.result; E.err = ''; drawEdit(); }; rd.readAsDataURL(file);
    };
    f.onsubmit = e => { e.preventDefault(); save(); };
    const first = f.querySelector('textarea,input:not([type=radio]):not([type=checkbox]):not([type=file])'); if (first && !E.focused) { first.focus(); E.focused = 1; }
  }
  /* la bonne réponse suit la ligne quand on déplace ou retire */
  function fixOk(n, i, j) {
    if (n !== 'o' || E.d._ok == null) return;
    if (j == null) { if (E.d._ok === i) E.d._ok = -1; else if (E.d._ok > i) E.d._ok--; }
    else if (E.d._ok === i) E.d._ok = j; else if (E.d._ok === j) E.d._ok = i;
  }
  function listOf(n) {
    const d = E.d;
    if (n === 'pairs' || (n === 'o' && E.kind === 'item')) return pairList(d[n]);
    return d[n];
  }
  /* listes de paires [lettre, texte] manipulées comme des listes de textes (les lettres sont refaites à l'enregistrement) */
  function pairList(a) { return new Proxy(a, { get(t, p) { if (p === 'push') return x => t.push(['', x]); return Reflect.get(t, p); } }); }
  function blankItem() { return ''; }
  function closeEdit() { const o = document.getElementById('qe-box'); if (o) o.remove(); E = null; }

  async function save() {
    sync(); const err = finish();
    if (err) { E.err = err; return drawEdit(); }
    delete E.d._ok;
    const btn = document.querySelector('#qe-box [type=submit]'); if (btn) btn.disabled = true;
    if (E.row && JSON.stringify(E.d) === JSON.stringify(E.row.data)) { closeEdit(); VHP.toast('Aucun changement.', 1800); return; }
    let error;
    if (E.row) ({ error } = await cl().from('questions').update({ data: E.d }).eq('id', E.row.id));
    else {
      const pos = Math.max(-1, ...S.rows.map(r => r.pos)) + 1;
      ({ error } = await cl().from('questions').insert({ module: S.mod, kind: E.kind === 'match' ? 'item' : E.kind, pos, data: E.d }));
    }
    if (error) { E.err = 'Enregistrement impossible : ' + error.message; return drawEdit(); }
    const added = !E.row; closeEdit(); VHP.toast(added ? 'Question ajoutée et en ligne.' : 'Modification enregistrée et en ligne.', 2500); await refresh();
  }

  /* ---------- historique d'une question ---------- */
  async function openHist(r) {
    if (!r) return;
    let o = document.getElementById('qe-box'); if (!o) { o = document.createElement('div'); o.id = 'qe-box'; document.body.appendChild(o); }
    o.innerHTML = '<div><h2>Historique</h2><p class="muted">Chargement…</p></div>';
    o.onclick = e => { if (e.target === o) closeEdit(); };
    const { data, error } = await cl().from('question_history').select('*').eq('question_id', r.id).order('at', { ascending: false }).limit(100);
    const H = data || [], k = kindOf(r);
    o.innerHTML = `<div><h2>Historique</h2><p class="muted">${esc(textOf(r.data).replace('{}', '___').slice(0, 160))}</p>
      ${error ? `<p class="err">${esc(error.message)}</p>` : H.length ? H.map(x => `<div class="qe-h"><div class="bar" style="justify-content:space-between"><span><b>${esc(ACT[x.action] || x.action)}</b> · ${dt(x.at)} · ${esc(x.by_name || '—')}</span>
        ${x.before ? `<button class="btn" data-back="${x.id}">Revenir à la version d\u2019avant</button>` : ''}</div>
        <div class="cols">${x.before ? `<div><span class="muted">Avant</span><pre>${esc(pretty(k, x.before.data))}${x.before.hidden ? '\n[masquée]' : ''}</pre></div>` : ''}<div><span class="muted">Après</span><pre>${esc(pretty(k, x.after.data))}${x.after.hidden ? '\n[masquée]' : ''}</pre></div></div></div>`).join('')
        : '<p class="muted">Aucune modification depuis l\u2019import des questions d\u2019origine.</p>'}
      <div class="foot"><button class="btn pri" id="qe-x">Fermer</button></div></div>`;
    o.querySelector('#qe-x').onclick = closeEdit;
    o.querySelectorAll('[data-back]').forEach(b => b.onclick = async () => { const x = H.find(y => y.id === +b.dataset.back); closeEdit(); await undo(x); });
  }

  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('qe-box')) closeEdit(); });

  window.QED = {
    async mount(el) { root = el; render(); await refresh(); }
  };
})();
