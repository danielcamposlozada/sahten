import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const script = readFileSync(new URL('../media/sahten-editorial/analytics.js', import.meta.url), 'utf8');
const id = 'G-TEST123';

function setup(host = 'sahten.online', choice, { gpc = false, cookies = [], source = script, notice = 'a', random, noStorage = false, noWrite = false, beforeRun } = {}) {
  const dom = new JSDOM(`<body data-editorial-shell="pedir">
    <a id="fab" href="https://wa.me/123?text=private">Contacto</a>
    <a data-whatsapp-placement="checkout_retry" href="https://wa.me/123?text=private">Reintento</a>
    <section id="s-catering"><a href="https://api.whatsapp.com/send?text=private">Catering</a></section>
    <a href="https://wa.me.example.org/">Ajeno</a>
    <footer class="sahten-footer"></footer>
  </body>`, { url: `https://${host}/pedir/?utm_source=google&mp_checkout=private#secret`, runScripts: 'dangerously' });
  const { window } = dom;
  if (choice) window.localStorage.setItem('sahten.analytics.consent', choice);
  if (notice) window.localStorage.setItem('sahten.analytics.notice', notice);
  if (random !== undefined) window.Math.random = () => random;
  if (noStorage) Object.defineProperty(window, 'localStorage', { get() { throw new Error('sin almacenamiento'); } });
  if (noWrite) window.Storage.prototype.setItem = () => { throw new Error('almacenamiento lleno'); };
  if (gpc) Object.defineProperty(window.navigator, 'globalPrivacyControl', { value: true });
  const { document } = window;
  for (const cookie of cookies) document.cookie = cookie;
  const tag = document.createElement('script');
  tag.dataset.measurementId = id;
  tag.textContent = source;
  beforeRun?.(window);
  document.body.append(tag);
  document.addEventListener('click', event => {
    if (event.target.closest('a')) event.preventDefault();
  });
  return {
    window, document,
    click: selector => document.querySelector(selector).click(),
    events: () => (window.dataLayer || []).map(entry => Array.from(entry)).filter(entry => entry[0] === 'event'),
    consents: () => (window.dataLayer || []).map(entry => Array.from(entry)).filter(entry => entry[0] === 'consent'),
    googleScripts: () => document.querySelectorAll('script[src*="googletagmanager"], script[src*="google-analytics"]').length,
    notice: () => document.querySelector('.sahten-analytics-notice'),
    pressed: () => Array.from(document.querySelectorAll('.sahten-analytics-notice button'))
      .map(button => [button.textContent, button.getAttribute('aria-pressed')]),
    // Todo lo que la página intenta mandar a Google: eventos de dataLayer y carga de gtag.js.
    activity: () => (window.dataLayer || []).length + document.querySelectorAll('script[src*="googletagmanager"]').length,
    close: () => window.close(),
  };
}

const gaCookies = ['_ga=GA1.1.1.1; path=/; domain=sahten.online', '_ga_TEST123=GS1.1; path=/; domain=.sahten.online', '_ga_OTRO=GS1.1; path=/', 'otra=1; path=/'];

// Señales de publicidad: cualquier consent con ad_* distinto de 'denied', o config que no apague Signals.
function adSignalViolations(dataLayer = []) {
  const problems = [];
  for (const entry of dataLayer.map(row => Array.from(row))) {
    if (entry[0] === 'consent') {
      for (const key of ['ad_storage', 'ad_user_data', 'ad_personalization']) {
        if (entry[2][key] !== 'denied') problems.push(`${entry[1]} ${key}=${entry[2][key]}`);
      }
    }
    if (entry[0] === 'config' && (entry[2].allow_google_signals !== false || entry[2].allow_ad_personalization_signals !== false)) {
      problems.push('config con señales de publicidad');
    }
  }
  return problems;
}

// Cuántos eventos llegan a dataLayer después de elegir «Prefiero que no» en la misma carga.
function eventsAfterOptOut(source) {
  const page = setup('sahten.online', undefined, { source });
  try {
    page.click('[data-choice="denied"]');
    const before = page.events().length;
    page.click('#fab');
    page.window.sahtenAnalytics.beginCheckout();
    page.window.sahtenAnalytics.orderReceived();
    page.window.sahtenAnalytics.whatsapp('checkout');
    return page.events().length - before;
  } finally { page.close(); }
}

