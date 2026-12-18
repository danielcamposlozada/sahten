// Direcciones guardadas de un cliente para el delivery del Mostrador.
// Funciones puras: no consultan servicios ni guardan nada. La ubicación y el envío
// siempre se validan después con el buscador de direcciones, como una dirección escrita a mano.
const clean = (value, max = 200) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const fold = value => clean(value, 400).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Texto para buscar la dirección: calle, altura y ciudad, sin piso ni referencia. */
export function customerAddressQuery(a = {}) {
  const structured = [clean(a.street) && [clean(a.street), clean(a.number)].filter(Boolean).join(' '), clean(a.city)].filter(Boolean).join(', ');
  return structured || clean(a.address, 300);
}

/**
 * Direcciones del cliente con la principal primero, sin repetidas.
 * Los clientes cargados a mano tienen solo `address` (texto); los importados, `addresses`.
 */
export function customerSavedAddresses(customer) {
  if (!customer) return [];
  const list = Array.isArray(customer.addresses) ? customer.addresses : [];
  const rows = list.map(a => ({
    query: customerAddressQuery(a),
    label: customerAddressQuery(a),
    floor: clean(a.floor, 30),
    reference: clean(a.reference, 200),
    isPrimary: !!a.isPrimary,
  })).filter(a => a.query);
  if (!rows.length && clean(customer.address)) rows.push({ query: clean(customer.address, 300), label: clean(customer.address, 300), floor: '', reference: '', isPrimary: true });
  rows.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  const seen = new Set();
  return rows.filter(a => { const k = fold(a.query) + '|' + fold(a.floor); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Datos de entrega que se cargan al elegir una dirección guardada (sin ubicación: falta validarla). */
export function deliveryFromSavedAddress(saved, previous = {}) {
  return {
    address: saved.query,
    addressFloor: saved.floor || '',
    addressApartment: '',
    deliveryReference: saved.reference || '',
    note: previous?.note || '',
    lat: null, lng: null, zone: null,
  };
}

const STOP = /^(av|avda|avenida|gral|general|calle|pje|pasaje|dr|doctor|cnel|coronel|pres|presidente|de|del|la|el|los|las)$/;
const firstPart = query => String(query || '').split(',')[0];
const houseNumber = query => (firstPart(query).match(/\b(\d{1,5})\b(?!.*\b\d{1,5}\b)/) || [])[1] || '';
// Palabras del nombre de la calle sin la altura: los números del nombre («25 de Mayo», «Ruta 8») cuentan.
const streetWords = query => {
  const first = firstPart(query), number = houseNumber(query);
  const cut = number ? first.slice(0, first.lastIndexOf(number)) : first;
  return fold(cut).split(/[^a-z0-9ñ]+/).filter(w => w && !STOP.test(w) && (w.length > 2 || /^\d+$/.test(w)));
};
const cityWords = query => String(query || '').split(',').slice(1).join(' ').split(/\s+/).map(fold).map(w => w.replace(/[^a-z0-9ñ]/g, '')).filter(w => w.length > 2 && !STOP.test(w));

/**
 * Índice de la única sugerencia con la misma calle, la misma altura y, si la dirección guardada
 * tiene ciudad, esa ciudad. Con ninguna o más de una, -1: la persona elige de la lista.
 */
export function exactSuggestionIndex(query, suggestions = []) {
  const number = houseNumber(query), street = streetWords(query).join(' '), city = cityWords(query);
  if (!number || !street) return -1;
  const matches = suggestions.map((s, i) => {
    const first = firstPart(s.label || s.full), text = fold([s.label, s.full].filter(Boolean).join(' '));
    return houseNumber(first) === number && streetWords(first).join(' ') === street && city.every(w => text.includes(w)) ? i : -1;
  }).filter(i => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}
