export const USAGE_DAY = 86400000;
export const USAGE_TIERS = [50, 75, 90, 100];
export const metricIds = {
  supabase: ['egress_uncached', 'egress_cached', 'database_size', 'storage_size', 'api_requests', 'api_5xx'],
  cloudflare: ['edge_requests', 'edge_5xx', 'edge_response_bytes'],
};
export function positiveNumber(x) {
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null;
}
export function usageThreshold(value, limit) {
  if (positiveNumber(value) === null || positiveNumber(limit) === null || !limit) return { percent: null, level: null };
  const percent = value / limit * 100;
  if (!Number.isFinite(percent)) return { percent: null, level: null };
  return { percent, level: USAGE_TIERS.filter(n => percent >= n).at(-1) ?? 0 };
}
export function usageProjection(value, window, cycle) {
  const from = Date.parse(window?.start), to = Date.parse(window?.end), cycleFrom = Date.parse(cycle?.start), cycleTo = Date.parse(cycle?.end);
  if (positiveNumber(value) === null || from !== cycleFrom || !(cycleTo >= to) || !(to - from >= 3 * USAGE_DAY)) return null;
  const projected = value * ((cycleTo - from) / (to - from));
  return Number.isFinite(projected) ? { value: Math.round(projected), end: cycle.end, method: 'linear_cycle_to_date' } : null;
}
