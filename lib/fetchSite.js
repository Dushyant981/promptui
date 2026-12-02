import dns from 'node:dns/promises';
import net from 'node:net';

// Reads a public web page and extracts structural signals. Includes basic SSRF protection (no private/internal addresses).
function isPrivate(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const x = ip.toLowerCase();
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:');
}

async function assertPublic(url) {
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('only http(s) URLs are allowed');
  const addrs = await dns.lookup(url.hostname, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('that address is not allowed');
}

export async function fetchPage(raw) {
  let url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'PromptUI-Blueprint/1.0', accept: 'text/html' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url); continue; }
    if (!res.ok) throw new Error(`site returned ${res.status}`);
    if (!(res.headers.get('content-type') || '').includes('html')) throw new Error('not an HTML page');
    return { url: url.href, html: (await res.text()).slice(0, 400000) };
  }
  throw new Error('too many redirects');
}

const text = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&amp;/g, ' ').replace(/\s+/g, ' ').trim();
const uniq = (a) => [...new Set(a.filter((x) => x && x.length < 80))];
const all = (html, re) => [...html.matchAll(re)].map((m) => text(m[1]));

export function extractSignals({ url, html }) {
  const title = text((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
  const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || [])[1] || '';
  const nav = uniq((html.match(/<nav[\s\S]*?<\/nav>/gi) || []).flatMap((n) => all(n, /<a[^>]*>([\s\S]*?)<\/a>/gi))).slice(0, 15);
  const hints = [
    /\/_next\//.test(html) && 'Next.js', /react/i.test(html) && 'React', /vue/i.test(html) && 'Vue', /tailwind/i.test(html) && 'Tailwind CSS', /bootstrap/i.test(html) && 'Bootstrap',
  ].filter(Boolean);
  return [
    `URL: ${url}`, `Title: ${title}`, `Meta description: ${desc.slice(0, 200)}`,
    `Headings: ${uniq(all(html, /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi)).slice(0, 18).join(' | ')}`,
    `Navigation: ${nav.join(' | ')}`,
    `Buttons/CTAs: ${uniq(all(html, /<button[^>]*>([\s\S]*?)<\/button>/gi)).slice(0, 10).join(' | ')}`,
    `Counts: ${(html.match(/<img/gi) || []).length} images, ${(html.match(/<form/gi) || []).length} forms, ${(html.match(/<section/gi) || []).length} sections`,
    `Responsive meta viewport: ${/name=["']viewport["']/i.test(html) ? 'yes' : 'no'}`,
    `Tech hints: ${hints.join(', ') || 'none detected'}`,
  ].join('\n').slice(0, 3500);
}
