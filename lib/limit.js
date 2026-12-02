// Simple per-IP limit (in-memory; fine for a demo, use Redis for production)
const hits = new Map();
export function limited(ip, max = 20) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > max;
}
