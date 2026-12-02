import { callLLM, parseJson } from '../../../lib/llm';
import { LIBRARY } from '../../../lib/schema';
import { fetchPage, extractSignals } from '../../../lib/fetchSite';
import { limited } from '../../../lib/limit';

export const maxDuration = 60;

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v, n = 300) => String(v ?? '').slice(0, n);

// Never trust model output: clamp sizes, validate colors, and compute "inLibrary" ourselves.
function normalize(b = {}) {
  return {
    summary: str(b.summary, 500),
    audience: str(b.audience, 300),
    pages: arr(b.pages).slice(0, 8).map((p) => ({ name: str(p?.name, 60), purpose: str(p?.purpose, 200), sections: arr(p?.sections).slice(0, 8).map((s) => str(s, 80)) })),
    components: arr(b.components).slice(0, 16).map((c) => ({ name: str(c?.name, 40), usedOn: str(Array.isArray(c?.usedOn) ? c.usedOn.join(', ') : c?.usedOn, 120), inLibrary: c?.name in LIBRARY })),
    designTokens: {
      colors: arr(b.designTokens?.colors).filter((c) => /^#[0-9a-f]{6}$/i.test(c?.hex)).slice(0, 8).map((c) => ({ name: str(c.name, 30), hex: c.hex })),
      typography: str(b.designTokens?.typography, 200),
      spacing: str(b.designTokens?.spacing, 200),
    },
    buildOrder: arr(b.buildOrder).slice(0, 8).map((s) => ({ task: str(s?.task, 120), why: str(s?.why, 200) })),
    risks: arr(b.risks).slice(0, 6).map((r) => str(r, 200)),
  };
}

export async function POST(req) {
  if (limited(req.headers.get('x-forwarded-for') || 'local', 10)) return Response.json({ error: 'Limit reached: 10 blueprints per hour.' }, { status: 429 });
  const { input = '' } = await req.json().catch(() => ({}));
  const query = String(input).trim().slice(0, 300);
  if (!query) return Response.json({ error: 'Enter a website URL or describe the site.' }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e) => controller.enqueue(enc.encode(JSON.stringify(e) + '\n'));
      const usage = { inputTokens: 0, outputTokens: 0, ms: 0 };
      const t0 = Date.now();
      try {
        // 1. Page reader (only for URLs)
        let signals = `Description from user: ${query}`;
        if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(query)) {
          send({ key: 'reader', label: 'Page reader', status: 'working' });
          try {
            signals = extractSignals(await fetchPage(query));
            send({ key: 'reader', label: 'Page reader', status: 'done', output: 'Read the page structure (headings, navigation, buttons).' });
          } catch (e) {
            send({ key: 'reader', label: 'Page reader', status: 'done', output: `Could not read the page (${e.message}). Some sites block bots. Continuing from the name only, so treat the result as a rough guide.` });
            signals = `Site named by user: ${query} (page could not be read)`;
          }
        }

        // 2. Analyst
        send({ key: 'analyst', label: 'Analyst', status: 'working' });
        const analysis = await callLLM(
          'You analyze websites. Reply ONLY with JSON: {"siteType": string, "audience": string, "goals": string[], "keyElements": string[]}. Be concrete and brief. Do not invent facts that the signals do not support.',
          signals, usage, { max: 800, json: true }
        );
        send({ key: 'analyst', label: 'Analyst', status: 'done', output: 'Identified site type, audience and goals.' });

        // 3. Architect
        send({ key: 'architect', label: 'UX Architect', status: 'working' });
        const raw = await callLLM(
          'You are a senior frontend architect. Using the analysis, reply ONLY with JSON: ' +
          '{"summary": string, "audience": string, "pages": [{"name": string, "purpose": string, "sections": string[]}], ' +
          '"components": [{"name": string, "usedOn": string[]}], "designTokens": {"colors": [{"name": string, "hex": "#rrggbb"}], "typography": string, "spacing": string}, ' +
          '"buildOrder": [{"task": string, "why": string}], "risks": string[]}. ' +
          `Prefer these component names when they fit: ${Object.keys(LIBRARY).join(', ')}. ` +
          'This is a plan for the user\'s OWN original site inspired by the structure, not a copy of anyone\'s design or text. Keep it practical: max 6 pages, 8 build steps, include accessibility and performance risks.',
          `Analysis: ${analysis}\n\nSignals:\n${signals}`, usage, { max: 3500, json: true }
        );
        const blueprint = normalize(parseJson(raw));
        send({ key: 'architect', label: 'UX Architect', status: 'done', output: 'Blueprint ready.' });

        usage.ms = Date.now() - t0;
        send({ final: blueprint, usage });
      } catch (err) {
        console.error(err);
        send({ error: err.message });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
}
