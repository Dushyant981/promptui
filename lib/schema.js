// The fixed component library. The AI may ONLY use these components and props; anything else fails validation.
export const LIBRARY = {
  Container: { children: true, props: {} },
  Stack: { children: true, props: { direction: ['row', 'column'], gap: 'number', align: ['start', 'center', 'end'] } },
  Grid: { children: true, props: { columns: 'number', gap: 'number' } },
  Navbar: { props: { brand: 'string', links: 'string[]' } },
  Heading: { props: { text: 'string', level: [1, 2, 3] } },
  Text: { props: { text: 'string', muted: 'boolean' } },
  Button: { props: { label: 'string', variant: ['primary', 'secondary'] } },
  Input: { props: { label: 'string', placeholder: 'string', type: ['text', 'email', 'password', 'number'] } },
  Select: { props: { label: 'string', options: 'string[]' } },
  Card: { children: true, props: { title: 'string' } },
  Badge: { props: { text: 'string' } },
  List: { props: { items: 'string[]' } },
  Table: { props: { columns: 'string[]', rows: 'string[][]' } },
  Hero: { props: { badge: 'string', title: 'string', subtitle: 'string', cta: 'string' } },
  Stat: { props: { label: 'string', value: 'string', change: 'string' } },
  Feature: { props: { icon: 'string', title: 'string', text: 'string' } },
  Quote: { props: { text: 'string', author: 'string' } },
  Progress: { props: { label: 'string', value: 'percent' } },
  Divider: { props: {} },
};

function ok(t, v) {
  if (Array.isArray(t)) return t.includes(v);
  if (t === 'string') return typeof v === 'string' && v.length <= 300;
  if (t === 'number') return typeof v === 'number' && v >= 0 && v <= 12;
  if (t === 'boolean') return typeof v === 'boolean';
  if (t === 'percent') return typeof v === 'number' && v >= 0 && v <= 100;
  if (t === 'string[]') return Array.isArray(v) && v.length <= 12 && v.every((x) => typeof x === 'string' && x.length <= 120);
  if (t === 'string[][]') return Array.isArray(v) && v.length <= 20 && v.every((r) => ok('string[]', r));
  return false;
}

// Returns a list of human-readable errors (empty = valid). The same list is fed back to the AI for auto-repair.
export function validateSpec(root) {
  const errors = [];
  let count = 0;
  const walk = (n, path, depth) => {
    if (++count > 80) { if (count === 81) errors.push('Too many nodes (max 80)'); return; }
    if (!n || typeof n !== 'object') return errors.push(`${path}: node must be an object`);
    const def = LIBRARY[n.type];
    if (!def) return errors.push(`${path}: unknown component "${n.type}"`);
    if (depth > 8) return errors.push(`${path}: nesting too deep`);
    for (const [k, v] of Object.entries(n.props || {})) {
      if (!(k in def.props)) errors.push(`${path}.${n.type}: unknown prop "${k}"`);
      else if (!ok(def.props[k], v)) errors.push(`${path}.${n.type}.${k}: invalid value`);
    }
    if (n.children?.length) {
      if (!def.children) errors.push(`${path}.${n.type}: does not accept children`);
      else n.children.forEach((c, i) => walk(c, `${path}.${n.type}[${i}]`, depth + 1));
    }
  };
  walk(root, 'root', 0);
  if (root?.type !== 'Container') errors.push('root must be a Container');
  return errors;
}

export function libraryDocs() {
  return Object.entries(LIBRARY)
    .map(([name, d]) => `${name}${d.children ? ' (accepts children)' : ''}: ${Object.entries(d.props).map(([k, t]) => `${k}: ${Array.isArray(t) ? t.join('|') : t}`).join(', ') || 'no props'}`)
    .join('\n');
}

// Deterministic export: JSON spec -> JSX (no AI involved)
export function toJsx(node, depth = 0) {
  const pad = '  '.repeat(depth);
  const props = Object.entries(node.props || {}).map(([k, v]) => (typeof v === 'string' ? `${k}=${JSON.stringify(v)}` : `${k}={${JSON.stringify(v)}}`)).join(' ');
  const open = `${node.type}${props ? ' ' + props : ''}`;
  if (!node.children?.length) return `${pad}<${open} />`;
  return `${pad}<${open}>\n${node.children.map((c) => toJsx(c, depth + 1)).join('\n')}\n${pad}</${node.type}>`;
}
