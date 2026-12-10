// True-shape gallery layout (styles in css/true-shapes.css): every piece at its real proportions,
// packed into columns like a magazine spread, with the columns finishing level at the bottom.
// Optional: switch off in the admin (About & Projects → Site settings → True-shape gallery layout).
//
// How it evens out the columns:
//  1. Each piece goes into whichever column is shortest, so the order reads left to right, top to bottom.
//  2. Only the last two rows of pieces may then be moved or swapped between columns, to bring the
//     column endings closer. The top row stays as you ordered it, unless a short gallery can't end
//     level any other way.
//  3. Whatever difference is left is spread over the pieces in each column by cropping them very
//     slightly (at most MAX_TRIM of their height), so every column ends on the same line.
(() => {
  const gallery = document.querySelector(".gallery--true");
  if (!gallery) return;
  const tiles = [...gallery.querySelectorAll(".tile")];
  if (!tiles.length) return;

  const MAX_TRIM = 0.12; // how much a piece's height may change to level the columns (12%)
  const ars = tiles.map((t) => parseFloat(t.dataset.ar) || 1);

  function columns(w) {
    if (w > 860) return 4; // same column counts as the regular grid
    if (w > 520) return 3;
    return 2;
  }

  // Height of a column (pieces + gaps between them).
  const colHeight = (list, h, gap) => list.reduce((s, i) => s + h[i], 0) + gap * Math.max(0, list.length - 1);

  const sum = (l, h) => l.reduce((s, i) => s + h[i], 0);

  // How uneven the endings stay after the allowed trimming (heavily weighted), then the raw difference.
  function cost(cs, h, gap) {
    const p = cs.map((l) => sum(l, h));
    const g = cs.map((l) => gap * Math.max(0, l.length - 1));
    const lo = Math.max(...p.map((x, k) => x * (1 - MAX_TRIM) + g[k]));
    const hi = Math.min(...p.map((x, k) => x * (1 + MAX_TRIM) + g[k]));
    const tot = p.map((x, k) => x + g[k]);
    return Math.max(0, lo - hi) * 1000 + Math.max(...tot) - Math.min(...tot);
  }

  function arrange(cols, h, gap, firstMovable) {
    // 1. Shortest-column placement.
    const cs = Array.from({ length: cols }, () => []);
    const sums = new Array(cols).fill(0);
    h.forEach((hi, i) => {
      let c = 0;
      for (let k = 1; k < cols; k++) if (sums[k] < sums[c] - 1) c = k;
      cs[c].push(i);
      sums[c] += hi + gap;
    });

    // 2. Move or swap pieces from the end of the gallery between columns while it helps.
    const movable = (i) => i >= firstMovable;
    const sorted = (l) => l.sort((x, y) => x - y);
    let best = cost(cs, h, gap);
    for (let pass = 0; pass < 60; pass++) {
      let improved = false;
      for (let a = 0; a < cols && !improved; a++) {
        for (let b = 0; b < cols && !improved; b++) {
          if (a === b) continue;
          for (const i of cs[a]) {
            if (!movable(i)) continue;
            const tries = [];
            if (cs[a].length > 1) tries.push([cs[a].filter((x) => x !== i), sorted([...cs[b], i])]);
            for (const j of cs[b]) {
              if (movable(j)) tries.push([sorted(cs[a].map((x) => (x === i ? j : x))), sorted(cs[b].map((x) => (x === j ? i : x)))]);
            }
            for (const [ta, tb] of tries) {
              const trial = cs.map((l, k) => (k === a ? ta : k === b ? tb : l));
              const c = cost(trial, h, gap);
              if (c < best - 1) { cs[a] = ta; cs[b] = tb; best = c; improved = true; break; }
            }
            if (improved) break;
          }
        }
      }
      if (!improved) break;
    }
    return { cs, best };
  }

  let lastW = 0;
  function layout() {
    const W = gallery.clientWidth;
    if (!W || W === lastW) return;
    lastW = W;
    const cols = Math.min(columns(innerWidth), tiles.length);
    const gap = parseFloat(getComputedStyle(gallery).getPropertyValue("--ts-gap")) || 8;
    const colW = (W - gap * (cols - 1)) / cols;
    const h = ars.map((a) => colW / a);
    const n = tiles.length;
    let { cs, best } = arrange(cols, h, gap, Math.max(cols, n - 2 * cols)); // top row stays put
    if (best >= 1000 * 4) ({ cs } = arrange(cols, h, gap, Math.max(0, n - 2 * cols))); // short gallery: allow it

    // 3. Level the bottoms: aim for the height that needs the least cropping overall,
    //    then stretch/shrink each column's pieces by the same small factor (capped).
    const piece = cs.map((l) => l.reduce((s, i) => s + h[i], 0));
    const gaps = cs.map((l) => gap * Math.max(0, l.length - 1));
    const totals = piece.map((p, k) => p + gaps[k]);
    // the level all columns can reach within the trimming limit (or the closest to it)
    const lo = Math.max(...piece.map((x, k) => x * (1 - MAX_TRIM) + gaps[k]));
    const hi = Math.min(...piece.map((x, k) => x * (1 + MAX_TRIM) + gaps[k]));
    const mid = (Math.max(...totals) + Math.min(...totals)) / 2;
    const target = lo <= hi ? Math.max(lo, Math.min(hi, mid)) : (lo + hi) / 2;
    let bottom = 0;
    cs.forEach((list, c) => {
      const f = Math.min(1 + MAX_TRIM, Math.max(1 - MAX_TRIM, (target - gaps[c]) / piece[c]));
      let y = 0;
      for (const i of list) {
        const t = tiles[i];
        const hh = h[i] * f;
        t.style.left = `${c * (colW + gap)}px`;
        t.style.top = `${y}px`;
        t.style.width = `${colW}px`;
        t.style.height = `${hh}px`;
        y += hh + gap;
      }
      bottom = Math.max(bottom, y - gap);
    });
    gallery.style.height = `${bottom}px`;
    gallery.classList.add("ts-ready");
  }

  layout();
  new ResizeObserver(() => requestAnimationFrame(layout)).observe(gallery);
})();
