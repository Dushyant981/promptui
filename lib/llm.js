// LLM layer: Groq first, Gemini as fallback. Each provider makes one attempt and throws an error with .status on failure.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function groqCall(system, user, usage, max, json) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      model,
      max_tokens: max * 2, // reasoning models spend part of the budget on thinking
      ...(json && { response_format: { type: 'json_object' } }), // forces syntactically valid JSON
      ...(model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`), { status: res.status });
  const data = await res.json();
  usage.inputTokens += data.usage?.prompt_tokens || 0;
  usage.outputTokens += data.usage?.completion_tokens || 0;
  return data.choices?.[0]?.message?.content || '';
}

async function geminiCall(system, user, usage, max, json) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: max * 4, ...(json && { responseMimeType: 'application/json' }) },
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`), { status: res.status });
  const data = await res.json();
  usage.inputTokens += data.usageMetadata?.promptTokenCount || 0;
  usage.outputTokens += data.usageMetadata?.candidatesTokenCount || 0;
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
}

export async function callLLM(system, user, usage, { max = 1500, json = false } = {}) {
  const chain = [process.env.GROQ_API_KEY && ['Groq', groqCall], process.env.GEMINI_API_KEY && ['Gemini', geminiCall]].filter(Boolean);
  if (!chain.length) throw new Error('No API key set. Add GROQ_API_KEY to your environment.');
  let lastErr;
  let useJson = json;
  for (const [name, fn] of chain) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await fn(system, user, usage, max, useJson);
      } catch (e) {
        lastErr = e;
        console.log(`${name} failed (attempt ${attempt + 1}): ${e.status || e.name}`);
        if (e.status === 400 && useJson) { useJson = false; continue; } // JSON mode rejected the output: retry without it
        if (e.status && ![429, 500, 503].includes(e.status)) break; // bad key/model: try next provider
        await sleep(1500 * (attempt + 1));
      }
    }
  }
  throw new Error(lastErr?.status === 429 || !lastErr?.status ? 'The AI service is busy. Try again in a minute.' : lastErr.message);
}

// Pulls a JSON object out of a model reply, tolerating code fences and extra text.
export function parseJson(text) {
  const clean = text.replace(/```json|```/g, '');
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('No JSON object found');
  return JSON.parse(clean.slice(start, end + 1));
}
