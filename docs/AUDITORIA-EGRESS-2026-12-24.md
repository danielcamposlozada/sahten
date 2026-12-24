# Auditoría de egress y carga Supabase — 24/12/2026

**Diagnóstico de solo lectura.** Base de código: `e5d3e5a1f05dac0beca6b30b9aa8e700839ab82d` (0.4.64). No se modificó producción, permisos, planes, datos, estadísticas ni secretos. Las métricas corresponden a una ventana histórica; no demuestran que todos los equipos hayan instalado la versión nueva.

## 1. Restricción de cuota y atribución

La organización del proyecto sahten está en plan Free según el conector de organización. Las cifras aportadas de 12/12 (11,88 GB), 23/12 (6,08/5,5 GB) y próximo reinicio 13/01 fueron referencias iniciales comunicadas por el dueño (el aviso del 23/12 se verificó después, véase abajo); el conector no expone el medidor de facturación, los límites efectivos o fechas por período. No restar 6,08 de 11,88: primero hay que confirmar mismo medidor (egress cached/uncached, incluido o total), proyecto/organización y ventana de facturación. La restricción está corroborada por HTTP 402, no la cuota numérica concreta. Fuentes oficiales: [egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress), [facturación](https://supabase.com/docs/guides/platform/billing-on-supabase), [uso por medidor mediante API autenticada](https://supabase.com/docs/reference/api/v2-get-organization-usage-meter). La autorización de la API requiere organizations:read; el conector devuelve organización pero no el endpoint de uso. No se extraen credenciales ni se intenta eludir restricciones.

**Evidencia autenticada actualizada:** correo de Supabase recibido el 23/12/2026 a las 19:46 ART (22:46 UTC), asunto «Restrictions are applied to your org noamdan». El aviso confirma 6,08 GB de 5,5 GB disponibles para ese período de facturación y recarga de cuota durante el 13/01/2027; el acceso a la base de datos mediante el panel se mantiene, mientras otros servicios quedan restringidos. No identifica un desglose de tráfico por servicio. Se verificó también que la página Usage de la organización en el navegador cloud redirige a iniciar sesión; no existe sesión autenticada disponible ni se extrajeron credenciales. Sigue pendiente consultar el medidor oficial, sin alterar la organización ni molestar al dueño fuera de horario. El aviso del 12/12 sigue siendo una referencia histórica cuyo medidor/período no se cotejó.

### Gateway (últimas 24h disponibles al solicitar la consulta)

Logs de gateway `edge_logs`, agregados por prefijo de ruta. Últimos registros devueltos llegaron hasta la hora 02 UTC del 24/12, primeros a las 06 UTC del 23/12. La falta de registros posteriores no demuestra ausencia de tráfico ni la instalación del hotfix. El recuento de otros logs no es necesariamente aditivo (capas distintas del mismo request).

| Servicio | Solicitudes | 402 | Con content-length | Bytes conocidos |
|---|---:|---:|---:|---:|
| REST | 19.287 | 2.130 | 3.118 | 26.069 |
| Auth | 6.306 | 5.348 | 0 | — |
| Storage | 578 | 348 | 177 | 19.497.267 |
| Realtime HTTP | 1 | 0 | 0 | — |
| Total gateway | 26.172 | 7.826 | 3.295 | 19.523.336 |

No interpretar las sumas de headers como egress total: faltan los tamaños de todas las respuestas grandes principales, y el volumen real depende de compresión, caché y método de medición. Storage GET 200: 123 solicitudes, 19.304.817 bytes de headers conocidos. Un handshake HTTP no mide mensajes ni bytes WebSocket. Otros orígenes de log disponibles: function_edge_logs 2.033, auth_logs 979, function_logs 624, pgbouncer_logs 400, storage_logs 240, postgres_logs 68, auth_audit_logs 39, realtime_logs 19. Estos eventos no equivalen automáticamente a invocaciones facturables.

| Ruta | 200 | 402 |
|---|---:|---:|
| POST /auth/v1/token | 29 | 5.348 |
| GET /auth/v1/user | 905 | — |
| GET /rest/v1/orders | 2.924 | 231 |
| POST /rest/v1/rpc/list_members | 2.161 | 485 |
| POST /rest/v1/rpc/list_audit | 2.158 | 485 |
| GET /rest/v1/projects | 1.087 | 127 |
| POST /rest/v1/rpc/get_ops | 1.077 | — |
| RPC de disponibilidad/horarios/delivery (5 rutas) | ~1.083–1.092 cada una | 122–123 cada una |

Las 5.348 respuestas 402 de token fueron todas `grant_type=refresh_token`, referer `http://tauri.localhost/`, Windows WebView2; un origen de IP por grupo, sin registrar su valor. No fueron intentos de acceso con contraseña ni tráfico atribuible a clientes web. No identifica un equipo físicamente ni una versión instalada. Antes de la restricción los miembros y auditoría aparecían ~240/h cada uno y pedidos ~360/h. El 23/12 desde las 23 UTC el refresh falló 523 veces; el 24 a las 00 UTC 2.053, 01 UTC 1.940 y 02 UTC 832 (parcial). Los pedidos y las consultas de equipo cayeron a cero después de las 00 UTC observadas. El bucle de refresh es **consecuencia observada** de la restricción; no confundir causa con consecuencia.

## 2. PostgreSQL: volumen potencial y tiempo, no egress medido

`pg_stat_statements_info.stats_reset`: 09/12/2026 03:21:51 UTC (no se reinició). Estadística acumulativa hasta la lectura. Consultas normalizadas de PostgREST: cada fila del resultado representa una respuesta agregada JSON, no el número de pedidos incluidos.

| Consulta | calls | mean_exec_time ms | total_exec_time ms |
|---|---:|---:|---:|
| orders SELECT * WHERE store_id, ORDER created_at DESC LIMIT/OFFSET (sin filtro estado/actualización) | 60.947 | 26,20 | 1.596.995,93 |
| list_audit | 44.223 | 17,43 | 770.726,16 |
| list_members | 44.203 | 25,50 | 1.127.263,11 |
| get_project_data | 18.103 | 181,08 | 3.278.170,71 |
| get_ops | 4.872 | 13,87 | 67.588,66 |
| menus.json completo (principal variante) | 1.880 | 6,68 | 12.554,93 |

Lectura agregada de octet_length(JSON::text), sin exportar contenido:

| Relación | filas actuales | bytes JSON texto total | máximo por fila |
|---|---:|---:|---:|
| orders | 83 | 238.448 | 5.321 |
| projects.data | 3 | 2.637.732 | 2.563.390 |
| menus.json | 2 | 38.718 | 36.368 |
| audit_log | 278 | 56.910 | 246 |

Son tamaños **sin compresión, del estado actual, no de cada respuesta histórica**. No multiplicar los máximos por calls y presentar como consumo real. Una transferencia de snapshot grande repetida miles de veces es un candidato prioritario; la cantidad real y caché siguen por confirmar. Los tamaños físicos de tablas son pequeños: projects ~942KB; orders ~377KB; menus ~238KB; audit_log ~123KB. Los scans masivos de tablas pequeñas no indican exceso de disco. `pg_stat_user_tables` indica ampliamente usados índices de orders, audit_log y project_members; 83 pedidos en la lectura.

Performance advisors: 14 FK sin índice (INFO); 6 políticas RLS con evaluación repetida auth (WARN: project_members, stores, menus, orders); 2 políticas permisivas superpuestas SELECT (WARN: menus, stores); 1 índice sin uso (INFO). [Linter oficial](https://supabase.com/docs/guides/database/database-linter). Tratar en una revisión separada con controles RLS y EXPLAIN de solo lectura. No realizar sin justificación DDL ni quitar índices; no son prueba del problema de transferencia.

## 3. Código y prioridades

0.4.64 contiene cooldown compartido por URL ante 402, single-flight de refresh, caché equipo/auditoría, lectura de estados cada 120 s, chequeo de versión antes de snapshot en vista remota y cambios en la recepción de órdenes. Ver [supabase.js](../src/online/supabase.js), [index.js](../src/online/index.js), [ui.js](../src/online/ui.js), [AI_HANDOFF](AI_HANDOFF.md). No atribuir la caída histórica de tráfico a estas mejoras sin evidencia de instalación.

1. Verificar que la sesión persiste durante restricción, se respeta cooldown y no hay retry por render/cliente duplicado; exponer estado y modo local de forma clara. No borrar sesiones ni comprometer pagos.
2. Medir que sincronización periódica compara versión y carga snapshots completos únicamente ante cambios; revisar reapertura/roles, ventas offline pendientes, fotos y duplicados.
3. Pedidos: usar cambios incrementales con solapamiento/cursor y deduplicación por ID; preservar cambios de estado/pago y recuperación tras caída; historial únicamente al abrir o con acción explícita. No omitir pedidos nuevos ni repetir notificación/impresión.
4. Miembros/auditoría: consulta visible o solicitada, caché por usuario/rol/proyecto, invalidación tras mutación. No elevar acceso.
5. Imágenes: verificar Cache-Control/headers reales y catálogo publicado; no eliminar fotos ni mover almacenamiento sin verificar referencias, permisos y publicación.
6. Edge Functions: agrupar por función, método, estado y ruta sin identificadores; medir duración/ejecución por separado y distinguir preflight. Evitar recotización o backend calls redundantes sin tocar reglas de negocio.
7. RLS e índices: mantenimiento separado, limitado por pruebas y evidencia; el volumen de respuesta es un problema distinto del tiempo de consulta.

## 4. Matriz before/after controlada

| Escenario aislado (fixture/staging) | Antes / después registrar | Criterio |
|---|---|---|
| Caja abierta 30 min sin ventas | conteo por ruta, solicitudes de token, estado y versiones | Sin snapshots repetidos ni crecimiento por render; caché equipo |
| Nuevo pedido con socket vivo; duplicado por REST | latencia, número de consultas, sonido/impresión por ID | exactamente un aviso y un ticket si activado |
| Caída de socket + recuperación, cambios de pago y estado | latencia, consultas y estados | sin pérdida ni reimpresión de histórico |
| 402 simulado, dos clientes de misma URL, expiración token | POST refresh, cooldown, estado de sesión | sin tormenta ni pérdida de sesión; recuperación controlada |
| Guardado local y retorno de red | full snapshot/delta, ventas pendientes, cambios de versión | no sobrescribir ni duplicar venta |
| Cambios de proyecto/rol, vista remota | consultas de versión, scope y datos recibidos | no datos del proyecto anterior; ningún acceso indebido |
| Catálogo y fotos con caché fría/caliente | bytes de transferencia de Network, Cache-Control, código HTTP, caché | no retransferencia innecesaria |
| Ventanas 24h equivalentes tras instalación y cuota restablecida | medidores facturación, gateway por ruta/status, pg_stat delta | comparar igual zona/intervalo/uso, anotar cantidad de clientes y operaciones |

No crear pedidos o pagos reales para verificar. No probar 402 con carga de producción. Las señales de REST/Storage gateway son diagnósticas; usar panel de Usage o API oficial autorizada para egress facturado y medición de tamaño en staging para completar atribución. El nuevo período es oportunidad para observar comportamiento normal; registrar hora real de instalación y restauración, antes de comparar.

## 5. Consultas para repetir (solo lectura)

Gateway ClickHouse Logs Explorer / conector logs query, límites de 24h con inicio/fin UTC explícitos:

```sql
SELECT multiIf(startsWith(log_attributes['request.path'],'/auth/'),'Auth',
  startsWith(log_attributes['request.path'],'/rest/'),'REST',
  startsWith(log_attributes['request.path'],'/storage/'),'Storage',
  startsWith(log_attributes['request.path'],'/realtime/'),'Realtime',
  startsWith(log_attributes['request.path'],'/functions/'),'Edge Functions','Other') AS service,
  count(*) AS requests,
  countIf(log_attributes['response.status_code']='402') AS blocked,
  countIf(notEmpty(log_attributes['response.headers.content_length'])) AS sized,
  sum(toUInt64OrZero(log_attributes['response.headers.content_length'])) AS known_bytes
FROM logs WHERE source='edge_logs' GROUP BY service ORDER BY requests DESC
```

Postgres `pg_stat_statements_info.stats_reset`; `pg_stat_statements` agregada por consulta normalizada con calls, rows, mean_exec_time y total_exec_time. No restablecer estadísticas. Para comparar medir deltas. Leer solo agregados de octet_length, no payload ni datos de clientes. El conector de logs limita a ventanas de 24h; no sondeos continuos ni consultas sobre el tráfico de clientes individuales.

**Estado:** auditoría realizada y resultados entregados; no se cambió producción. Verificación pendiente: medidor de Usage, instalación real del 0.4.64 en cada equipo, antes/después en ventanas comparables, egress por producto, hipótesis de tamaño medida en red, validación de recuperación.
