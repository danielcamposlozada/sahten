// Asistente de configuración inicial: «Atrás» y «Omitir» fallaban con `ReferenceError: si is not defined` porque sus
// `onclick` usaban la variable local `si` de la IIFE de sahten-setup.js (decisión del dueño, 28/11/2026: «Sí, arreglalo»).
// Arreglo mínimo: el índice del paso va escrito en el botón al dibujarlo. Pasos, textos y lo que guarda cada uno, sin cambios.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildTestBundle, openApp } from './app-harness.js';
import { createMemoryAdapter } from '../src/project/adapters/memory.js';

beforeAll(async () => { await buildTestBundle(); }, 120000);

async function wizard() {
  const a = await openApp();
  const w = a.window, d = w.document;
  Object.assign(w.SAHTEN.project.adapter, createMemoryAdapter({ files: {} }));
  const errs = [];
  w.addEventListener('error', e => errs.push(String(e.message || e.error)));
  w.SAHTEN.project.adapter.queueSaveAs('Nueva.sahten');
  await w.SAHTEN.project.newProject('Nueva');
  const step = () => d.querySelector('#sw-ov .sw-step')?.textContent;
  const btn = t => Array.from(d.querySelectorAll('#sw-ov .sw-foot button')).find(b => b.textContent.trim() === t);
  const click = t => { const b = btn(t); expect(b, t).toBeTruthy(); b.click(); };
  return { w, d, errs, step, btn, click };
}

describe('asistente de configuración: Atrás y Omitir', () => {
  it('«Omitir» avanza un paso sin la validación de «Siguiente» y sin aplicar nada al proyecto', async () => {
    const { w, d, errs, step, click } = await wizard();
    expect(step()).toBe('Paso 1 de 11');
    w.eval("swSet('name','')");
    const before = JSON.stringify(w.SAHTEN_PROJECT);
    click('Siguiente');                                   // sin nombre, «Siguiente» no avanza (sin cambios)
    expect(step()).toBe('Paso 1 de 11');
    click('Omitir');
    expect(errs).toEqual([]);
    expect(step()).toBe('Paso 2 de 11');
    expect(JSON.stringify(w.SAHTEN_PROJECT)).toBe(before);   // nada se guarda hasta «Crear proyecto»
    expect(d.getElementById('sw-ov')).toBeTruthy();
    w.close();
  }, 60000);

  it('«Atrás» vuelve un paso y conserva lo cargado; en el último paso no hay «Omitir»', async () => {
    const { w, d, errs, step, btn, click } = await wizard();
    expect(btn('Atrás')).toBeUndefined();                // el primer paso no tiene «Atrás»
    const name = d.querySelector('#sw-ov .sw-in');
    name.value = 'La Esquina'; name.dispatchEvent(new w.Event('input', { bubbles: true }));
    click('Siguiente'); expect(step()).toBe('Paso 2 de 11');
    click('Atrás');
    expect(errs).toEqual([]);
    expect(step()).toBe('Paso 1 de 11');
    expect(d.querySelector('#sw-ov .sw-in').value).toBe('La Esquina');
    w.eval('swGo(10)');
    expect(step()).toBe('Paso 11 de 11');
    expect(btn('Omitir')).toBeUndefined();
    click('Atrás');
    expect(step()).toBe('Paso 10 de 11');
    click('Omitir');                                      // del penúltimo al resumen
    expect(step()).toBe('Paso 11 de 11');
    expect(errs).toEqual([]);
    expect(d.querySelector('#sw-ov .sw-sum').textContent).toContain('La Esquina');
    w.close();
  }, 60000);
});
