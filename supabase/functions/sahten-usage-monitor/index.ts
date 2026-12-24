import { usageMonitorHandler } from '../../../src/usage-monitor/server.js';
const env=(name:string)=>Deno.env.get(name);
const ref=env('USAGE_MONITOR_PROJECT_REF');
const url=env('SUPABASE_URL');
const configuredRef=url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co(?:\/)?$/)?.[1];
Deno.serve(usageMonitorHandler({
  enabled:env('USAGE_MONITOR_ENABLED')==='true' && (!configuredRef || ref===configuredRef),
  url,
  serviceKey:env('SUPABASE_SERVICE_ROLE_KEY'),
  anonKey:env('SUPABASE_ANON_KEY'),
  projectId:env('USAGE_MONITOR_PROJECT_ID'),
  projectRef:/^[a-z0-9]{20}$/.test(ref??'')?ref:null,
  orgSlug:env('USAGE_MONITOR_ORG_SLUG'),
  managementToken:env('USAGE_MONITOR_SB_TOKEN'),
  includeOrganization:env('USAGE_MONITOR_SHARE_ORG_TOTALS')==='true',
  includeLogs:env('USAGE_MONITOR_SB_LOG_COUNTS')==='true',
  cloudflareZone:env('USAGE_MONITOR_CF_ZONE'),
  cloudflareHost:env('USAGE_MONITOR_CF_HOST'),
  cloudflareToken:env('USAGE_MONITOR_CF_TOKEN'),
}));
