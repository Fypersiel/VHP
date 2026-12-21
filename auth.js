/* Comptes et historique — commun à toutes les pages.
   Expose window.VHP : ready (Promise), user, profile, saveResult(), signOut(), base. */
(function () {
  var me = document.currentScript;
  var base = me.src.replace(/auth\.js(\?.*)?$/, '');
  var LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var V = window.VHP = { base: base, user: null, profile: null, client: null };
  var DOMAIN = '@zone-vhp.be';
  V.MODULES = [
    { k: 'qcm-sa', n: 'QCM - Secouriste / Ambulancier' },
    { k: 'cadre-base', n: 'QCM - Cadre de Base Sapeur Pompier' },
    { k: 'algorithme', n: 'Algorithme de prise en charge de base' },
    { k: 'test-op', n: 'Test opérationnel cadre de base' }
  ];
  V.THEMES = ['Feu et équipement', 'Incendie', 'Règlement de manœuvre', 'Désincarcération',
    'Radio, auto-échelle, auto-pompe', 'Pollution et outils', 'Véhicules électriques et hybrides', 'Véhicules CNG et LNG']
    .map(function (n, i) { return { k: 'pompier:' + (i + 1), n: n }; });
  /* Thème pompier (1 à 8) d'après la référence de grille d'une question */
  V.themeOf = function (ref) {
    var r = String(ref || ''), m;
    if (/^(Questions exclusives|Manœuvres)/.test(r)) return 1;
    if (/^Incendie/.test(r)) return 2;
    if (/^Règlement/.test(r)) return 3;
    if (/^Désincar/.test(r)) return 4;
    if (/^(Radio|Auto pompe|Auto échelle)/.test(r)) return 5;
    if (/^Véhicule pollution/.test(r)) return 6;
    if ((m = r.match(/^Outils Q(\d+)/))) { var n = +m[1]; return n <= 8 ? 6 : n <= 15 ? 7 : 8; }
    return 1;
  };
  V.vis = {};
  V.staff = false;
  V.cvis = {}; V.cls = null;
  /* Visible pour moi : formateur = tout ; sinon pas masqué pour tout le monde, et ouvert dans ma classe si j'en ai une */
  V.visible = function (key) { return V.staff || (V.vis[key] !== false && (!V.cls || V.cvis[key] !== false)); };
  V.domain = DOMAIN;
  V.allowed = function (u) { return !!(u && u.email && u.email.toLowerCase().slice(-DOMAIN.length) === DOMAIN); };

  /* Pages de cours : masquées tant qu'on n'est pas connecté avec une adresse de la zone */
  var PROT = !!document.querySelector('meta[name="vhp-protected"]');
  if (PROT) {
    var ls = document.createElement('style');
    ls.textContent = 'html.vhp-lock body>*:not(.vhp-gate){display:none!important}' +
      '.vhp-gate{min-height:100vh;display:grid;place-items:center;padding:24px max(16px,env(safe-area-inset-left,0px));background:#f4f4f2;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2d2a}' +
      '.vhp-gate div{max-width:440px;background:#fff;border-top:6px solid #d5242e;border-radius:12px;padding:22px;display:grid;gap:12px;box-shadow:0 4px 14px rgba(0,0,0,.12)}' +
      '.vhp-gate h1{margin:0;font-size:24px;line-height:1.15}.vhp-gate p{margin:0;color:#62655f}' +
      '.vhp-gate a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 16px;border-radius:8px;font-weight:700;text-decoration:none}' +
      '.vhp-gate .go{background:#d5242e;color:#fff}.vhp-gate .back{color:#b81d26;border:1px solid #b81d26}';
    document.head.appendChild(ls);
    document.documentElement.classList.add('vhp-lock');
  }
  function gate(hidden) {
    if (document.querySelector('.vhp-gate')) return;
    var g = document.createElement('section'); g.className = 'vhp-gate';
    if (hidden) {
      g.innerHTML = '<div><h1>Pas encore en ligne</h1><p>Ton formateur n\u2019a pas encore ouvert ce module. Il apparaîtra dès qu\u2019il sera mis en ligne.</p><a class="go" href="' + base + '">Retour à l\u2019accueil</a></div>';
      document.body.appendChild(g); return;
    }
    var bad = V.user && !V.allowed(V.user);
    g.innerHTML = '<div><h1>Accès réservé à la Zone VHP</h1><p>' +
      (bad ? 'Tu es connecté avec une adresse qui n\u2019est pas une adresse de la zone. Connecte-toi avec ton adresse <b>@zone-vhp.be</b>.'
           : 'Les cours et examens sont réservés aux membres de la Zone de secours Vesdre-Hoëgne &amp; Plateau. Connecte-toi ou crée ton compte avec ton adresse <b>@zone-vhp.be</b>.') +
      '</p><a class="go" href="' + base + 'compte/?r=' + encodeURIComponent(location.pathname + location.search) + '">Se connecter</a>' + (location.href.split(/[?#]/)[0] === base || location.href.split(/[?#]/)[0] === base + 'index.html' ? '' : '<a class="back" href="' + base + '">Retour à l\u2019accueil</a>') + '</div>';
    document.body.appendChild(g);
  }

  function load(src) {
    return new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
    });
  }

  var css = 'header{position:relative}.acctbar{position:absolute;top:18px;right:max(16px,env(safe-area-inset-right,0px));z-index:3;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;max-width:calc(100% - 220px)}' +
    '.acct{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 14px;border-radius:8px;background:#fff;color:#2b2d2a;font:600 15px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;text-decoration:none;box-shadow:0 2px 6px rgba(0,0,0,.2)}' +
    '.acct:hover{background:#f7d627}.acct .dot{width:24px;height:24px;border-radius:50%;background:#d5242e;color:#fff;display:grid;place-items:center;font-size:12px;font-weight:700}' +
    '.acct-admin{background:#f7d627}.acct-admin:hover{background:#fff}' +
    '@media (max-width:1200px){.acctbar{top:14px}}' +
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
    var bar = h.querySelector('.acctbar');
    if (!bar) { bar = document.createElement('div'); bar.className = 'acctbar'; h.appendChild(bar); }
    var ad = bar.querySelector('.acct-admin');
    if (V.user && V.staff && !/\/admin\/?$/.test(location.pathname)) {
      if (!ad) { ad = document.createElement('a'); ad.className = 'acct acct-admin'; ad.textContent = 'Portail formateur'; bar.insertBefore(ad, bar.firstChild); }
      ad.href = base + 'admin/';
    } else if (ad) ad.remove();
    var a = bar.querySelector('.acct:not(.acct-admin)');
    if (!a) { a = document.createElement('a'); a.className = 'acct'; bar.appendChild(a); }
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


  /* Contenu des cours : chargé depuis la base, seulement pour un compte de la zone connecté */
  V.content = function (module) {
    var app = document.getElementById('app');
    if (app && !app.innerHTML.trim()) app.innerHTML = '<p style="padding:24px;color:#62655f">Chargement des questions…</p>';
    return V.gated.then(function (cl) {
      if (!cl || !V.allowed(V.user) || document.querySelector('.vhp-gate')) { if (app) app.innerHTML = ''; return null; }
      return cl.from('questions').select('id,kind,pos,data').eq('module', module).eq('hidden', false)
        .order('pos').range(0, 4999).then(function (r) {
          if (r.error) { if (app) app.innerHTML = '<p style="padding:24px">Impossible de charger les questions. Vérifie ta connexion puis recharge la page.</p>'; return null; }
          if (app) app.innerHTML = '';
          return r.data;
        });
    });
  };
  V.rows = function (rows, kind) { return (rows || []).filter(function (r) { return r.kind === kind; }).map(function (r) { return r.data; }); };

  V.ready = load(base + 'config.js').then(function () {
    var c = window.VHP_CONFIG || {};
    if (!c.url || !c.key) return null;
    return load(LIB).then(function () {
      V.client = window.supabase.createClient(c.url, c.key);
      return V.client.auth.getSession();
    }).then(function (r) {
      V.user = r && r.data && r.data.session ? r.data.session.user : null;
      if (!V.user) return null;
      return V.client.from('profiles').select('*').eq('id', V.user.id).single().then(function (p) {
        V.profile = p.data || null;
        V.staff = !!(V.profile && (V.profile.role === 'prof' || V.profile.role === 'superadmin'));
        /* Mot de passe provisoire donné par un formateur : il faut en choisir un nouveau */
        if (V.profile && V.profile.must_change_pw && !/\/compte\/?$/.test(location.pathname)) { location.replace(base + 'compte/?pw=1'); return new Promise(function () {}); }
        return Promise.all([
          V.client.from('visibility').select('key,visible'),
          V.staff ? null : V.client.from('class_members').select('class_id, classes(id,nom,archived)').eq('user_id', V.user.id)
        ]);
      }).then(function (rr) {
        (rr[0] && rr[0].data || []).forEach(function (x) { if (!/^pompier:/.test(x.key)) V.vis[x.key] = x.visible; });
        var act = (rr[1] && rr[1].data || []).map(function (m) { return m.classes; }).filter(function (c) { return c && !c.archived; })[0];
        V.cls = act ? { id: act.id, nom: act.nom } : null;
        return V.cls ? V.client.from('class_visibility').select('key,visible').eq('class_id', V.cls.id).then(function (r) {
          (r.data || []).forEach(function (x) { V.cvis[x.key] = x.visible; });
        }) : null;
      }).then(function () {
        /* Compteur de connexions : une visite au plus toutes les 30 minutes */
        var k = 'vhp_last_login_' + V.user.id, last = 0;
        try { last = +localStorage.getItem(k) || 0; } catch (e) {}
        if (Date.now() - last > 30 * 60000) {
          try { localStorage.setItem(k, String(Date.now())); } catch (e) {}
          V.client.from('logins').insert({}).then(function () {});
        }
      });
    }).then(function () {
      V.client.auth.onAuthStateChange(function (ev, s) {
        V.user = s ? s.user : null; if (!V.user) V.profile = null; chip();
      });
      return V.client;
    });
  }).catch(function () { return null; });
  var gatedOk; V.gated = new Promise(function (r) { gatedOk = r; });
  V.ready.then(function (cl) {
    var modMeta = document.querySelector('meta[name="vhp-module"]'), modKey = modMeta && modMeta.content;
    if (PROT) {
      var ok = !cl || V.allowed(V.user), hidden = ok && cl && modKey && !V.visible(modKey);
      var run = function () {
        document.querySelectorAll('[data-mod]').forEach(function (el) { if (cl && !V.visible(el.getAttribute('data-mod'))) el.remove(); });
        if (ok && !hidden) document.documentElement.classList.remove('vhp-lock'); else gate(hidden);
        document.dispatchEvent(new CustomEvent('vhp:ready'));
        gatedOk(cl);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
    } else gatedOk(cl);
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
