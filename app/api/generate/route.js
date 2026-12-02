import { callLLM, parseJson } from '../../../lib/llm';
import { validateSpec, libraryDocs } from '../../../lib/schema';
import { limited } from '../../../lib/limit';

export const maxDuration = 60;

// Last resort: a valid basic layout built from the user's request and the plan, so the user always gets a result.
function fallbackSpec(request, plan) {
  const title = request.slice(0, 80);
  const clean = (x) => String(x).replace(/^[-*\s]+/, '').slice(0, 80);
  const sections = (plan?.sections || []).map(clean).filter(Boolean).slice(0, 3);
  const items = sections.length ? sections : ['Quality you can trust', 'Made for you', 'Easy to get started'];
  return {
    type: 'Container', props: {}, children: [
      { type: 'Navbar', props: { brand: title.slice(0, 30), links: ['Home', 'About', 'Contact'] } },
      { type: 'Hero', props: { badge: 'Draft layout', title, subtitle: String(plan?.summary || '').slice(0, 200), cta: 'Get started' } },
      { type: 'Grid', props: { columns: 3, gap: 4 }, children: items.map((t) => ({ type: 'Feature', props: { icon: '✨', title: t.slice(0, 40), text: t } })) },
      { type: 'Card', props: { title: 'Stay in the loop' }, children: [
        { type: 'Input', props: { label: 'Email', placeholder: 'you@example.com', type: 'email' } },
        { type: 'Button', props: { label: 'Subscribe', variant: 'primary' } },
      ] },
    ],
  };
}

export async function POST(req) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  if (limited(ip, 20)) return Response.json({ error: 'Limit reached: 20 generations per hour.' }, { status: 429 });

  const { prompt = '', current = null } = await req.json().catch(() => ({}));
  const request = String(prompt).trim().slice(0, 400);
  if (!request) return Response.json({ error: 'Describe the UI you want.' }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e) => controller.enqueue(enc.encode(JSON.stringify(e) + '\n'));
      const usage = { inputTokens: 0, outputTokens: 0, ms: 0 };
      const t0 = Date.now();
      const existing = current ? `\nCurrent UI (modify it, keep unchanged parts):\n${JSON.stringify(current).slice(0, 6000)}` : '';
      try {
        // 1. Planner
        send({ key: 'planner', label: 'Planner', status: 'working' });
        const planRaw = await callLLM(
          'You are a UI planner. Reply ONLY with JSON: {"summary": string, "sections": string[]} describing the layout in at most 6 short sections.',
          `Request: ${request}${existing}\nAvailable components:\n${libraryDocs()}`,
          usage
        );
        let plan;
        try { plan = parseJson(planRaw); } catch { plan = { summary: request, sections: [] }; }
        send({ key: 'planner', label: 'Planner', status: 'done', output: [plan.summary, ...(plan.sections || []).map((s) => '- ' + s)].join('\n') });

        // 2. Generator
        send({ key: 'generator', label: 'Generator', status: 'working' });
        const system =
          'You are a UI generator. Output ONLY one JSON object (no markdown, no code, no explanation): {"type": string, "props": object, "children": array}. ' +
          'The root must be a Container. Use ONLY these components and props:\n' + libraryDocs() +
          '\nOutput compact JSON. Never put double-quote characters inside text values; use single quotes instead.\nWrite realistic, specific copy. Make pages feel designed and varied, not generic: for landing pages start with Navbar then Hero; use Stat for metrics, Feature (with a single emoji as icon) for benefits, Quote for testimonials, Progress for completion, and Grid to group related items. Do not invent components, props, HTML, CSS or code.';
        const userMsg = `Request: ${request}\nPlan: ${JSON.stringify(plan)}${existing}`;
        let spec = null;
        let errors = ['No output'];
        let usedFallback = false;
        let raw = await callLLM(system, userMsg, usage, { max: 3000, json: true });
        send({ key: 'generator', label: 'Generator', status: 'done', output: 'UI description generated.' });

        // 3. Validator + auto-repair loop (max 2 repairs)
        for (let attempt = 0; attempt <= 2; attempt++) {
          try { spec = parseJson(raw); errors = validateSpec(spec); } catch (e) { spec = null; errors = [`Output was not valid JSON (${String(e.message).slice(0, 100)}). Return compact, complete JSON only.`]; console.log('JSON parse failed:', e.message, '| length', raw.length, '| tail:', raw.slice(-80)); }
          if (!errors.length) break;
          if (attempt === 2) { spec = fallbackSpec(request, plan); usedFallback = true; break; }
          send({ key: `fix${attempt}`, label: 'Validator', status: 'working', output: `Found ${errors.length} issue(s), asking the AI to repair:\n- ${errors.slice(0, 4).join('\n- ')}` });
          raw = await callLLM(system, `${userMsg}\nYour previous output had these errors:\n${errors.join('\n')}\nReturn the full corrected JSON.${attempt === 1 ? ' Make it simpler: at most 4 sections and 30 components in total.' : ''}`, usage, { max: 3000, json: true });
        }
        send({ key: 'validator', label: 'Validator', status: 'done', output: usedFallback ? 'The AI output could not be validated, so a basic layout built from your plan is shown. Try again or simplify the request.' : 'All components and props are valid.' });

        usage.ms = Date.now() - t0;
        send({ final: spec, usage });
      } catch (err) {
        console.error(err);
        send({ error: err.message });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
}