const allScenarios = [
  ['sin elección', undefined, {}],
  ['granted', 'granted', {}],
  ['denied', 'denied', {}],
  ['GPC sin elección', undefined, { gpc: true }],
  ['GPC con granted', 'granted', { gpc: true }],
];

describe('GA4 de sahten.online: aviso de cookies (mide por defecto, se puede rechazar)', () => {
  it('sin elección guardada mide desde la primera carga y muestra el aviso de cookies', () => {
    const { window, document, click, events, consents, googleScripts, notice, pressed, close } = setup();
    try {
      expect(googleScripts()).toBe(1);
      expect(consents()).toEqual([['consent', 'default', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted',
      }]]);
      expect(window['ga-disable-' + id]).toBe(false);
      expect(notice().hidden).toBe(false);
      expect(notice().getAttribute('aria-label')).toBe('Aviso de cookies');
      expect(notice().querySelector('p').textContent.trim())
        .toBe('Usamos cookies para ver qué te gusta más y mejorar la web. Son solo estadísticas de visitas, sin publicidad. Usamos Google Analytics.');
      expect(pressed()).toEqual([['¡Dale!', null], ['Prefiero que no', null]]);
      expect(document.querySelector('.sahten-analytics-preferences').textContent).toBe('Preferencias de cookies');
      expect(window.localStorage.getItem('sahten.analytics.consent')).toBeNull();
      click('#fab');
      click('[data-whatsapp-placement]');
      click('#s-catering a');
      click('a[href*="example.org"]');
      window.sahtenAnalytics.beginCheckout();
      window.sahtenAnalytics.orderReceived();
      window.sahtenAnalytics.whatsapp('checkout');
      expect(events()).toEqual([
        ['event', 'page_view', { send_to: id }],
        ['event', 'cookie_notice_view', { send_to: id, notice_variant: 'a' }],
        ['event', 'whatsapp_click', { send_to: id, placement: 'floating', contact_intent: 'contact' }],
        ['event', 'whatsapp_click', { send_to: id, placement: 'checkout_retry', contact_intent: 'order' }],
        ['event', 'whatsapp_click', { send_to: id, placement: 'catering', contact_intent: 'catering' }],
        ['event', 'begin_checkout', { send_to: id }],
        ['event', 'order_received', { send_to: id }],
        ['event', 'whatsapp_click', { send_to: id, placement: 'checkout', contact_intent: 'order' }],
      ]);
      const config = window.dataLayer.find(row => row[0] === 'config')[2];
      expect(config.page_location).toBe('https://sahten.online/pedir/?utm_source=google');
      expect(config.send_page_view).toBe(false);
      expect(JSON.stringify(window.dataLayer)).not.toMatch(/private|secret/);
    } finally { close(); }
  });

  it('«¡Dale!» guarda granted, cierra el aviso y sigue midiendo sin recargar gtag', () => {
    const { window, click, events, googleScripts, notice, pressed, close } = setup();
    try {
      click('[data-choice="granted"]');
      expect(window.localStorage.getItem('sahten.analytics.consent')).toBe('granted');
      expect(notice().hidden).toBe(true);
      window.sahtenAnalytics.beginCheckout();
      expect(events()).toEqual([
        ['event', 'page_view', { send_to: id }],
        ['event', 'cookie_notice_view', { send_to: id, notice_variant: 'a' }],
        ['event', 'cookie_notice_ok', { send_to: id, notice_variant: 'a' }],
        ['event', 'begin_checkout', { send_to: id }],
      ]);
      expect(googleScripts()).toBe(1);
      click('.sahten-analytics-preferences');
      expect(notice().hidden).toBe(false);
      expect(pressed()).toEqual([['¡Dale!', 'true'], ['Prefiero que no', 'false']]);
      expect(notice().querySelector('.sahten-analytics-status').textContent).toBe('Estamos midiendo tus visitas para mejorar la web.');
    } finally { close(); }
  });

  it('«Prefiero que no» guarda denied, corta los envíos, borra las cookies _ga* y no carga en la visita siguiente', () => {
    const page = setup('sahten.online', undefined, { cookies: gaCookies });
    try {
      expect(page.document.cookie).toMatch(/_ga=/);
      page.click('[data-choice="denied"]');
      expect(page.window.localStorage.getItem('sahten.analytics.consent')).toBe('denied');
      expect(page.notice().hidden).toBe(true);
      expect(page.window['ga-disable-' + id]).toBe(true);
      expect(page.consents().at(-1)).toEqual(['consent', 'update', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied',
      }]);
      expect(page.document.cookie).toBe('otra=1');
      const sent = page.events().length;
      page.click('#fab');
      page.window.sahtenAnalytics.beginCheckout();
      page.window.sahtenAnalytics.orderReceived();
      page.window.sahtenAnalytics.whatsapp('checkout');
      expect(page.events()).toHaveLength(sent);
      page.click('.sahten-analytics-preferences');
      expect(page.pressed()).toEqual([['¡Dale!', 'false'], ['Prefiero que no', 'true']]);
      expect(page.notice().querySelector('.sahten-analytics-status').textContent)
        .toBe('No medimos tus visitas.');
      // Volver a elegir «¡Dale!» reanuda en la misma carga sin cargar gtag otra vez.
      page.click('[data-choice="granted"]');
      expect(page.window['ga-disable-' + id]).toBe(false);
      page.window.sahtenAnalytics.beginCheckout();
      expect(page.events().at(-1)).toEqual(['event', 'begin_checkout', { send_to: id }]);
      expect(page.googleScripts()).toBe(1);
    } finally { page.close(); }
    const next = setup('sahten.online', 'denied');
    try {
      expect(next.activity()).toBe(0);
      expect(next.window.dataLayer).toBeUndefined();
      expect(next.notice().hidden).toBe(true);
    } finally { next.close(); }
  });

  it('respeta un denied guardado con el modelo anterior: no mide, no pregunta y limpia cookies _ga*', () => {
    const { window, document, googleScripts, notice, activity, close } = setup('sahten.online', 'denied', { cookies: gaCookies });
    try {
      expect(notice().hidden).toBe(true);
      window.sahtenAnalytics.beginCheckout();
      window.sahtenAnalytics.orderReceived();
      window.sahtenAnalytics.whatsapp('checkout');
      document.querySelector('#fab').click();
      expect(activity()).toBe(0);
      expect(window.dataLayer).toBeUndefined();
      expect(googleScripts()).toBe(0);
      expect(document.cookie).toBe('otra=1');
    } finally { close(); }
  });

  it('con Global Privacy Control y sin elección no mide, pero muestra el aviso para poder elegir «¡Dale!»', () => {
    const { window, click, events, googleScripts, notice, pressed, activity, close } = setup('sahten.online', undefined, { gpc: true });
    try {
      expect(activity()).toBe(0);
      expect(notice().hidden).toBe(false);
      // Sin elección guardada no se marca ningún botón: el texto de estado explica la señal del navegador.
      expect(pressed()).toEqual([['¡Dale!', null], ['Prefiero que no', null]]);
      expect(notice().querySelector('.sahten-analytics-status').textContent)
        .toBe('Tu navegador pidió no medir, así que no medimos tus visitas.');
      window.sahtenAnalytics.beginCheckout();
      expect(activity()).toBe(0);
      click('[data-choice="granted"]');
      expect(window.localStorage.getItem('sahten.analytics.consent')).toBe('granted');
      expect(googleScripts()).toBe(1);
      // Con GPC no salen eventos del aviso, ni siquiera al elegir «¡Dale!».
      expect(events()).toEqual([['event', 'page_view', { send_to: id }]]);
    } finally { close(); }
  });

  it('una elección guardada manda sobre Global Privacy Control', () => {
    const { events, notice, close } = setup('sahten.online', 'granted', { gpc: true });
    try {
      expect(events()).toEqual([['event', 'page_view', { send_to: id }]]);
      expect(notice().hidden).toBe(true);
    } finally { close(); }
  });

  it.each(allScenarios)('las tres señales de publicidad quedan denegadas (%s)', (_, choice, options) => {
    const page = setup('sahten.online', choice, options);
    try {
      page.click('[data-choice="granted"]');
      page.click('.sahten-analytics-preferences');
      page.click('[data-choice="denied"]');
      page.click('.sahten-analytics-preferences');
      page.click('[data-choice="granted"]');
      expect(page.consents().length).toBeGreaterThan(0);
      expect(adSignalViolations(page.window.dataLayer)).toEqual([]);
    } finally { page.close(); }
  });

  it('fuera del origen real no hace nada', () => {
    for (const host of ['preview.pages.dev', 'www.sahten.online']) {
      const preview = setup(host);
      try {
        expect(preview.window.sahtenAnalytics).toBeUndefined();
        expect(preview.activity()).toBe(0);
        expect(preview.notice()).toBeNull();
      } finally { preview.close(); }
    }
  });

  it('publica el espacio del aviso solo mientras está visible', () => {
    const { document, click, close } = setup();
    const root = document.documentElement;
    try {
      expect(root.classList.contains('sahten-analytics-notice-open')).toBe(true);
      expect(root.style.getPropertyValue('--sahten-analytics-notice-space')).toMatch(/^\d+px$/);
      click('[data-choice="denied"]');
      expect(root.classList.contains('sahten-analytics-notice-open')).toBe(false);
      expect(root.style.getPropertyValue('--sahten-analytics-notice-space')).toBe('0px');
      click('.sahten-analytics-preferences');
      expect(root.classList.contains('sahten-analytics-notice-open')).toBe(true);
    } finally { close(); }
  });
});

