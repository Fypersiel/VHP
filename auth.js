/* Comptes et historique — commun à toutes les pages.
   Expose window.VHP : ready (Promise), user, profile, saveResult(), signOut(), base. */
(function () {
  var me = document.currentScript;
  var base = me.src.replace(/auth\.js(\?.*)?$/, '');
  var LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var V = window.VHP = { base: base, user: null, profile: null, client: null };

  function load(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
    });
  }

  var css = 'header{position:relative}.acct{position:absolute;top:18px;right:max(16px,env(safe-area-inset-right,0px));z-index:3;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 14px;border-radius:8px;background:#fff;color:#2b2d2a;font:600 15px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;text-decoration:none;box-shadow:0 2px 6px rgba(0,0,0,.2)}' +
    '.acct:hover{background:#f7d627}.acct .dot{width:24px;height:24px;border-radius:50%;background:#d5242e;color:#fff;display:grid;place-items:center;font-size:12px;font-weight:700}' +
    '@media (max-width:1200px){.acct{top:14px}}' +
    '.vtoast{position:fixed;left:50%;transform:translateX(-50%);bottom:max(16px,env(safe-area-inset-bottom,0px));z-index:60;max-width:min(92vw,460px);background:#3f413e;color:#fff;padding:12px 16px;border-radius:10px;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.3)}' +
    '.vtoast a{color:#f7d627;font-weight:700}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function toast(html, ms) {
    var t = document.createElement('div'); t.className = 'vtoast'; t.setAttribute('role', 'status'); t.innerHTML = html;
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 5000);
  }
  V.toast = toast;

  function chip() {
    var h = document.querySelector('header'); if (!h) return;
    var a = h.querySelector('.acct');
    if (!a) { a = document.createElement('a'); a.className = 'acct'; h.appendChild(a); }
    a.href = base + 'compte/';
    if (V.user) {
      var p = V.profile || {}, n = (p.prenom || V.user.email || '?');
      a.innerHTML = '<span class="dot"></span><span></span>';
      a.querySelector('.dot').textContent = n.charAt(0).toUpperCase();
      a.querySelector('span:last-child').textContent = p.prenom ? p.prenom : 'Mon compte';
      a.setAttribute('aria-label', 'Mon compte et mes résultats');
    } else {
      a.textContent = 'Se connecter';
    }
  }

  V.ready = load(base + 'config.js').then(function () {
    var c = window.VHP_CONFIG || {};
    if (!c.url || !c.key) return null;
    return load(LIB).then(function () {
      V.client = window.supabase.createClient(c.url, c.key);
      return V.client.auth.getSession();
    }).then(function (r) {
      V.user = r && r.data && r.data.session ? r.data.session.user : null;
      if (!V.user) return null;
      return V.client.from('profiles').select('*').eq('id', V.user.id).single().then(function (p) { V.profile = p.data || null; });
    }).then(function () {
      V.client.auth.onAuthStateChange(function (ev, s) {
        V.user = s ? s.user : null; if (!V.user) V.profile = null; chip();
      });
      return V.client;
    });
  }).catch(function () { return null; }).then(function (cl) {
    if (cl) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', chip); else chip(); }
    return cl;
  });

  /* Enregistre un résultat. module : 'qcm-sa' | 'cadre-base' | 'test-op' | 'algorithme'. */
  V.saveResult = function (module, label, score, total, details) {
    return V.ready.then(function (cl) {
      if (!cl) return false;
      if (!V.user) {
        toast('Score non enregistré. <a href="' + base + 'compte/">Connecte-toi</a> pour garder ton historique.');
        return false;
      }
      return cl.from('results').insert({ module: module, label: label, score: score, total: total, details: details || null })
        .then(function (r) {
          if (r.error) { toast('Le score n\u2019a pas pu être enregistré. Réessaie plus tard.'); return false; }
          toast('Score enregistré dans ton historique.', 2500); return true;
        });
    });
  };

  V.signOut = function () { return V.client ? V.client.auth.signOut() : Promise.resolve(); };
})();
