(() => {
  const id = document.currentScript?.dataset.measurementId;
  const page = document.body.dataset.editorialShell;
  if (!/^G-[A-Z0-9]+$/.test(id || '') || location.origin !== 'https://sahten.online' || !page) return;

  const storageKey = 'sahten.analytics.consent';
  const consent = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  const noticeKey = 'sahten.analytics.notice';
  const readChoice = value => value === 'granted' || value === 'denied' ? value : null;
  // Si el almacenamiento falla (lectura o escritura), la elección no se puede recordar: no se mide por defecto.
  let storageOk = true;
  function store(key, value) {
    try { localStorage.setItem(key, value); } catch { storageOk = false; }
  }
  let choice = null;
  let noticeState = null;
  try {
    choice = readChoice(localStorage.getItem(storageKey));
    noticeState = localStorage.getItem(noticeKey);
  } catch { storageOk = false; }
  // Tres textos del aviso: cada visitante conserva el suyo (clave propia) para comparar cuál funciona mejor.
  const variants = {
    a: ['Usamos cookies para ver qué te gusta más y mejorar la web. Son solo estadísticas de visitas, sin publicidad. Usamos Google Analytics.', '¡Dale!'],
    b: ['Nos ayudás a mejorar: vemos qué platos y páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.', '¡Claro!'],
    c: ['Un par de cookies (de las del navegador) nos cuentan qué páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.', '¡Dale!'],
  };
  const storedVariant = /^([abc])(-visto)?$/.exec(noticeState || '');
  const variant = storedVariant ? storedVariant[1] : 'abc'[Math.floor(Math.random() * 3)];
  let noticeSeen = Boolean(storedVariant && storedVariant[2]);
  function saveNoticeState() {
    store(noticeKey, variant + (noticeSeen ? '-visto' : ''));
  }
  if (storageOk && !storedVariant) saveNoticeState();
  // Modelo de aviso de cookies: sin elección guardada se mide, salvo que el navegador envíe
  // Global Privacy Control o que no haya almacenamiento. Una elección «denied» (también la del aviso anterior) se respeta.
  const privacySignal = navigator.globalPrivacyControl === true;
  const measureByDefault = storageOk && !privacySignal;
  let measuring = choice === 'granted' || (choice === null && measureByDefault);
  // Los eventos del aviso solo salen si el visitante está en el modelo por defecto (sin elección previa, GPC ni falta de almacenamiento).
  const noticeEvents = choice === null && measureByDefault;
  let loaded = false;
  const tag = function () { (window.dataLayer ||= []).push(arguments); };
  const safeLocation = new URL(location.pathname, location.origin);
  const campaign = new URLSearchParams(location.search);
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    const value = campaign.get(key);
    if (/^[a-zA-Z0-9_.-]{1,80}$/.test(value || '') && !/\d{7}/.test(value)) {
      safeLocation.searchParams.set(key, value);
    }
  }
  let referrer = '';
  if (document.referrer) {
    const url = new URL(document.referrer);
    referrer = url.origin === location.origin ? url.origin + url.pathname : url.origin;
  }

  function enable() {
    if (loaded) return;
    loaded = true;
    window['ga-disable-' + id] = false;
    tag('consent', 'default', { ...consent, analytics_storage: 'granted' });
    tag('js', new Date());
    tag('config', id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: safeLocation.href,
      page_referrer: referrer,
    });
    tag('event', 'page_view', { send_to: id });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }

  function record(name, parameters) {
    if (measuring) tag('event', name, { send_to: id, ...parameters });
  }

  // Borra las cookies de GA4 (_ga y _ga_<contenedor>) del host y de cada dominio superior.
  function clearCookies() {
    const parts = location.hostname.split('.');
    const domains = [''];
    for (let i = 0; i < parts.length - 1; i++) {
      const domain = parts.slice(i).join('.');
      domains.push('; domain=' + domain, '; domain=.' + domain);
    }
    for (const entry of document.cookie.split(';')) {
      const name = entry.split('=')[0].trim();
      if (name !== '_ga' && !name.startsWith('_ga_')) continue;
      for (const domain of domains) {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; max-age=0; path=/' + domain;
      }
    }
  }

  const placements = {
    checkout: 'order', checkout_retry: 'order', order_confirmation: 'order',
    catering: 'catering', footer: 'contact', floating: 'contact',
    header: 'contact', hero: 'contact', page: 'contact',
  };
  function whatsapp(placement) {
    if (Object.hasOwn(placements, placement)) {
      record('whatsapp_click', { placement, contact_intent: placements[placement] });
    }
  }
  function trackLink(event) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const destination = new URL(link.href, location.href);
    if (destination.protocol !== 'whatsapp:' &&
        !(destination.protocol === 'https:' && ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com'].includes(destination.hostname))) return;
    const placement = link.dataset.whatsappPlacement ||
      (link.id === 'fab' ? 'floating' :
        link.closest('footer') ? 'footer' :
        page === 'catering' || link.closest('#s-catering') ? 'catering' :
        link.closest('header, nav') ? 'header' :
        link.closest('#s-hero') ? 'hero' : 'page');
    whatsapp(placement);
  }
  document.addEventListener('click', trackLink, true);
  document.addEventListener('auxclick', trackLink, true);
  window.sahtenAnalytics = {
    whatsapp,
    beginCheckout: () => record('begin_checkout'),
    orderReceived: () => record('order_received'),
  };

  const banner = document.createElement('section');
  banner.className = 'sahten-analytics-notice';
  banner.setAttribute('aria-label', 'Aviso de cookies');
  const [noticeText, okLabel] = variants[variant];
  banner.dataset.variant = variant;
  banner.innerHTML = '<p>' + noticeText + ' <span class="sahten-analytics-status"></span></p>' +
    '<div><button type="button" data-choice="granted">' + okLabel + '</button>' +
    '<button type="button" data-choice="denied">Prefiero que no</button></div>';
  banner.hidden = choice !== null;
  const status = banner.querySelector('.sahten-analytics-status');
  // Solo una elección hecha queda marcada (aria-pressed); el texto de estado describe qué pasa ahora.
  function syncChoice() {
    for (const button of banner.querySelectorAll('button')) {
      if (choice) button.setAttribute('aria-pressed', String(button.dataset.choice === choice));
      else button.removeAttribute('aria-pressed');
    }
    status.textContent = choice === 'granted' ? 'Estamos midiendo tus visitas para mejorar la web.' :
      choice === 'denied' ? 'No medimos tus visitas.' :
      privacySignal ? 'Tu navegador pidió no medir, así que no medimos tus visitas.' :
      !storageOk ? 'No medimos tus visitas.' : '';
  }
  syncChoice();
  const header = document.querySelector('#s-nav, header.sahten-shell');
  if (header) header.after(banner);
  else document.body.prepend(banner);
  // Presentación: la barra fija del aviso publica su altura para que el carrito y WhatsApp no queden debajo.
  const root = document.documentElement;
  function syncNoticeSpace() {
    root.classList.toggle('sahten-analytics-notice-open', !banner.hidden);
    root.style.setProperty('--sahten-analytics-notice-space', banner.hidden ? '0px' : Math.ceil(banner.getBoundingClientRect().height) + 'px');
  }
  if (window.ResizeObserver) new ResizeObserver(syncNoticeSpace).observe(banner);
  syncNoticeSpace();
  const preferences = document.createElement('button');
  preferences.type = 'button';
  preferences.className = 'sahten-analytics-preferences';
  preferences.textContent = 'Preferencias de cookies';
  (document.querySelector('footer.sahten-footer') || document.body).append(preferences);
  let openedFromPreferences = false;
  preferences.addEventListener('click', () => {
    openedFromPreferences = true;
    banner.hidden = false;
    syncNoticeSpace();
    banner.querySelector('button').focus();
  });
  banner.addEventListener('click', event => {
    const next = event.target.dataset.choice;
    if (!next) return;
    const firstChoice = choice === null;
    choice = next;
    store(storageKey, choice);
    syncChoice();
    banner.hidden = true;
    syncNoticeSpace();
    if (openedFromPreferences) preferences.focus();
    openedFromPreferences = false;
    applyMeasuring(choice === 'granted');
    if (choice === 'granted' && firstChoice && noticeEvents) record('cookie_notice_ok', { notice_variant: variant });
  });
  // Arranca o corta la medición en esta carga.
  function applyMeasuring(next) {
    measuring = next;
    if (measuring) {
      window['ga-disable-' + id] = false;
      if (loaded) tag('consent', 'update', { ...consent, analytics_storage: 'granted' });
      else enable();
    } else {
      if (loaded) {
        window['ga-disable-' + id] = true;
        tag('consent', 'update', { ...consent, analytics_storage: 'denied' });
      }
      clearCookies();
    }
  }
  // Otra pestaña cambió la elección, o la página vuelve desde la caché de atrás/adelante:
  // se relee la elección guardada y se aplica el mismo corte o la reanudación.
  function resync() {
    let next;
    try { next = readChoice(localStorage.getItem(storageKey)); } catch { return; }
    if (next === choice) return;
    choice = next;
    syncChoice();
    banner.hidden = choice !== null;
    syncNoticeSpace();
    applyMeasuring(choice === 'granted' || (choice === null && measureByDefault));
  }
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) resync();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) resync();
  });
  if (measuring) enable();
  else if (choice === 'denied') clearCookies();
  if (noticeEvents && !noticeSeen) {
    noticeSeen = true;
    saveNoticeState();
    record('cookie_notice_view', { notice_variant: variant });
  }
})();