// Simula que otra pestaña guardó una elección: mismo localStorage y evento storage.
function otherTab(page, value) {
  page.window.localStorage.setItem('sahten.analytics.consent', value);
  page.window.dispatchEvent(new page.window.StorageEvent('storage', {
    key: 'sahten.analytics.consent', newValue: value, storageArea: page.window.localStorage,
  }));
}
// Simula volver con atrás/adelante desde la caché (bfcache) después de cambiar la elección en otra página.
function backForward(page, value) {
  page.window.localStorage.setItem('sahten.analytics.consent', value);
  const event = new page.window.Event('pageshow');
  Object.defineProperty(event, 'persisted', { value: true });
  page.window.dispatchEvent(event);
}
function sendsAfterOtherTabOptOut(source, via = otherTab) {
  const page = setup('sahten.online', undefined, { source, cookies: gaCookies });
  try {
    const before = page.events().length;
    via(page, 'denied');
    page.click('#fab');
    page.window.sahtenAnalytics.beginCheckout();
    return page.events().length - before;
  } finally { page.close(); }
}

describe('la elección se sincroniza entre pestañas y al volver atrás', () => {
  it('«Prefiero que no» en otra pestaña corta esta: ga-disable, consent denied, cookies borradas y aviso oculto', () => {
    const page = setup('sahten.online', undefined, { cookies: gaCookies });
    try {
      expect(page.notice().hidden).toBe(false);
      const before = page.events().length;
      otherTab(page, 'denied');
      expect(page.window['ga-disable-' + id]).toBe(true);
      expect(page.consents().at(-1)).toEqual(['consent', 'update', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied',
      }]);
      expect(page.document.cookie).toBe('otra=1');
      expect(page.notice().hidden).toBe(true);
      page.click('#fab');
      page.window.sahtenAnalytics.beginCheckout();
      page.window.sahtenAnalytics.orderReceived();
      expect(page.events()).toHaveLength(before);
      page.click('.sahten-analytics-preferences');
      expect(page.pressed()).toEqual([['¡Dale!', 'false'], ['Prefiero que no', 'true']]);
    } finally { page.close(); }
  });

  it('elegir medir en otra pestaña reanuda una pestaña que no medía (GPC)', () => {
    const page = setup('sahten.online', undefined, { gpc: true });
    try {
      expect(page.activity()).toBe(0);
      otherTab(page, 'granted');
      expect(page.googleScripts()).toBe(1);
      page.window.sahtenAnalytics.beginCheckout();
      expect(page.events()).toEqual([
        ['event', 'page_view', { send_to: id }],
        ['event', 'begin_checkout', { send_to: id }],
      ]);
      expect(adSignalViolations(page.window.dataLayer)).toEqual([]);
    } finally { page.close(); }
  });

  it('ignora cambios de otras claves', () => {
    const page = setup();
    try {
      page.window.localStorage.setItem('sahten.analytics.consent', 'denied');
      page.window.dispatchEvent(new page.window.StorageEvent('storage', { key: 'otra', newValue: 'x' }));
      expect(page.window['ga-disable-' + id]).toBe(false);
    } finally { page.close(); }
  });

  it('al volver desde la caché de atrás/adelante (pageshow persisted) relee la elección y corta', () => {
    expect(sendsAfterOtherTabOptOut(script, backForward)).toBe(0);
    const page = setup('sahten.online', undefined, { cookies: gaCookies });
    try {
      backForward(page, 'denied');
      expect(page.window['ga-disable-' + id]).toBe(true);
      expect(page.document.cookie).toBe('otra=1');
    } finally { page.close(); }
  });
});

