// A rollback must target only the deployment created in THIS workflow.
// Documented wrangler-action@v3 output: pages-deployment-id.
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function verifiedRollbackTarget(source,published,canonical){
 if(![source,published,canonical].every(v=>typeof v==='string'&&uuid.test(v)))throw Error('No se pudo identificar cada deployment Pages; no se ejecuta rollback automático.');
 if(source===published)throw Error('El deployment publicado no es nuevo; no se ejecuta rollback automático.');
 if(canonical!==published)throw Error('Cambió producción desde esta publicación; no se revierte un deployment ajeno.');
 return source;
}
