# Contingencia V6 — estimación temporal de envío

Publicación autorizada 23/12/2026 (ART), Cloudflare Pages canonical **fe549947-bdd1-4370-800d-9ccd8d184ff0**. Base inmediata V5 **386c5f83-9a65-4acb-bc7a-005917546794**. El paquete normal permanece en PR190 (no mezclar ni desplegar).

## Reproducir sin acceso a Supabase
1. Usar el respaldo autorizado V5 exacto en esta carpeta como staged-v5/ (71 archivos incluyendo _redirects). Verificar SHA256 de pedir/index.html: 604c02976e0f849b476d1aefe024cd6c6e69723676fa92f4d63747bd7b7f9a6f. El archivo contingency.js de este PR tiene el mismo contenido ya inyectado.
2. El JSON delivery-public-20261223.json es exclusivamente configuración pública verificada en lectura SQL de gestión el 23/12. Revisión 87f46964-d9c3-48a2-93b3-b9e5f1830f0a; mínimos Z3 y Z4 $19.000. No incluye secretos ni datos de clientes.
3. Ejecutar python delivery-estimate-patch.py. Genera staged-v6/ y contingency-v6.js. Solo cambia pedir/index.html; menu.json, fotos, demás HTML y redirecciones permanecen byte idénticos. SHA256 esperado: 6995fc5d1e4b0dc166d8d1c34309ad35f3993830094c71fe00268348c4128e9a, asset hash f83f4ddfe530bcad99715b7db7ddd0ef.
4. Desde esta carpeta y tras npm ci raíz, node test-delivery-estimate.mjs. Buscar/seleccionar resultado exacto de calle y altura; usa Georef existente y su respaldo si falla. El motor V2 existente usa solo contingencia radial marcada como estimada, no ruta autorizada ni costo definitivo. Fuera zona, horaria, mínimos o ambigüedad permite consulta sin inventar cifra. Costo y vuelto estimados solo si cálculo válido. No calls Supabase, insert ni Mercado Pago.
5. Pruebas verificadas: JSDOM límites de 7 radios, mínimos ambos $19k, 4 beneficios, zona pausada/fuera cobertura, búsqueda ambigua y edición, retiro/horario, fallo geocoder/vuelto; Chromium 14/14 rutas HTTP200 locales sin Supabase, móvil 412 y escritorio 1280 con consulta Georef interceptada, mensaje de prueba no enviado. GET producción 19/19 archivos/rutas byte exactos, /delivery/ HTTP301 conservado. La API real de Georef no se verificó con una dirección privada; el flujo utiliza búsqueda existente y autoridad local para confirmar.

## Rollback / próxima publicación
- Backup V5/V6 en Library: libfile_2e4f71d6ed008191b094d01c4f9df40c, SHA256 e6ba0739390750e2543e33359cb7c064618161a4308c5df5c0057b9abb3e8b15.
- Si hay problema específico, revertir a V5 solo si el canonical actual sigue siendo exactamente V6. Si hay otro despliegue posterior, detenerse y reconciliar; no revertir cambios ajenos. Mantener modo WhatsApp temporal hasta que API y Storage se recuperen, y verificar la fuente vigente antes de normal.
- No aplicar migraciones, no reactivar Mercado Pago ni normal por fecha sola. Ningún cambio de productos/precios, ni pedidos/cobros/BD. La pausa Kibbe se conserva hasta medianoche ART por código existente.
