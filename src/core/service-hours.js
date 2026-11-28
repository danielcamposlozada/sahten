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

/** Partes de fecha y hora de un instante en la zona del calendario. */
export function serviceHoursClockParts(iso, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).filter(x => x.type !== 'literal').map(x => [x.type, x.value]));
  return { date: p.year + '-' + p.month + '-' + p.day, clock: p.hour + ':' + p.minute };
}
/** «las 18:00» o «la 01:00», en 24 h. */
export function serviceHoursAt(status, iso) {
  const clock = serviceHoursClockParts(iso, status.timeZone).clock;
  return (clock.slice(0, 2) === '01' ? 'la ' : 'las ') + clock;
}
/** «hoy a las 18:00», «mañana a las 12:00», «el lunes a las 12:00»; a 7 días o más agrega la fecha («el viernes 11/12 …»). */
export function serviceHoursWhen(status, iso) {
  const target = serviceHoursClockParts(iso, status.timeZone).date, today = serviceHoursClockParts(status.checkedAt, status.timeZone).date;
  const diff = Math.round((Date.parse(target + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000);
  const word = diff === 0 ? 'hoy' : diff === 1 ? 'mañana'
    : 'el ' + new Intl.DateTimeFormat('es-AR', { timeZone: status.timeZone, weekday: 'long' }).format(new Date(iso)) + (diff >= 7 ? ' ' + Number(target.slice(8)) + '/' + Number(target.slice(5, 7)) : '');
  return word + ' a ' + serviceHoursAt(status, iso);
}

/**
 * Indicador público del estado del local (calendario de apertura) y, si difiere, del delivery.
 * → { opening: {state:'open'|'closed', text} | null, delivery: {state:'open'|'closed'|'paused', text} | null }
 * Sin calendario, deshabilitado o inválido no hay indicador: nunca se supone «abierto».
 * Se incrusta como script plano en la web: solo usa deliveryHours, serviceHoursConfig y los ayudantes de arriba.
 */
export function serviceHoursIndicator(menu, now = Date.now()) {
  const stamp = new Date(now).getTime();
  const read = kind => {
    const h = serviceHoursConfig(menu, kind);
    if (!h || h.enabled !== true || !Number.isFinite(stamp)) return null;
    const s = deliveryHours(h, stamp);
    return s.valid && s.enabled ? s : null;
  };
  const until = s => serviceHoursAt(s, s.closesAt), next = s => serviceHoursWhen(s, s.nextOpening);
  const opening = read('opening'), paused = menu?.delivery?.enabled === false, delivery = paused ? null : read('delivery');
  const result = { opening: null, delivery: null };
  if (opening) result.opening = opening.open
    ? { state: 'open', text: 'Abierto ahora · hasta ' + until(opening) }
    : { state: 'closed', text: opening.nextOpening ? 'Cerrado · abrimos ' + next(opening) : 'Cerrado por ahora' };
  if (paused) result.delivery = { state: 'paused', text: 'Delivery pausado por el local' };
  else if (delivery && delivery.open) {
    if (!opening || !opening.open) result.delivery = { state: 'open', text: 'Delivery abierto · hasta ' + until(delivery) };
    // Ambos abiertos: solo se avisa si el delivery termina antes que el local.
    else if (Date.parse(delivery.closesAt) < Date.parse(opening.closesAt)) result.delivery = { state: 'open', text: 'Delivery hasta ' + until(delivery) };
  } else if (delivery) {
    if (opening && !opening.open && delivery.nextOpening === opening.nextOpening) return result;
    if (!delivery.nextOpening) result.delivery = { state: 'closed', text: opening && opening.open ? 'Delivery cerrado por hoy' : 'Delivery cerrado por ahora' };
    else if (opening && opening.open && next(delivery).indexOf('hoy ') !== 0) result.delivery = { state: 'closed', text: 'Delivery cerrado por hoy' };
    else result.delivery = { state: 'closed', text: 'Delivery cerrado · abre ' + next(delivery) };
  }
  return result;
}

/** Aviso público de un servicio fuera de horario, con la vuelta en el mismo formato que el indicador. */
export function serviceHoursNotice(status) {
  if (status.open) return '';
  if (!status.valid || !status.checkedAt) return serviceHoursMessage(status);
  const subject = status.kind === 'delivery' ? 'El delivery' : 'El retiro en local';
  return subject + ' está fuera de horario.' + (status.nextOpening ? ' Vuelve ' + serviceHoursWhen(status, status.nextOpening) + '.' : ' Consultá el horario del local.');
}

/** Aviso del checkout fuera de horario: nombra lo que está cerrado y cuándo vuelve cada servicio. Solo texto. */
export function serviceHoursClosedMessage(menu, source, now = Date.now()) {
  const status = serviceHoursStatus(menu, source, now);
  if (status.open) return '';
  const pickup = status.kind === 'delivery' ? serviceHoursStatus(menu, 'pickup', now) : status;
  const delivery = status.kind === 'delivery' ? status : serviceHoursStatus(menu, 'delivery', now);
  const paused = menu?.delivery?.enabled === false;
  if (pickup.open || (delivery.open && !paused)) return serviceHoursNotice(status);
  const timed = s => s.valid && !!s.checkedAt;
  if (!paused && timed(pickup) && timed(delivery)) {
    const head = 'El retiro en local y el delivery están fuera de horario.';
    if (pickup.nextOpening === delivery.nextOpening) return head + (pickup.nextOpening ? ' Abrimos ' + serviceHoursWhen(pickup, pickup.nextOpening) + '.' : ' Consultá el horario del local.');
    return head + ' ' + [['Retiro', pickup], ['Delivery', delivery]].filter(x => x[1].nextOpening)
      .sort((a, b) => Date.parse(a[1].nextOpening) - Date.parse(b[1].nextOpening))
      .map(x => x[0] + ': ' + serviceHoursWhen(x[1], x[1].nextOpening) + '.').join(' ');
  }
  // Cada servicio con su propio estado: pausa, horario inválido o fuera de horario.
  return serviceHoursNotice(pickup) + ' ' + (paused ? 'El delivery está pausado por el local.' : serviceHoursNotice(delivery));
}

export function emptyServiceHours() {
  return { enabled: false, timeZone: 'America/Argentina/Buenos_Aires', weekly: Array.from({ length: 7 }, () => []), exceptions: [] };
}
