// Producción de origen del deploy de sahten.online.
// Antes, el deploy fijaba a mano el id del deployment vigente (SOURCE_DEPLOYMENT_ID / PINNED_URL) y cada
// publicación dejaba ese pin viejo: la siguiente fallaba en «Exigir misma producción de origen» hasta mergear
// un PR con el pin nuevo. Ahora el workflow lee el canonical_deployment de Cloudflare antes de armar el paquete
// y el job de deploy sigue exigiendo que no haya cambiado entre el armado y la publicación.
// Sin dependencias: lo usan el workflow (node --input-type=module) y el armado.

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const URL_OF = id => 'https://' + id.slice(0, 8) + '.sahten-menu.pages.dev';

/** Valida la respuesta de GET /accounts/:id/pages/projects/sahten-menu y devuelve la producción de origen. */
export function productionSourceFromProject(project) {
  const deployment = project?.result?.canonical_deployment;
  const id = deployment?.id;
  if (project?.success !== true || !deployment) throw new Error('Cloudflare no devolvió el deployment vigente');
  if (!ID.test(id || '')) throw new Error('Id de deployment vigente inválido');
  if (deployment.environment !== 'production') throw new Error('El deployment vigente no es de producción');
  if (deployment.latest_stage && deployment.latest_stage.status !== 'success') throw new Error('El deployment vigente no terminó bien');
  const branch = deployment.deployment_trigger?.metadata?.branch;
  if (branch !== 'main') throw new Error('El deployment vigente no salió de main (' + (branch || 'sin rama') + ')');
  const url = URL_OF(id);
  if (deployment.url && deployment.url.replace(/\/$/, '') !== url) throw new Error('La URL del deployment vigente no coincide con su id');
  return { id, url };
}

/** Lee la producción de origen que dejó el workflow en el entorno. Sin valores, el armado no sigue. */
export function productionSourceFromEnv(env = process.env) {
  const id = env.SAHTEN_SOURCE_DEPLOYMENT_ID || '';
  if (!ID.test(id)) throw new Error('Falta SAHTEN_SOURCE_DEPLOYMENT_ID (el workflow lo lee de Cloudflare antes de armar)');
  const url = env.SAHTEN_SOURCE_URL || URL_OF(id);
  if (url !== URL_OF(id)) throw new Error('SAHTEN_SOURCE_URL no coincide con el id de deployment');
  return { id, url };
}
