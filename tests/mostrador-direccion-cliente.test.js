import { beforeAll, describe, it, expect, vi } from 'vitest';
import { customerSavedAddresses, customerAddressQuery, deliveryFromSavedAddress, exactSuggestionIndex } from '../src/core/customer-delivery.js';
import { buildTestBundle, openApp, loadRawDemo } from './app-harness.js';

beforeAll(() => buildTestBundle(), 120000);

// Datos ficticios: ningún cliente real.
const ana = { id: 'ana', name: 'Ana Prueba', phone: '+5491100000001', address: 'Calle Falsa 456, Olivos', addresses: [
  { id: 'a1', street: 'Calle Falsa', number: '456', floor: '', city: 'Olivos', reference: '', isPrimary: false },
  { id: 'a2', street: 'Av. Ejemplo', number: '1234', floor: '3B', city: 'Vicente López', reference: 'Timbre 3B', isPrimary: true },
] };
const beto = { id: 'beto', name: 'Beto Prueba', phone: '+5491100000002', address: 'Pasaje Demo 77, Florida' };
const ciro = { id: 'ciro', name: 'Ciro Prueba', phone: '+5491100000003' };

describe('direcciones guardadas (funciones puras)', () => {
  it('ordena la principal primero, arma la búsqueda sin piso y descarta repetidas', () => {
    const list = customerSavedAddresses(ana);
    expect(list.map(a => a.query)).toEqual(['Av. Ejemplo 1234, Vicente López', 'Calle Falsa 456, Olivos']);
    expect(list[0]).toMatchObject({ floor: '3B', reference: 'Timbre 3B', isPrimary: true });
    expect(customerSavedAddresses({ ...ana, addresses: [...ana.addresses, { street: 'av. ejemplo', number: '1234', floor: '3B', city: 'Vicente Lopez' }] })).toHaveLength(2);
  });
  it('un cliente cargado a mano usa su texto; sin dirección no hay nada que cargar', () => {
    expect(customerSavedAddresses(beto)).toEqual([{ query: 'Pasaje Demo 77, Florida', label: 'Pasaje Demo 77, Florida', floor: '', reference: '', isPrimary: true }]);
    expect(customerSavedAddresses(ciro)).toEqual([]);
    expect(customerSavedAddresses(null)).toEqual([]);
    expect(customerAddressQuery({ address: '  Calle  Uno 10 ' })).toBe('Calle Uno 10');
  });
  it('los datos de entrega llevan piso y referencia, conservan la nota y quedan sin ubicación hasta validar', () => {
    expect(deliveryFromSavedAddress(customerSavedAddresses(ana)[0], { note: 'Sin cebolla', lat: 1, lng: 2 })).toEqual({ address: 'Av. Ejemplo 1234, Vicente López', addressFloor: '3B', addressApartment: '', deliveryReference: 'Timbre 3B', note: 'Sin cebolla', lat: null, lng: null, zone: null });
  });
  it('toma una sugerencia solo si es la única con la misma altura y la misma calle', () => {
    const one = [{ label: 'Avenida Ejemplo 1234, Vicente López', full: '' }, { label: 'Ejemplo Sur 1234, Munro', full: '' }, { label: 'Avenida Ejemplo 1243, Vicente López', full: '' }];
    expect(exactSuggestionIndex('Av. Ejemplo 1234, Vicente López', one)).toBe(0);
    expect(exactSuggestionIndex('Av. Ejemplo 1234, Vicente López', [...one, { label: 'Avenida Ejemplo 1234, Olivos' }])).toBe(0);
    expect(exactSuggestionIndex('Av. Ejemplo 1234, Vicente López', [...one, { label: 'Avenida Ejemplo 1234, Vicente López', full: 'otro punto' }])).toBe(-1);
    expect(exactSuggestionIndex('Gral. Paz 500, Florida', [{ label: 'General Paz 500, Florida' }])).toBe(0);
    expect(exactSuggestionIndex('Av. Ejemplo 1234', [{ label: 'Av. Ejemplo 12345' }])).toBe(-1);
    expect(exactSuggestionIndex('Calle sin altura, Florida', one)).toBe(-1);
    expect(exactSuggestionIndex('Av. Ejemplo 1234', [])).toBe(-1);
  });
  it('los números del nombre de la calle y la ciudad guardada también tienen que coincidir', () => {
    expect(exactSuggestionIndex('25 de Mayo 300, Florida', [{ label: 'Avenida de Mayo 300, Ramos Mejía' }])).toBe(-1);
    expect(exactSuggestionIndex('25 de Mayo 300, Florida', [{ label: '25 de Mayo 300, Florida' }])).toBe(0);
    expect(exactSuggestionIndex('Diagonal 74 1200', [{ label: 'Diagonal 73 1200' }])).toBe(-1);
    expect(exactSuggestionIndex('Ruta 8 1500', [{ label: 'Ruta 9 1500' }])).toBe(-1);
    expect(exactSuggestionIndex('Calle 5 100', [{ label: 'Calle 6 100' }])).toBe(-1);
    expect(exactSuggestionIndex('Belgrano 1500, Vicente López', [{ label: 'Belgrano 1500, Florida', full: 'Belgrano 1500, Florida, Partido de San Isidro' }])).toBe(-1);
    expect(exactSuggestionIndex('Belgrano 1500, Vicente López', [{ label: 'Belgrano 1500, Florida', full: 'Belgrano 1500, Florida, Partido de Vicente López, Buenos Aires' }])).toBe(0);
  });
});

