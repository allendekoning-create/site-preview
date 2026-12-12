/* ---------------------------------------------------------------
   MHP Centrum - rustige reveal bij het scrollen

   Werkt zonder iets aan de markup van de pagina's te veranderen: dit
   script zoekt zelf de blokken op die de moeite waard zijn.

   Drie keuzes die het verschil maken tussen "duur" en "druk":

   - Alleen wat onder het eerste scherm begint doet mee. Een element
     dat al in beeld staat laten we met rust, anders flitst de
     bovenkant van de pagina bij het laden.
   - Elk element beweegt precies een keer. Daarna stopt de observer
     ermee, dus er is niets dat bij elke scroll opnieuw rekent.
   - Buren in hetzelfde blok lopen iets achter elkaar aan, met een
     dak van 240 ms. Zonder dak krijg je bij een lange tarievenlijst
     een laatste rij die seconden later pas binnenkomt.
   --------------------------------------------------------------- */

(function () {
  'use strict';

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!('IntersectionObserver' in window)) return;

  var SELECTORS = [
    'h2', 'figure', '.spec-box', '.cta-box', '.let-op',
    '.related', '.card', '.tarief', '.review', '.hero-beeld', '.cat'
  ].join(', ');

  var STAP = 60;      // ms tussen buren
  var DAK  = 240;     // ms maximale vertraging

  function start() {
    var vh = window.innerHeight || 800;
    var kandidaten = [].slice.call(document.querySelectorAll(SELECTORS));

    var doel = kandidaten.filter(function (el) {
      // genest in iets dat zelf al meedoet? dan niet apart laten bewegen
      if (el.parentElement && el.parentElement.closest('.mhp-reveal')) return false;
      return el.getBoundingClientRect().top > vh * 0.9;
    });

    var teller = new WeakMap();
    doel.forEach(function (el) {
      el.classList.add('mhp-reveal');
      var ouder = el.parentElement;
      if (ouder) {
        var n = teller.get(ouder) || 0;
        teller.set(ouder, n + 1);
        if (n > 0) el.style.transitionDelay = Math.min(n * STAP, DAK) + 'ms';
      }
    });

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    doel.forEach(function (el) { io.observe(el); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
