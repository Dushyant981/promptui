'use client';
import { useEffect, useState } from 'react';
import Renderer from '../components/Renderer';
import { toJsx } from '../lib/schema';

const THEMES = [['cosmos', 'linear-gradient(135deg,#8b5cff,#22d3ee)'], ['indigo', 'linear-gradient(135deg,#5b4bff,#38bdf8)'], ['sunset', 'linear-gradient(135deg,#f97316,#ec4899)'], ['forest', 'linear-gradient(135deg,#10b981,#a3e635)'], ['ocean', 'linear-gradient(135deg,#0ea5e9,#6366f1)']];
const WIDTHS = { desktop: '100%', tablet: '768px', mobile: '390px' };
const EXAMPLES = ['Space tourism landing page with hero, features and pricing', 'Login form with email and password', 'Admin dashboard with stats and a users table'];

export default function Page() {
  const [prompt, setPrompt] = useState('');
  const [refine, setRefine] = useState(true);
  const [stages, setStages] = useState([]);
  const [spec, setSpec] = useState(null);
  const [usage, setUsage] = useState(null);
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('preview');
  const [theme, setTheme] = useState('cosmos');
  const [mode, setMode] = useState('dark');
  const [device, setDevice] = useState('desktop');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('prompt');
    if (q) setPrompt(q.slice(0, 400));
    try { setHistory(JSON.parse(localStorage.getItem('promptui-history') || '[]')); } catch {}
  }, []);
  const saveHistory = (h) => {
    setHistory(h);
    try { localStorage.setItem('promptui-history', JSON.stringify(h.slice(0, 20))); } catch {}
  };

  async function generate(e) {
    e.preventDefault();
    setBusy(true); setError(''); setStages([]);
    try {
      const res = await fetch('/api/generate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt, current: refine ? spec : null }),
      });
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
          if (ev.final) {
            setSpec(ev.final); setUsage(ev.usage); setTab('preview');
            saveHistory([{ prompt, spec: ev.final, at: Date.now() }, ...history]);
          } else {
            setStages((s) => { const i = s.findIndex((x) => x.key === ev.key); return i < 0 ? [...s, ev] : s.map((x, j) => (j === i ? ev : x)); });
          }
        }
      }
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  const jsx = spec ? toJsx(spec) : '';
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };

  return (
    <main className="shell">
      <section className="panel">
        <h1>PromptUI</h1>
        <p className="sub">Describe an interface. AI agents plan it, generate it from a fixed component library, and validate it before it renders.</p>
        <form onSubmit={generate}>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={400} required placeholder="e.g. A pricing page with three tiers and a signup button" aria-label="UI description" />
          <div className="chips">{EXAMPLES.map((x) => <button type="button" key={x} className="chip" onClick={() => setPrompt(x)}>{x}</button>)}</div>
          {spec && <label className="check"><input type="checkbox" checked={refine} onChange={(e) => setRefine(e.target.checked)} /> Refine the current design instead of starting over</label>}
          <button className="go" disabled={busy}>{busy ? 'Generating…' : spec && refine ? 'Update UI' : 'Generate UI'}</button>
        </form>
        <ul className="log" aria-live="polite">
          {stages.map((s) => (
            <li key={s.key} className={s.status}>
              <b>{s.label}</b> {s.status === 'done' ? 'finished' : 'working…'}
              {s.output && <pre>{s.output}</pre>}
            </li>
          ))}
        </ul>
        {error && <p className="err" role="alert">{error}</p>}
        <h2>History</h2>
        {history.length === 0 && <p className="sub">Your generations appear here.</p>}
        <ul className="history">
          {history.map((h) => (
            <li key={h.at}><button className="link" onClick={() => { setSpec(h.spec); setTab('preview'); }}>{h.prompt}</button></li>
          ))}
        </ul>
      </section>

      <section className="stage">
        <div className="tabs" role="tablist">
          {['preview', 'json', 'jsx'].map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab on' : 'tab'} onClick={() => setTab(t)}>{t.toUpperCase()}</button>
          ))}
          {spec && tab === 'preview' && (
            <div className="themes" role="group" aria-label="Preview options">
              {THEMES.map(([name, bg]) => (
                <button key={name} type="button" title={name} aria-label={`${name} theme`} aria-pressed={theme === name} className={theme === name ? 'dot on' : 'dot'} style={{ background: bg }} onClick={() => setTheme(name)} />
              ))}
              <button type="button" className="tab" onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')} aria-label="Toggle light and dark mode">{mode === 'dark' ? 'Light mode' : 'Dark mode'}</button>
              {Object.keys(WIDTHS).map((d) => (
                <button key={d} type="button" className={device === d ? 'tab on' : 'tab'} onClick={() => setDevice(d)}>{d}</button>
              ))}
            </div>
          )}
          {spec && tab !== 'preview' && <button className="tab copy" onClick={() => copy(tab === 'json' ? JSON.stringify(spec, null, 2) : jsx)}>{copied ? 'Copied' : 'Copy'}</button>}
        </div>
        <div className="canvas">
          {!spec && <p className="empty">Your generated UI will appear here.</p>}
          {spec && tab === 'preview' && <div className="pv-frame" style={{ maxWidth: WIDTHS[device] }}><div className="pv-root" data-theme={theme} data-mode={mode}><Renderer node={spec} /></div></div>}
          {spec && tab === 'json' && <pre className="code">{JSON.stringify(spec, null, 2)}</pre>}
          {spec && tab === 'jsx' && <pre className="code">{jsx}</pre>}
        </div>
        {usage && <p className="meta">{usage.inputTokens + usage.outputTokens} tokens · {(usage.ms / 1000).toFixed(1)}s</p>}
      </section>
    </main>
  );
}