const wait = ms => new Promise(r => setTimeout(r, ms));
const suggestion = (road, number, city, lat, lon) => ({ display_name: road + ' ' + number + ', ' + city + ', Buenos Aires', lat: String(lat), lon: String(lon), address: { road, house_number: number, city } });
async function page() {
  const { window: w } = await openApp(); loadRawDemo(w);
  w.eval('SAHTEN_CUSTOMERS=' + JSON.stringify([ana, beto, ciro]));
  w.showPanel('mostrador'); w.mostradorAddToCart(w.SAHTEN.state.products[0].id);
  w.SAHTEN.delivery.client.suggest = vi.fn(async q => q.startsWith('Av. Ejemplo')
    ? [suggestion('Avenida Ejemplo', '1234', 'Vicente López', -34.52, -58.48), suggestion('Avenida Ejemplo', '1243', 'Vicente López', -34.521, -58.481)]
    : q.startsWith('Calle Falsa') ? [suggestion('Calle Falsa', '4560', 'Olivos', -34.51, -58.49), suggestion('Calle Falsa', '465', 'Olivos', -34.53, -58.52)]
      : []);
  return w;
}
const pick = (w, query) => {
  const input = w.document.getElementById('most-customer-search'); input.focus(); input.value = query;
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  w.document.querySelector('#most-customer-options [role=option]').click();
};
const delivery = w => w.mostradorDeliveryValue();