describe('sin almacenamiento disponible no se mide por defecto', () => {
  it.each([
    ['lectura falla', { noStorage: true, notice: null }],
    ['escritura falla', { noWrite: true, notice: null }],
  ])('%s: no mide, muestra el aviso y no envía eventos del aviso', (_, options) => {
    const page = setup('sahten.online', undefined, options);
    try {
      expect(page.activity()).toBe(0);
      expect(page.notice().hidden).toBe(false);
      expect(page.pressed()).toEqual([[expect.any(String), null], ['Prefiero que no', null]]);
      expect(page.notice().querySelector('.sahten-analytics-status').textContent).toBe('No medimos tus visitas.');
      page.window.sahtenAnalytics.beginCheckout();
      expect(page.activity()).toBe(0);
      // El botón principal mide solo durante esta carga, sin eventos del aviso.
      page.click('[data-choice="granted"]');
      expect(page.googleScripts()).toBe(1);
      page.window.sahtenAnalytics.beginCheckout();
      expect(page.events()).toEqual([
        ['event', 'page_view', { send_to: id }],
        ['event', 'begin_checkout', { send_to: id }],
      ]);
    } finally { page.close(); }
  });
});

describe('orden de arranque de GA4', () => {
  it('consent default → js → config → page_view → inserción del script de gtag', () => {
    const steps = [];
    const page = setup('sahten.online', undefined, {
      beforeRun: window => {
        const append = window.HTMLHeadElement.prototype.append;
        window.HTMLHeadElement.prototype.append = function (...nodes) {
          for (const node of nodes) if (/googletagmanager/.test(node.src || '')) steps.push('script');
          return append.apply(this, nodes);
        };
        const array = window.dataLayer = [];
        array.push = function (entry) {
          steps.push(entry[0] === 'event' ? entry[1] : entry[0] + (entry[0] === 'consent' ? ' ' + entry[1] : ''));
          return Array.prototype.push.call(this, entry);
        };
      },
    });
    try {
      expect(steps.slice(0, 5)).toEqual(['consent default', 'js', 'config', 'page_view', 'script']);
    } finally { page.close(); }
  });
});

