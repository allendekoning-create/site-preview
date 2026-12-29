/* ---------------------------------------------------------------
   MHP Centrum - consent and conversion tracking

   Nothing loads until the visitor agrees. That is not a nicety: in
   the Netherlands analytics and advertising cookies need consent
   before they are set, and the site's own privacyverklaring says so
   in artikel 8.

   Leave an ID empty and that tag is simply skipped, so this file is
   safe to ship before the accounts exist.
   --------------------------------------------------------------- */

(function () {
  'use strict';

  // -------------------------------------------------------------
  // 1. Fill these in. Empty = that platform is not loaded at all.
  // -------------------------------------------------------------
  var CONFIG = {
    ga4:       'G-KPJP0F1Z7B',   // Google Analytics 4
    adsId:     'AW-18490080782',   // Google Ads
    adsLabel:  'huAyCIqxx6IdEI784PBE',   // Ads conversielabel (Offerte aanvragen)
    metaPixel: '979053561309307',  // Meta pixel

    // Wat een aanvraag ongeveer waard is. Niet de behandelprijs, maar de
    // behandelprijs maal het deel van de aanvragen dat klant wordt. Smart
    // Bidding stuurt hierop; laat je dit op 1 staan, dan is een tyre-kicker
    // evenveel waard als een volledig traject.
    leadValue:    200,   // ingevuld formulier
    contactValue:  80,   // tik op WhatsApp of telefoon
    currency:     'EUR'
  };

  var STORE = 'mhp-consent';
  var VERSION = 1;          // bump to ask everyone again
  // Dezelfde keuze, ook als cookie op .mhpcentrum.nl, zodat het CRM op
  // crm.mhpcentrum.nl weet of het mag meten. localStorage is per origin
  // en is daar dus onzichtbaar. Het CRM LEEST deze cookie alleen; deze
  // module is de enige plek die hem zet. Bij VERSION 2 wordt de waarde
  // v2-yes, die het CRM als 'nee' leest tot het is bijgewerkt - expres.
  var COOKIE = 'mhp_consent';
  var COOKIE_DAYS = 180;
  var loaded = false;

  // -------------------------------------------------------------
  // 2. Consent Mode v2 - defaults must be set before any Google tag
  // -------------------------------------------------------------
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    functionality_storage: 'granted',
    security_storage: 'granted',
    wait_for_update: 500
  });

  // -------------------------------------------------------------
  // 3. Reading and writing the choice
  // -------------------------------------------------------------
  function readChoice() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return null;
      var v = JSON.parse(raw);
      return (v && v.version === VERSION) ? v : null;
    } catch (e) {
      return null;           // private window, blocked storage
    }
  }

  function writeChoice(accepted) {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        version: VERSION,
        accepted: !!accepted,
        at: new Date().toISOString()
      }));
    } catch (e) { /* nothing we can do, and nothing that matters */ }
    writeCookie(accepted);
  }

  // Alleen het echte domein krijgt de punt-notatie; op localhost zou die
  // cookie stil geweigerd worden en valt er niets te testen.
  function cookieDomain() {
    return /(^|\.)mhpcentrum\.nl$/.test(location.hostname)
      ? '; domain=.mhpcentrum.nl' : '';
  }

  function readCookie() {
    var m = document.cookie.match(/(?:^|;\s*)mhp_consent=([^;]*)/);
    return m ? m[1] : null;
  }

  function writeCookie(accepted) {
    try {
      var tot = new Date();
      tot.setTime(tot.getTime() + COOKIE_DAYS * 864e5);
      document.cookie = COOKIE + '=v' + VERSION + (accepted ? '-yes' : '-no')
        + '; expires=' + tot.toUTCString()
        + cookieDomain() + '; path=/; SameSite=Lax; Secure';
    } catch (e) { /* idem */ }
  }

  // -------------------------------------------------------------
  // 4. Loading the tags, once, after consent
  // -------------------------------------------------------------
  function script(src) {
    var s = document.createElement('script');
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
    return s;
  }

  function loadTags() {
    if (loaded) return;
    loaded = true;

    var googleId = CONFIG.ga4 || CONFIG.adsId;
    if (googleId) {
      script('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(googleId));
      gtag('js', new Date());
      if (CONFIG.ga4)   gtag('config', CONFIG.ga4);
      if (CONFIG.adsId) gtag('config', CONFIG.adsId);
    }

    if (CONFIG.metaPixel) {
      /* eslint-disable */
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
      n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
      (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      /* eslint-enable */
      window.fbq('init', CONFIG.metaPixel);
      window.fbq('track', 'PageView');
    }
  }

  function grant() {
    gtag('consent', 'update', {
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      analytics_storage: 'granted'
    });
    loadTags();
  }

  // -------------------------------------------------------------
  // 5. Conversions
  //
  // Call mhpTrack('lead', {soort: 'contactformulier'}) wherever an
  // enquiry actually succeeds. Queued if consent has not been given,
  // and simply dropped if it never is - which is the point.
  // -------------------------------------------------------------
  window.mhpTrack = function (name, params) {
    params = params || {};
    var choice = readChoice();
    if (!choice || !choice.accepted) return;

    if (CONFIG.ga4) {
      gtag('event', name, params);
    }
    // Zowel het formulier als een tik op WhatsApp of telefoon telt als
    // conversie, met een eigen waarde. Bij dit volume heeft Smart Bidding
    // anders te weinig signaal om iets van te leren.
    if (CONFIG.adsId && CONFIG.adsLabel && (name === 'lead' || name === 'contact')) {
      gtag('event', 'conversion', {
        send_to: CONFIG.adsId + '/' + CONFIG.adsLabel,
        value: (name === 'lead') ? CONFIG.leadValue : CONFIG.contactValue,
        currency: CONFIG.currency
      });
    }
    // Alleen lead en contact zijn conversies. Zonder deze controle werd
    // elke nieuwe gebeurtenisnaam bij Meta alsnog als Contact geteld.
    if (window.fbq && (name === 'lead' || name === 'contact')) {
      params.value = (name === 'lead') ? CONFIG.leadValue : CONFIG.contactValue;
      params.currency = CONFIG.currency;
      window.fbq('track', name === 'lead' ? 'Lead' : 'Contact', params);
    }
  };

  // -------------------------------------------------------------
  // 6. The banner
  // -------------------------------------------------------------
  function styles() {
    if (document.getElementById('mhp-consent-css')) return;
    var css = document.createElement('style');
    css.id = 'mhp-consent-css';
    css.textContent = [
      '.mhp-cc{position:fixed;left:0;right:0;bottom:0;z-index:9999;',
      'background:#f2f2ec;color:#1a1d18;border-top:1px solid rgba(26,29,24,.18);',
      'box-shadow:0 -6px 24px rgba(26,29,24,.12);',
      'font:14px/1.6 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;',
      'padding:18px max(16px,env(safe-area-inset-left)) calc(18px + env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-right));}',
      '.mhp-cc-in{max-width:1100px;margin:0 auto;display:flex;gap:20px;',
      'align-items:center;justify-content:space-between;flex-wrap:wrap;}',
      '.mhp-cc p{margin:0;max-width:62ch;}',
      '.mhp-cc a{color:#56400f;}',
      '.mhp-cc-btns{display:flex;gap:10px;flex-wrap:wrap;}',
      '.mhp-cc button{font:inherit;font-size:13px;padding:11px 20px;border-radius:2px;',
      'cursor:pointer;border:1px solid rgba(26,29,24,.28);background:transparent;color:#1a1d18;}',
      '.mhp-cc button.ok{background:#56400f;border-color:#56400f;color:#fff;}',
      '.mhp-cc button:hover{border-color:#56400f;}',
      '.mhp-cc button.ok:hover{background:#7a5c20;}',
      '@media(max-width:620px){.mhp-cc-in{gap:14px}.mhp-cc-btns{width:100%}',
      '.mhp-cc button{flex:1 1 auto}}'
    ].join('');
    document.head.appendChild(css);
  }

  // De balk staat onderaan vast en dekte daarmee de vaste CTA van een
  // pagina af - juist op de advertentiepagina, waar dat het eerste is wat
  // betaald verkeer zou moeten zien. In plaats van de banner te verplaatsen
  // of uit te stellen meldt hij nu zijn eigen hoogte in --mhp-cc-h. Een
  // pagina zet zijn sticky element daarboven. Zo blijft de keuze eerst
  // zonder dat het aanbod verdwijnt, en verandert er niets aan wat er wel
  // en niet geplaatst wordt.
  var hoogteMeter = null;

  function meldHoogte(el) {
    var h = el ? Math.ceil(el.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty('--mhp-cc-h', h + 'px');
  }

  function opHerschaling() {
    meldHoogte(document.querySelector('.mhp-cc'));
  }

  function volgHoogte(bar) {
    meldHoogte(bar);
    // De tekst breekt anders af bij een andere breedte, dus de hoogte
    // verandert mee bij draaien of bij een toetsenbord dat opkomt.
    if (window.ResizeObserver) {
      hoogteMeter = new ResizeObserver(function () { meldHoogte(bar); });
      hoogteMeter.observe(bar);
    } else {
      window.addEventListener('resize', opHerschaling);
    }
  }

  function hide() {
    var el = document.querySelector('.mhp-cc');
    if (el) el.remove();
    if (hoogteMeter) { hoogteMeter.disconnect(); hoogteMeter = null; }
    window.removeEventListener('resize', opHerschaling);
    meldHoogte(null);
  }

  function show() {
    if (document.querySelector('.mhp-cc')) return;
    styles();

    var bar = document.createElement('div');
    bar.className = 'mhp-cc';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Cookies');
    bar.innerHTML =
      '<div class="mhp-cc-in">' +
        '<p>Wij gebruiken cookies om te meten hoe de site gebruikt wordt en hoe bezoekers ons ' +
        'vinden. Dat doen we alleen met uw toestemming. Weigert u, dan plaatsen wij niets en ' +
        'werkt de site gewoon. Meer hierover in onze ' +
        '<a href="/privacyverklaring.html">privacyverklaring</a>.</p>' +
        '<div class="mhp-cc-btns">' +
          '<button type="button" data-mhp="no">Weigeren</button>' +
          '<button type="button" class="ok" data-mhp="yes">Accepteren</button>' +
        '</div>' +
      '</div>';

    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mhp]');
      if (!b) return;
      var yes = b.getAttribute('data-mhp') === 'yes';
      writeChoice(yes);
      hide();
      if (yes) grant();
    });

    document.body.appendChild(bar);
    volgHoogte(bar);
  }

  // Lets the footer offer "cookievoorkeur wijzigen".
  window.mhpConsentReopen = function () {
    try { localStorage.removeItem(STORE); } catch (e) {}
    writeCookie(false);   // het CRM stopt meteen, ook voor er opnieuw gekozen is
    loaded = false;
    show();
  };

  // -------------------------------------------------------------
  // 7. Start
  // -------------------------------------------------------------
  function start() {
    var choice = readChoice();

    // Wie al eerder koos heeft nog geen cookie. Die alsnog schrijven, zodat
    // niemand opnieuw gevraagd wordt en de twee niet uit elkaar lopen.
    if (choice) {
      var hoort = 'v' + VERSION + (choice.accepted ? '-yes' : '-no');
      if (readCookie() !== hoort) writeCookie(choice.accepted);
    }

    if (choice && choice.accepted) {
      grant();
    } else if (!choice) {
      show();
    }
    // choice && !choice.accepted: they declined. Load nothing, ask nothing.

    // Footer link: change your mind.
    document.addEventListener('click', function (e) {
      var r = e.target.closest('[data-mhp-reopen]');
      if (!r) return;
      e.preventDefault();
      window.mhpConsentReopen();
    });

    // Phone and WhatsApp taps are enquiries too, and on mobile they
    // are often the only one someone makes.
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="tel:"], a[href*="wa.me"]');
      if (!a) return;
      window.mhpTrack('contact', {
        soort: a.getAttribute('href').indexOf('tel:') === 0 ? 'telefoon' : 'whatsapp'
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();

/* ---------- Mobiele navigatie op de subpagina's ----------
   Hoort bij css/nav.css. Eigen klassenamen, zodat het niet botst met
   het eigen menu van de homepage (.menu-toggle / .mobile-nav). Doet
   niets op pagina's zonder deze knop, dus ook niet op index.html. */
(function () {
  function navStart() {
    var knop = document.querySelector('.nav-knop');
    var paneel = document.querySelector('.nav-paneel');
    if (!knop || !paneel) { return; }

    function zet(open) {
      paneel.classList.toggle('open', open);
      knop.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.body.classList.toggle('nav-open', open);
    }

    knop.addEventListener('click', function () {
      zet(!paneel.classList.contains('open'));
    });

    var links = paneel.querySelectorAll('a');
    for (var i = 0; i < links.length; i++) {
      links[i].addEventListener('click', function () { zet(false); });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) { zet(false); }
    });

    // Draait iemand het toestel naar liggend, dan past de rij links weer
    // wel. Het paneel moet dan niet open blijven staan.
    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) { zet(false); }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', navStart);
  } else {
    navStart();
  }
})();