describe('Mostrador: al elegir el cliente se carga su dirección', () => {
  it('con delivery carga la principal con piso y referencia y la valida sola si hay una coincidencia exacta', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')");
      pick(w, 'Ana');
      expect(delivery(w)).toMatchObject({ address: 'Av. Ejemplo 1234, Vicente López', addressFloor: '3B', deliveryReference: 'Timbre 3B', lat: null });
      await wait(450);
      expect(w.SAHTEN.delivery.client.suggest).toHaveBeenCalledWith('Av. Ejemplo 1234, Vicente López', expect.anything(), expect.anything());
      expect(delivery(w)).toMatchObject({ lat: -34.52, lng: -58.48, addressFloor: '3B', deliveryReference: 'Timbre 3B' });
      expect(delivery(w).address).toContain('Avenida Ejemplo 1234');
      const chips = [...w.document.querySelectorAll('.most-saved-address')];
      expect(chips.map(b => b.textContent)).toEqual(['Av. Ejemplo 1234, Vicente López · 3B · Principal', 'Calle Falsa 456, Olivos']);
      expect(chips[0].getAttribute('aria-pressed')).toBe('true');
      expect(w.document.querySelector('.most-other-address')).not.toBeNull();
    } finally { w.close(); }
  });
  it('otra dirección guardada sin coincidencia única muestra las sugerencias para elegir a mano', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')"); pick(w, 'Ana'); await wait(450);
      w.document.querySelectorAll('.most-saved-address')[1].click();
      expect(delivery(w)).toMatchObject({ address: 'Calle Falsa 456, Olivos', addressFloor: '', deliveryReference: '', lat: null });
      await wait(450);
      expect(delivery(w).lat).toBeNull();
      expect(w.document.getElementById('most-addr-sugs').style.display).toBe('block');
      expect(w.document.querySelectorAll('#most-addr-sugs [onmousedown]')).toHaveLength(2);
      w.document.querySelector('.most-other-address').click();
      expect(delivery(w)).toBeNull(); expect(w.document.getElementById('most-addr-input').value).toBe('');
    } finally { w.close(); }
  });
  it('cambiar de cliente reemplaza la dirección cargada; Consumidor Final la borra; la nota del pedido se conserva', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')"); pick(w, 'Ana');
      w.eval("_mostDeliveryField('note','Sin cebolla')");
      pick(w, 'Beto');
      expect(delivery(w)).toMatchObject({ address: 'Pasaje Demo 77, Florida', addressFloor: '', deliveryReference: '', note: 'Sin cebolla' });
      w.document.querySelector('[aria-label="Usar Consumidor Final"]').click();
      expect(delivery(w)).toMatchObject({ address: '', note: 'Sin cebolla', lat: null });
      expect(w.document.getElementById('most-addr-input').value).toBe('');
      pick(w, 'Ciro');
      expect(delivery(w).address).toBe('');
      expect(w.document.querySelector('.most-saved-addresses')).toBeNull();
    } finally { w.close(); }
  });
  it('una dirección escrita a mano no se pisa: las guardadas quedan como opción', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')");
      const addr = w.document.getElementById('most-addr-input'); addr.value = 'Otra Calle 99'; addr.dispatchEvent(new w.Event('input', { bubbles: true }));
      pick(w, 'Ana');
      expect(delivery(w).address).toBe('Otra Calle 99');
      expect([...w.document.querySelectorAll('.most-saved-address')].map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
      expect(w.document.querySelector('.most-other-address')).toBeNull();
    } finally { w.close(); }
  });
  it('elegido en retiro, se carga al pasar a delivery; al volver a retiro se borra', async () => {
    const w = await page(); try {
      pick(w, 'Ana');
      expect(delivery(w)).toBeNull();
      w.eval("mostradorSetOrderType('delivery')");
      expect(delivery(w).address).toBe('Av. Ejemplo 1234, Vicente López');
      await wait(450); expect(delivery(w).lat).toBe(-34.52);
      w.eval("mostradorSetOrderType('retiro')");
      expect(delivery(w)).toBeNull();
      w.eval("mostradorSetOrderType('delivery')");
      expect(delivery(w).address).toBe('Av. Ejemplo 1234, Vicente López');
      w.eval("_mostDeliveryField('note','Sin cebolla')");
      w.eval("mostradorSetOrderType('retiro')");
      expect(delivery(w)).toMatchObject({ address: '', note: 'Sin cebolla' });
      w.eval("mostradorSetOrderType('delivery')");
      expect(delivery(w)).toMatchObject({ address: 'Av. Ejemplo 1234, Vicente López', addressFloor: '3B', note: 'Sin cebolla' });
    } finally { w.close(); }
  });
  it('un cliente nuevo creado con dirección la carga en el delivery', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')");
      w.mostQuickAddClient({ name: 'Dora Prueba' });
      w.document.getElementById('qc-addr').value = 'Calle Nueva 321, Florida';
      w.mostQuickAddClientSave();
      expect(delivery(w)).toMatchObject({ address: 'Calle Nueva 321, Florida', lat: null });
    } finally { w.close(); }
  });
  it('la dirección del cliente corregida a mano igual se borra al cambiar de cliente, con su piso y referencia', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')"); pick(w, 'Ana');
      const addr = w.document.getElementById('most-addr-input'); addr.value = 'Av. Ejemplo 1234 bis'; addr.dispatchEvent(new w.Event('input', { bubbles: true }));
      expect(delivery(w)).toMatchObject({ address: 'Av. Ejemplo 1234 bis', addressFloor: '3B' });
      expect([...w.document.querySelectorAll('.most-saved-address')].map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
      pick(w, 'Beto');
      expect(delivery(w)).toMatchObject({ address: 'Pasaje Demo 77, Florida', addressFloor: '', deliveryReference: '' });
    } finally { w.close(); }
  });
  it('con teclado, después de elegir el cliente el foco pasa a la dirección', async () => {
    const w = await page(); try {
      w.eval("mostradorSetOrderType('delivery')");
      const input = w.document.getElementById('most-customer-search'); input.focus(); input.value = 'Ana'; input.dispatchEvent(new w.Event('input', { bubbles: true }));
      const key = k => w.document.getElementById('most-customer-search').dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      key('ArrowDown'); key('Enter');
      expect(w.eval('mostradorActiveCustomerId')).toBe('ana');
      expect(w.document.activeElement.id).toBe('most-addr-input');
    } finally { w.close(); }
  });
});