const variantTexts = {
  a: ['Usamos cookies para ver qué te gusta más y mejorar la web. Son solo estadísticas de visitas, sin publicidad. Usamos Google Analytics.', '¡Dale!'],
  b: ['Nos ayudás a mejorar: vemos qué platos y páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.', '¡Claro!'],
  c: ['Un par de cookies (de las del navegador) nos cuentan qué páginas se visitan más. Solo estadísticas, sin publicidad. Usamos Google Analytics.', '¡Dale!'],
};
const noticeEvents = page => page.events().filter(entry => /^cookie_notice_/.test(entry[1]));

describe('aviso de cookies: tres variantes de texto', () => {
  it.each(Object.entries(variantTexts))('la variante %s existe con su texto y sus botones, sin afirmaciones prohibidas', (variant, [text, ok]) => {
    const page = setup('sahten.online', undefined, { notice: variant });
    try {
      expect(page.notice().dataset.variant).toBe(variant);
      expect(page.notice().querySelector('p').textContent.trim()).toBe(text);
      expect(page.pressed()).toEqual([[ok, null], ['Prefiero que no', null]]);
      expect(page.notice().textContent).not.toMatch(/anónim|no guardamos/i);
      expect(text).toMatch(/sin publicidad/);
      expect(text.match(/Google Analytics/g)).toHaveLength(1);
    } finally { page.close(); }
  });

  it('elige la variante al azar entre a, b y c y la guarda en su propia clave', () => {
    for (const [random, variant] of [[0, 'a'], [0.5, 'b'], [0.99, 'c']]) {
      const page = setup('sahten.online', undefined, { notice: null, random });
      try {
        expect(page.notice().dataset.variant).toBe(variant);
        expect(page.window.localStorage.getItem('sahten.analytics.notice')).toBe(variant + '-visto');
      } finally { page.close(); }
    }
  });

  it('la variante es estable para el mismo visitante, también al reabrir desde el pie', () => {
    const first = setup('sahten.online', undefined, { notice: null, random: 0.5 });
    let stored;
    try {
      stored = first.window.localStorage.getItem('sahten.analytics.notice');
      first.click('[data-choice="granted"]');
      first.click('.sahten-analytics-preferences');
      expect(first.notice().dataset.variant).toBe('b');
    } finally { first.close(); }
    const again = setup('sahten.online', undefined, { notice: stored, random: 0 });
    try {
      expect(again.notice().dataset.variant).toBe('b');
      expect(noticeEvents(again)).toEqual([]);
    } finally { again.close(); }
  });

  it('sin almacenamiento elige una variante igual y no falla', () => {
    const page = setup('sahten.online', undefined, { notice: null, noStorage: true, random: 0.99 });
    try {
      expect(page.notice().dataset.variant).toBe('c');
    } finally { page.close(); }
  });

  it.each(['a', 'b', 'c'])('cookie_notice_view sale una sola vez y cookie_notice_ok con la variante %s', variant => {
    const page = setup('sahten.online', undefined, { notice: variant });
    try {
      page.click('[data-choice="granted"]');
      page.click('.sahten-analytics-preferences');
      page.click('[data-choice="granted"]');
      expect(noticeEvents(page)).toEqual([
        ['event', 'cookie_notice_view', { send_to: id, notice_variant: variant }],
        ['event', 'cookie_notice_ok', { send_to: id, notice_variant: variant }],
      ]);
    } finally { page.close(); }
  });

  it('«Prefiero que no» no envía ningún evento', () => {
    const page = setup('sahten.online', undefined, { notice: 'b' });
    try {
      const before = page.events().length;
      page.click('[data-choice="denied"]');
      expect(page.events()).toHaveLength(before);
      expect(noticeEvents(page)).toEqual([['event', 'cookie_notice_view', { send_to: id, notice_variant: 'b' }]]);
    } finally { page.close(); }
  });

  it.each([
    ['denied guardado', 'denied', {}],
    ['GPC sin elección', undefined, { gpc: true }],
  ])('con %s no sale ningún evento del aviso, ni al reabrir y elegir', (_, choice, options) => {
    const page = setup('sahten.online', choice, { notice: null, ...options });
    try {
      expect(page.activity()).toBe(0);
      page.click('.sahten-analytics-preferences');
      page.click('[data-choice="granted"]');
      expect(noticeEvents(page)).toEqual([]);
    } finally { page.close(); }
  });
});