/* ---------- Klikken op de afspraaklink ----------
   De boekingspagina staat op crm.mhpcentrum.nl, een ander subdomein, dus
   GA4 volgt de bezoeker daar niet vanzelf naartoe. We tellen de klik aan
   deze kant. Bewust geen 'contact': dat is een conversie bij Google Ads
   en Meta, en een klik is nog geen geboekte afspraak. Zodra duidelijk is
   hoeveel klikken er een afspraak van worden, kan dat alsnog. */
(function () {
  function afspraakStart() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) { return; }
      var href = a.getAttribute('href') || '';
      if (href.indexOf('/afspraak') === -1 && href.indexOf('afspraak.php') === -1) { return; }
      if (!window.mhpTrack) { return; }
      window.mhpTrack('afspraak_klik', { soort: a.getAttribute('data-plek') || 'overig' });
    }, true);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', afspraakStart);
  } else { afspraakStart(); }
})();

/* ---- voor/na schuifbalk ---------------------------------------
   Elke .reveal-card op de pagina krijgt zijn eigen schuifbalk. Stond
   tot 28 december 2026 inline op scalp-micropigmentatie.html en kon
   er toen maar een aan, want hij zocht op id.
   De stand wordt bij het laden ook een keer gezet: Firefox herstelt
   de waarde van een bereikveld na een herlaadbeurt, en zonder deze
   regel stond de greep dan links terwijl het beeld halverwege stond. */
(function () {
  'use strict';
  var kaarten = document.querySelectorAll('.reveal-card');
  Array.prototype.forEach.call(kaarten, function (kaart) {
    var balk   = kaart.querySelector('.reveal-input');
    var na     = kaart.querySelector('img.na');
    var greep  = kaart.querySelector('.reveal-handle');
    if (!balk || !na || !greep) return;
    function zet(v) {
      na.style.clipPath = 'inset(0 0 0 ' + v + '%)';
      greep.style.left = v + '%';
    }
    balk.addEventListener('input', function (e) { zet(e.target.value); });
    zet(balk.value);
  });
})();
