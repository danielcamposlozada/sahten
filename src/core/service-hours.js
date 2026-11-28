import { deliveryHours, deliveryHoursText } from './delivery.js';

/** Horarios independientes por servicio. Un horario ausente conserva la compatibilidad. */
export function serviceHoursConfig(menu, kind) {
  return kind === 'opening' ? menu?.store?.openingHours ?? null : menu?.delivery?.hours ?? menu?.delivery?.deliveryV2?.hours ?? null;
}
export function serviceHoursStatus(menu, source, now = Date.now()) {
  const kind = source === 'delivery' ? 'delivery' : 'opening';
  return { ...deliveryHours(serviceHoursConfig(menu, kind), now), kind };
}
export function serviceHoursMessage(status) {
  if (status.open) return '';
  const subject = status.kind === 'delivery' ? 'El delivery' : 'El retiro en local';
  if (!status.valid) return subject + ' no está disponible: el local debe revisar su horario.';
  return subject + ' está fuera de horario.' + (status.nextLabel ? ' Volvemos el ' + status.nextLabel + '.' : ' Consultá el horario del local.');
}
export function serviceHoursText(menu, kind) { return deliveryHoursText(serviceHoursConfig(menu, kind)); }

/**
 * Indicador público del estado del local (calendario de apertura) y, si su estado difiere, del delivery.
 * → { opening: {state:'open'|'closed', text} | null, delivery: {state:'open'|'closed'|'paused', text} | null }
 * Sin calendario, deshabilitado o inválido no hay indicador: nunca se supone «abierto».
 * Se incrusta como script plano en la web: solo usa deliveryHours y serviceHoursConfig.
 */
export function serviceHoursIndicator(menu, now = Date.now()) {
  const stamp = new Date(now).getTime();
  const read = kind => {
    const h = serviceHoursConfig(menu, kind);
    if (!h || h.enabled !== true || !Number.isFinite(stamp)) return null;
    const s = deliveryHours(h, stamp);
    return s.valid && s.enabled ? s : null;
  };
  const local = (iso, zone) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).filter(x => x.type !== 'literal').map(x => [x.type, x.value]));
    return { date: p.year + '-' + p.month + '-' + p.day, clock: p.hour + ':' + p.minute, iso };
  };
  const las = clock => (clock.slice(0, 2) === '01' ? 'la ' : 'las ') + clock;
  const day = (s, iso) => {
    const target = local(iso, s.timeZone), today = local(stamp, s.timeZone).date;
    const diff = Math.round((Date.parse(target.date + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000);
    if (diff === 0) return 'hoy';
    if (diff === 1) return 'mañana';
    const weekday = new Intl.DateTimeFormat('es-AR', { timeZone: s.timeZone, weekday: 'long' }).format(new Date(iso));
    return 'el ' + weekday + (diff >= 7 ? ' ' + Number(target.date.slice(8)) + '/' + Number(target.date.slice(5, 7)) : '');
  };
  const until = s => las(local(s.closesAt, s.timeZone).clock);
  const next = s => s.nextOpening ? day(s, s.nextOpening) + ' a ' + las(local(s.nextOpening, s.timeZone).clock) : '';
  const opening = read('opening'), paused = menu?.delivery?.enabled === false, delivery = paused ? null : read('delivery');
  const result = { opening: null, delivery: null };
  if (opening) result.opening = opening.open
    ? { state: 'open', text: 'Abierto ahora · hasta ' + until(opening) }
    : { state: 'closed', text: opening.nextOpening ? 'Cerrado · abrimos ' + next(opening) : 'Cerrado por ahora' };
  if (paused) result.delivery = { state: 'paused', text: 'Delivery pausado por el local' };
  else if (delivery && !opening) result.delivery = delivery.open
    ? { state: 'open', text: 'Delivery abierto · hasta ' + until(delivery) }
    : { state: 'closed', text: delivery.nextOpening ? 'Delivery cerrado · abre ' + next(delivery) : 'Delivery cerrado por ahora' };
  else if (delivery && opening.open && !delivery.open) result.delivery = { state: 'closed',
    text: delivery.nextOpening && day(delivery, delivery.nextOpening) === 'hoy' ? 'Delivery desde ' + las(local(delivery.nextOpening, delivery.timeZone).clock) : 'Delivery cerrado por hoy' };
  else if (delivery && !opening.open && delivery.open) result.delivery = { state: 'open', text: 'Delivery abierto · hasta ' + until(delivery) };
  else if (delivery && !opening.open && !delivery.open && delivery.nextOpening && delivery.nextOpening !== opening.nextOpening)
    result.delivery = { state: 'closed', text: 'Delivery: abre ' + next(delivery) };
  return result;
}

/** Aviso del checkout fuera de horario: nombra lo que está cerrado (retiro, delivery o ambos). Solo texto. */
export function serviceHoursClosedMessage(menu, source, now = Date.now()) {
  const status = serviceHoursStatus(menu, source, now);
  if (status.open) return '';
  if (!status.valid) return serviceHoursMessage(status);
  const pickup = status.kind === 'delivery' ? serviceHoursStatus(menu, 'pickup', now) : status;
  const delivery = status.kind === 'delivery' ? status : serviceHoursStatus(menu, 'delivery', now);
  const paused = menu?.delivery?.enabled === false;
  if (pickup.open || (delivery.open && !paused)) return serviceHoursMessage(status);
  const opening = serviceHoursIndicator(menu, now).opening;
  const reopen = opening && opening.state === 'closed' && opening.text.indexOf('Cerrado · abrimos ') === 0 ? ' Abrimos ' + opening.text.slice('Cerrado · abrimos '.length) + '.' : ' Consultá el horario del local.';
  return (paused ? 'El retiro en local está fuera de horario y el delivery está pausado por el local.' : 'El retiro en local y el delivery están fuera de horario.') + reopen;
}

export function emptyServiceHours() {
  return { enabled: false, timeZone: 'America/Argentina/Buenos_Aires', weekly: Array.from({ length: 7 }, () => []), exceptions: [] };
}