describe('controles positivos: los chequeos detectan una versión rota', () => {
  const mutate = (from, to) => {
    expect(script).toContain(from);
    return script.replace(from, to);
  };

  it('detecta un evento enviado después de «Prefiero que no»', () => {
    expect(eventsAfterOptOut(script)).toBe(0);
    const leaky = mutate('if (measuring) tag(', 'if (true) tag(');
    expect(eventsAfterOptOut(leaky)).toBeGreaterThan(0);
  });

  it('detecta un evento del aviso enviado con Global Privacy Control', () => {
    const leaky = mutate('const noticeEvents = choice === null && measureByDefault;', 'const noticeEvents = true;');
    const page = setup('sahten.online', undefined, { gpc: true, source: leaky });
    try {
      page.click('[data-choice="granted"]');
      expect(noticeEvents(page).length).toBeGreaterThan(0);
    } finally { page.close(); }
  });

  it('detecta envíos después de «Prefiero que no» en otra pestaña o al volver atrás si falta el listener', () => {
    expect(sendsAfterOtherTabOptOut(script)).toBe(0);
    expect(sendsAfterOtherTabOptOut(mutate("window.addEventListener('storage'", "window.addEventListener('storage-sin-escuchar'"))).toBeGreaterThan(0);
    expect(sendsAfterOtherTabOptOut(mutate("window.addEventListener('pageshow'", "window.addEventListener('pageshow-sin-escuchar'"), backForward)).toBeGreaterThan(0);
  });

  it('detecta medición por defecto sin almacenamiento', () => {
    const leaky = mutate('const measureByDefault = storageOk && !privacySignal;', 'const measureByDefault = !privacySignal;');
    for (const options of [{ noStorage: true }, { noWrite: true }]) {
      const page = setup('sahten.online', undefined, { notice: null, source: leaky, ...options });
      try { expect(page.activity()).toBeGreaterThan(0); } finally { page.close(); }
    }
  });

  it('detecta ad_storage en granted', () => {
    const page = setup('sahten.online', undefined, {
      source: mutate("ad_storage: 'denied'", "ad_storage: 'granted'"),
    });
    try {
      expect(adSignalViolations(page.window.dataLayer)).toContain('default ad_storage=granted');
    } finally { page.close(); }
  });
});

