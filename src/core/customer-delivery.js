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

const streetWords = query => fold(String(query).split(',')[0]).replace(/\d+/g, ' ')
  .replace(/\b(av|avda|avenida|gral|general|calle|pje|pasaje|dr|doctor|cnel|coronel|pres|presidente|de|del|la|el|los|las)\b\.?/g, ' ')
  .split(/[^a-z0-9ñ]+/).filter(w => w.length > 2);
const houseNumber = query => (String(query).split(',')[0].match(/\b(\d{1,5})\b(?!.*\b\d{1,5}\b)/) || [])[1] || '';

/**
 * Índice de la única sugerencia con la misma calle y la misma altura que la dirección guardada.
 * Con ninguna o más de una, -1: la persona elige de la lista.
 */
export function exactSuggestionIndex(query, suggestions = []) {
  const number = houseNumber(query), street = streetWords(query).join(' ');
  if (!number || !street) return -1;
  const matches = suggestions.map((s, i) => {
    const first = String(s.label || s.full || '').split(',')[0];
    return houseNumber(first) === number && streetWords(first).join(' ') === street ? i : -1;
  }).filter(i => i >= 0);
  return matches.length === 1 ? matches[0] : -1;
}
