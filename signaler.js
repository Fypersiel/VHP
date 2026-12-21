/* Bouton « Signaler une erreur » sur chaque question, envoyé à Netlify Forms (formulaire « signalement »). */
(function () {
  var css = '.q{position:relative}' +
    '.sig{position:absolute;top:8px;right:8px;border:0;background:none;color:#8a8d86;font:500 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;padding:6px 8px;border-radius:6px;cursor:pointer;min-height:28px}' +
    '.sig:hover,.sig:focus-visible{color:#b81d26;background:rgba(213,36,46,.08);outline:none}' +
    '#sigbox{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.45);display:grid;place-items:center;padding:16px}' +
    '#sigbox[hidden]{display:none}' +
    '#sigbox form{background:#fff;color:#2b2d2a;border-radius:12px;padding:18px;width:100%;max-width:440px;display:grid;gap:10px;font:16px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;border-top:6px solid #d5242e}' +
    '#sigbox h4{margin:0;font-size:18px}#sigbox .qq{margin:0;font-size:14px;color:#62655f;max-height:5.6em;overflow:auto}' +
    '#sigbox label{display:grid;gap:4px;font-size:14px;font-weight:600}' +
    '#sigbox input,#sigbox textarea{font:inherit;font-size:16px;padding:8px 10px;border:1px solid #cfcfca;border-radius:8px;width:100%}' +
    '#sigbox textarea{min-height:110px;resize:vertical}' +
    '#sigbox .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}' +
    '#sigbox button{font:600 15px system-ui,-apple-system,"Segoe UI",sans-serif;min-height:44px;padding:8px 14px;border-radius:8px;cursor:pointer}' +
    '#sigbox .ok{background:#d5242e;border:1px solid #d5242e;color:#fff}#sigbox .no{background:#fff;border:1px solid #b81d26;color:#b81d26}' +
    '#sigbox .msg{margin:0;font-size:14px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var exam = (document.querySelector('h1') || {}).textContent || document.title;
  var box = document.createElement('div');
  box.id = 'sigbox'; box.hidden = true;
  box.innerHTML = '<form><h4>Signaler une erreur</h4><p class="qq"></p>' +
    '<label for="sig-nom">Ton nom<input id="sig-nom" name="nom" required autocomplete="name"></label>' +
    '<label for="sig-cor">Correction proposée<textarea id="sig-cor" name="correction" required></textarea></label>' +
    '<p class="msg" role="status"></p>' +
    '<div class="row"><button type="button" class="no">Annuler</button><button type="submit" class="ok">Envoyer</button></div></form>';
  document.body.appendChild(box);
  var form = box.querySelector('form'), qq = box.querySelector('.qq'), msg = box.querySelector('.msg'), current = '';
  try { var n = localStorage.getItem('sig_nom'); if (n) form.nom.value = n; } catch (e) {}
  if (window.VHP && VHP.ready) VHP.ready.then(function () { var p = VHP.profile; if (p && !form.nom.value) form.nom.value = ((p.prenom || '') + ' ' + (p.nom || '')).trim(); });

  function close() { box.hidden = true; msg.textContent = ''; }
  box.querySelector('.no').addEventListener('click', close);
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) close(); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var send = form.querySelector('.ok'); send.disabled = true; msg.textContent = 'Envoi…';
    try { localStorage.setItem('sig_nom', form.nom.value); } catch (er) {}
    var body = new URLSearchParams({ 'form-name': 'signalement', examen: exam.trim(), question: current, nom: form.nom.value, correction: form.correction.value, page: location.pathname });
    var V = window.VHP, mm = document.querySelector('meta[name="vhp-module"]');
    /* 1. dans l'éditeur du portail formateur ; 2. e-mail via Netlify (si le site est sur Netlify) */
    var toBase = V && V.client && V.user ? V.client.from('reports').insert({ module: mm ? mm.content : null, page: location.pathname, question: current, correction: form.correction.value, nom: form.nom.value })
      .then(function (r) { return !r.error; }, function () { return false; }) : Promise.resolve(false);
    var toMail = fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function (r) { return r.ok; }, function () { return false; });
    Promise.all([toBase, toMail])
      .then(function (ok) { if (!ok[0] && !ok[1]) throw 0; msg.textContent = 'Merci, c’est envoyé.'; form.correction.value = ''; setTimeout(close, 1400); })
      .catch(function () { msg.textContent = 'L’envoi n’a pas marché. Vérifie ta connexion et réessaie.'; })
      .then(function () { send.disabled = false; });
  });

  function open(card) {
    var top = card.querySelector('.num,.top');
    var h = card.querySelector('h3');
    current = ((top ? top.textContent.trim() + ' — ' : '') + (h ? h.textContent.trim() : '')).replace(/\s+/g, ' ');
    qq.textContent = current;
    box.hidden = false; msg.textContent = '';
    (form.nom.value ? form.correction : form.nom).focus();
  }
  function add() {
    document.querySelectorAll('.q').forEach(function (c) {
      if (c.querySelector(':scope > .sig')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sig'; b.textContent = '⚑ Signaler';
      b.setAttribute('aria-label', 'Signaler une erreur sur cette question');
      b.addEventListener('click', function (e) { e.stopPropagation(); open(c); });
      c.appendChild(b);
    });
  }
  add();
  new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
})();
