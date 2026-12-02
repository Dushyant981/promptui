import React from 'react';

// Renders a validated JSON spec using real React components. The AI never produces executable code.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || lo));

// Status words in tables become colored pills automatically
const PILLS = { active: 'good', paid: 'good', completed: 'good', success: 'good', enabled: 'good', online: 'good',
  inactive: 'bad', failed: 'bad', error: 'bad', disabled: 'bad', unpaid: 'bad', offline: 'bad', pending: 'warn', draft: 'warn' };
const Cell = ({ v }) => (PILLS[String(v).toLowerCase()] ? <span className={`pv-pill ${PILLS[String(v).toLowerCase()]}`}>{v}</span> : v);

const C = {
  Container: ({ children }) => <div className="pv-container">{children}</div>,
  Stack: ({ children, direction = 'column', gap = 3, align = 'start' }) => (
    <div style={{ display: 'flex', flexDirection: direction, flexWrap: direction === 'row' ? 'wrap' : 'nowrap', gap: gap * 4, alignItems: { start: 'flex-start', center: 'center', end: 'flex-end' }[align] }}>{children}</div>
  ),
  Grid: ({ children, columns = 2, gap = 4 }) => {
    const c = clamp(columns, 1, 6);
    const min = c >= 4 ? 160 : c === 3 ? 210 : 280; // auto-fit: columns wrap on narrow screens
    return <div className="pv-grid" style={{ gridTemplateColumns: c === 1 ? '1fr' : `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap: gap * 4 }}>{children}</div>;
  },
  Navbar: ({ brand, links = [] }) => (
    <nav className="pv-nav"><b>{brand}</b><span>{links.map((l) => <a key={l}>{l}</a>)}</span></nav>
  ),
  Heading: ({ text, level = 2 }) => React.createElement(`h${clamp(level, 1, 3)}`, { className: 'pv-h' }, text),
  Text: ({ text, muted }) => <p className={muted ? 'pv-muted' : 'pv-text'}>{text}</p>,
  Button: ({ label, variant = 'primary' }) => <button type="button" className={`pv-btn ${variant}`}>{label}</button>,
  Input: ({ label, placeholder, type = 'text' }) => (
    <label className="pv-field">{label}<input type={type} placeholder={placeholder} /></label>
  ),
  Select: ({ label, options = [] }) => (
    <label className="pv-field">{label}<select>{options.map((o) => <option key={o}>{o}</option>)}</select></label>
  ),
  Card: ({ title, children }) => <div className="pv-card">{title && <h3 className="pv-h">{title}</h3>}{children}</div>,
  Badge: ({ text }) => <span className="pv-badge">{text}</span>,
  List: ({ items = [] }) => <ul className="pv-list">{items.map((i) => <li key={i}>{i}</li>)}</ul>,
  Table: ({ columns = [], rows = [] }) => (
    <div className="pv-tablewrap">
      <table className="pv-table">
        <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j}><Cell v={cell} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  ),
  Hero: ({ badge, title, subtitle, cta }) => (
    <section className="pv-hero">{badge && <span className="pv-badge">{badge}</span>}<h1 className="pv-h">{title}</h1>{subtitle && <p className="pv-muted">{subtitle}</p>}{cta && <button type="button" className="pv-btn primary">{cta}</button>}</section>
  ),
  Stat: ({ label, value, change }) => (
    <div className="pv-stat"><span className="pv-muted">{label}</span><strong>{value}</strong>{change && <span className={`pv-pill ${String(change).trim().startsWith('-') ? 'bad' : 'good'}`}>{change}</span>}</div>
  ),
  Feature: ({ icon, title, text }) => (
    <div className="pv-feature"><span className="pv-icon" aria-hidden="true">{icon}</span><h3 className="pv-h">{title}</h3><p className="pv-muted">{text}</p></div>
  ),
  Quote: ({ text, author }) => (
    <figure className="pv-quote"><blockquote>“{text}”</blockquote>{author && <figcaption>{author}</figcaption>}</figure>
  ),
  Progress: ({ label, value }) => (
    <div className="pv-progress"><div className="pv-prow"><span>{label}</span><b>{clamp(value, 0, 100)}%</b></div><div className="pv-bar"><i style={{ width: `${clamp(value, 0, 100)}%` }} /></div></div>
  ),
  Divider: () => <hr className="pv-divider" />,
};

export default function Renderer({ node }) {
  const Comp = node && C[node.type];
  if (!Comp) return null;
  return <Comp {...(node.props || {})}>{node.children?.map((c, i) => <Renderer key={i} node={c} />)}</Comp>;
}
