// Producción de origen del deploy: se lee de Cloudflare en vez de fijarse a mano en el código.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { productionSourceFromProject, productionSourceFromEnv } from '../scripts/deploy/production-source.mjs';

const ID = '2e0eb441-da75-42f2-a496-5366429cb848';
// Forma real de GET /accounts/:id/pages/projects/sahten-menu (campos usados), consultada el 09/12/2026.
const project = (over = {}) => ({
  success: true,
  result: { canonical_deployment: {
    id: ID, short_id: '2e0eb441', environment: 'production', url: 'https://2e0eb441.sahten-menu.pages.dev',
    latest_stage: { name: 'deploy', status: 'success' },
    deployment_trigger: { type: 'ad_hoc', metadata: { branch: 'main' } }, ...over,
  } },
});

describe('producción de origen desde Cloudflare', () => {
  it('devuelve el id y la URL del deployment vigente', () => {
    expect(productionSourceFromProject(project())).toEqual({ id: ID, url: 'https://2e0eb441.sahten-menu.pages.dev' });
  });
  it('rechaza (controles positivos) respuestas que no sirven de origen', () => {
    expect(() => productionSourceFromProject({ success: false })).toThrow(/no devolvió/);
    expect(() => productionSourceFromProject(project({ id: 'abc' }))).toThrow(/inválido/);
    expect(() => productionSourceFromProject(project({ environment: 'preview' }))).toThrow(/producción/);
    expect(() => productionSourceFromProject(project({ deployment_trigger: { metadata: { branch: 'feat/x' } } }))).toThrow(/main/);
    expect(() => productionSourceFromProject(project({ latest_stage: { status: 'failure' } }))).toThrow(/terminó bien/);
    expect(() => productionSourceFromProject(project({ url: 'https://evil.example.com' }))).toThrow(/URL/);
  });
});

describe('producción de origen en el armado', () => {
  it('toma el id del entorno y arma la URL fija del deployment', () => {
    expect(productionSourceFromEnv({ SAHTEN_SOURCE_DEPLOYMENT_ID: ID })).toEqual({ id: ID, url: 'https://2e0eb441.sahten-menu.pages.dev' });
  });
  it('sin id o con una URL que no corresponde, no arma (controles positivos)', () => {
    expect(() => productionSourceFromEnv({})).toThrow(/SAHTEN_SOURCE_DEPLOYMENT_ID/);
    expect(() => productionSourceFromEnv({ SAHTEN_SOURCE_DEPLOYMENT_ID: ID, SAHTEN_SOURCE_URL: 'https://sahten.online' })).toThrow(/no coincide/);
  });
});

describe('sin pin escrito a mano', () => {
  const deploy = fs.readFileSync('scripts/deploy/sahten-safe-promo-checkout.mjs', 'utf8');
  const workflow = fs.readFileSync('.github/workflows/sahten-promo-checkout.yml', 'utf8');
  it('el armado no tiene un id de deployment fijo', () => {
    expect(deploy).not.toMatch(/SOURCE_DEPLOYMENT_ID\s*=\s*'[0-9a-f-]{36}'/);
    expect(deploy).toContain('productionSourceFromEnv()');
  });
  it('el workflow lee la producción antes de armar y compara con ella, no con un id fijo', () => {
    const read = workflow.indexOf('Leer la producción de origen en Cloudflare');
    const build = workflow.indexOf('run: node scripts/deploy/sahten-safe-promo-checkout.mjs');
    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(build);
    expect(workflow).toContain('assert.equal(r.sourceDeploymentId,process.env.SAHTEN_SOURCE_DEPLOYMENT_ID)');
    expect(workflow).not.toMatch(/assert\.equal\(r\.sourceDeploymentId,'[0-9a-f-]{36}'\)/);
    // El job de deploy sigue exigiendo que la producción no haya cambiado entre el armado y la publicación.
    expect(workflow).toContain('Exigir misma producción de origen y token oficial');
  });
});
