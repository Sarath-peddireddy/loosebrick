// shows any json as short lines that fold and open. knows nothing about what the json is about
const NAVY = '#0b2f55', GREY = '#52677c', TEXT = '#a03a08', NUM = '#14589f';
const isBox = (v) => v !== null && typeof v === 'object';
const show = (v) => JSON.stringify(v);
const hue = (v) => typeof v === 'string' ? TEXT : NUM;
// a folded line shows the fields that differ from its neighbours, so rows can be told apart
function peek(v, sibs) {
  if (Array.isArray(v)) return '[ ' + v.length + (v.length === 1 ? ' item ]' : ' items ]');
  const flat = Object.keys(v).filter((k) => !isBox(v[k]));
  const diff = sibs ? flat.filter((k) => sibs.some((o) => isBox(o) && o[k] !== v[k])) : [];
  const keys = (diff.length ? diff : flat).slice(0, 3);
  return '{ ' + keys.map((k) => show(k) + ': ' + show(v[k])).join(', ') + (Object.keys(v).length > keys.length ? ', … }' : ' }');
}
// turns any json value into lines. knows nothing about what the json is about
function lines(root, folds, id, flip) {
  const out = [], small = JSON.stringify(root, null, 2).split('\n').length <= 26;
  const add = (depth, key, val, color, more) => out.push({ key, val, color, leaf: !more, fold: !!more, pad: 4 + depth * 20, padLeaf: 22 + depth * 20, bg: 'transparent', wrap: 'nowrap', ...more });
  const walk = (v, key, depth, path, comma, sibs) => {
    const k = key === null ? '' : show(key) + ': ', at = id + path;
    if (isBox(v) && Object.keys(v).length) {
      const arr = Array.isArray(v), open = depth === 0 || (folds[at] ?? (small || !(sibs && sibs.length > 1)));
      const more = depth === 0 ? null : { open, mark: open ? '–' : '+', bg: open ? 'transparent' : '#e0ebf6', flip: () => flip(at, !open) };
      if (!open) return add(depth, k, peek(v, sibs) + comma, NAVY, more);
      add(depth, k, arr ? '[' : '{', GREY, more);
      const ks = Object.keys(v);
      ks.forEach((c, i) => walk(v[c], arr ? null : c, depth + 1, path + '/' + c, i < ks.length - 1 ? ',' : '', arr ? v : null));
      return add(depth, '', (arr ? ']' : '}') + comma, GREY);
    }
    if (typeof v === 'string' && v.length > 220) {
      const open = !!folds[at];
      return add(depth, k, open ? show(v).replace(/\\n/g, '\n') + comma : show(v).slice(0, 90) + '…', TEXT, { open, mark: open ? '–' : '+', bg: open ? 'transparent' : '#e0ebf6', wrap: open ? 'pre-wrap' : 'nowrap', flip: () => flip(at, !open) });
    }
    add(depth, k, (isBox(v) ? (Array.isArray(v) ? '[]' : '{}') : show(v)) + comma, isBox(v) ? GREY : hue(v));
  };
  walk(root, null, 0, '', '', null);
  return out;
}

export { NAVY, isBox, show, hue, peek, lines, GREY, TEXT, NUM };