describe('aviso de analítica: barra inferior táctil', () => {
  const css = readFileSync(new URL('../media/sahten-editorial/analytics.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp('(?:^|})\\s*' + escaped + '\\s*\\{([^}]*)\\}'));
    if (!match) throw new Error('Falta la regla ' + selector);
    return Object.fromEntries(match[1].split(';')
      .map(part => part.split(/:(.*)/s).map(text => text.trim())).filter(([name]) => name));
  };
  const px = value => {
    const number = parseFloat(value);
    return /rem$/.test(value) ? number * 16 : number;
  };
  const fontSize = shorthand => px(shorthand.split(/\s+/).find(token => /^[\d.]+(px|rem)/.test(token)).split('/')[0]);

  it('queda fija en el borde inferior y respeta el área segura', () => {
    const notice = rule('.sahten-analytics-notice');
    expect(notice.position).toBe('fixed');
    expect(px(notice.bottom)).toBe(0);
    expect(notice.top).toBeUndefined();
    expect(notice.padding).toMatch(/env\(safe-area-inset-bottom/);
    expect(Number(notice['z-index'])).toBeGreaterThan(8);
    expect(Number(notice['z-index'])).toBeLessThan(20);
    expect(fontSize(notice.font)).toBeGreaterThanOrEqual(12);
  });

  it('cada botón tiene al menos 44×44 px y texto de 12 px o más', () => {
    const button = rule('.sahten-analytics-notice button');
    expect(px(button['min-height'])).toBeGreaterThanOrEqual(44);
    expect(px(button['min-width'])).toBeGreaterThanOrEqual(44);
    expect(fontSize(button.font)).toBeGreaterThanOrEqual(12);
    const denied = rule('.sahten-analytics-notice button[data-choice="denied"]');
    expect(denied['font-size']).toBeUndefined();
  });

  it('«Prefiero que no» es un botón secundario con borde y la elección vigente se marca', () => {
    const denied = rule('.sahten-analytics-notice button[data-choice="denied"]');
    expect(denied.background).toBe('transparent');
    expect(rule('.sahten-analytics-notice button').border).toMatch(/^1px solid #235328$/);
    expect(denied.display).toBeUndefined();
    expect(denied.visibility).toBeUndefined();
    const current = rule('.sahten-analytics-notice button[aria-pressed="true"]');
    expect(current['box-shadow']).toMatch(/#235328/);
  });

  it('por debajo de 360 px el mensaje baja a 13 px y los botones siguen en 44 px', () => {
    const narrow = css.match(/@media \(max-width: 359\.98px\) \{([\s\S]*?\})\s*\}/);
    expect(narrow).not.toBeNull();
    expect(narrow[1]).toMatch(/\.sahten-analytics-notice p \{ font-size: \.8125rem; \}/);
    expect(narrow[1]).not.toMatch(/button/);
    expect(narrow[1]).not.toMatch(/min-height/);
  });

  it('sube el carrito y WhatsApp mientras el aviso está abierto', () => {
    expect(rule('html.sahten-analytics-notice-open .bar,\nhtml.sahten-analytics-notice-open .fab').translate)
      .toMatch(/var\(--sahten-analytics-notice-space/);
    expect(rule('html.sahten-analytics-notice-open')['padding-bottom'])
      .toMatch(/var\(--sahten-analytics-notice-space/);
  });
});
