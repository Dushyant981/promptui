'use client';
import { useState } from 'react';

const EXAMPLES = ['stripe.com', 'a portfolio site for a photographer', 'a food delivery app landing page'];

function toMarkdown(b) {
  return [
    `# Frontend Blueprint\n\n${b.summary}\n\n**Audience:** ${b.audience}`,
    `## Pages\n${b.pages.map((p) => `### ${p.name}\n${p.purpose}\n${p.sections.map((s) => `- ${s}`).join('\n')}`).join('\n\n')}`,
    `## Components\n${b.components.map((c) => `- ${c.name} (${c.usedOn})`).join('\n')}`,
    `## Design tokens\n${b.designTokens.colors.map((c) => `- ${c.name}: ${c.hex}`).join('\n')}\n- Typography: ${b.designTokens.typography}\n- Spacing: ${b.designTokens.spacing}`,
    `## Build order\n${b.buildOrder.map((s, i) => `${i + 1}. ${s.task} (${s.why})`).join('\n')}`,
    `## Risks\n${b.risks.map((r) => `- ${r}`).join('\n')}`,
  ].join('\n\n');
}

export default function BlueprintPage() {
  const [input, setInput] = useState('');
  const [stages, setStages] = useState([]);
  const [bp, setBp] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function run(e) {
    e.preventDefault();
    setBusy(true); setError(''); setStages([]); setBp(null);
    try {
      const res = await fetch('/api/blueprint', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input }) });
      if (!res.ok) throw new Error((await res.json()).error || 'Request failed');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (const line of lines.filter(Boolean)) {
          const ev = JSON.parse(line);
          if (ev.error) throw new Error(ev.error);
          if (ev.final) setBp(ev.final);
          else setStages((s) => { const i = s.findIndex((x) => x.key === ev.key); return i < 0 ? [...s, ev] : s.map((x, j) => (j === i ? ev : x)); });
        }
      }
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  const copy = async () => { try { await navigator.clipboard.writeText(toMarkdown(bp)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  const buildLink = (p) => '/?prompt=' + encodeURIComponent(`${p.name}: ${p.purpose}. Sections: ${p.sections.join(', ')}`.slice(0, 390));

  return (
    <main className="wrap">
      <section className="panel">
        <h1>Blueprint</h1>
        <p className="sub">Type a website URL or describe a site. Agents read its structure and plan the frontend: pages, components, design tokens and what to build first. It is a plan for your own original site, not a copy.</p>
        <form onSubmit={run}>
          <input className="bp-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={300} required placeholder="e.g. stripe.com or a landing page for a yoga studio" aria-label="Website URL or description" />
          <div className="chips">{EXAMPLES.map((x) => <button type="button" key={x} className="chip" onClick={() => setInput(x)}>{x}</button>)}</div>
          <button className="go" disabled={busy}>{busy ? 'Agents are working…' : 'Create blueprint'}</button>
        </form>
        <ul className="log" aria-live="polite">
          {stages.map((s) => (
            <li key={s.key} className={s.status}><b>{s.label}</b> {s.status === 'done' ? 'finished' : 'working…'}{s.output && <pre>{s.output}</pre>}</li>
          ))}
        </ul>
        {error && <p className="err" role="alert">{error}</p>}
      </section>

      {bp && (
        <section className="panel sec">
          <div className="row2"><h2 style={{ margin: 0 }}>Blueprint</h2><button className="tab copy" onClick={copy}>{copied ? 'Copied' : 'Copy as Markdown'}</button></div>
          <p>{bp.summary}</p>
          <p className="sub"><b>Audience:</b> {bp.audience}</p>

          <h2>Pages</h2>
          {bp.pages.map((p) => (
            <div className="bp-card" key={p.name}>
              <b>{p.name}</b> <span className="sub">{p.purpose}</span>
              <div>{p.sections.map((s) => <span className="tag" key={s}>{s}</span>)}</div>
              <a className="link" href={buildLink(p)}>Build this page in the generator →</a>
            </div>
          ))}

          <h2>Components</h2>
          <div>{bp.components.map((c) => <span key={c.name} className={c.inLibrary ? 'tag ok' : 'tag miss'} title={c.usedOn}>{c.name}{c.inLibrary ? '' : ' (not in library yet)'}</span>)}</div>

          <h2>Design tokens</h2>
          <div className="swatches">{bp.designTokens.colors.map((c) => <div className="sw" key={c.hex + c.name}><i style={{ background: c.hex }} />{c.name}<br />{c.hex}</div>)}</div>
          <p className="sub"><b>Typography:</b> {bp.designTokens.typography}<br /><b>Spacing:</b> {bp.designTokens.spacing}</p>

          <h2>What to build first</h2>
          <ol className="steps">{bp.buildOrder.map((s) => <li key={s.task}><b>{s.task}</b> <span className="sub">{s.why}</span></li>)}</ol>

          <h2>Watch out for</h2>
          <ul>{bp.risks.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}
    </main>
  );
}
