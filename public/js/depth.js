// Subtle scroll depth on gallery pages: columns drift at slightly different speeds as you scroll,
// so the grid feels layered. Each column moves as one piece, so pieces never overlap.
// Larger screens only, and off for people who ask their device for reduced motion.
(() => {
  const gallery = document.querySelector(".gallery");
  if (!gallery) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const wide = matchMedia("(min-width: 700px)");
  const AMP = [-22, 14, -10, 20, -16, 12]; // pixels each column drifts at the very start/end of the gallery
  let columns = [];
  let queued = false;

  const group = () => {
    const tiles = [...gallery.querySelectorAll(".tile")];
    const byLeft = new Map();
    tiles.forEach((t) => {
      const key = Math.round(t.offsetLeft / 4);
      if (!byLeft.has(key)) byLeft.set(key, []);
      byLeft.get(key).push(t);
    });
    columns = [...byLeft.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list);
  };

  const update = () => {
    queued = false;
    if (!wide.matches) { columns.flat().forEach((t) => (t.style.translate = "")); return; }
    const r = gallery.getBoundingClientRect();
    const vh = innerHeight;
    if (r.bottom < -200 || r.top > vh + 200) return; // off screen
    const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height))) - 0.5; // -0.5 … 0.5 through the gallery
    columns.forEach((list, i) => {
      const y = (AMP[i % AMP.length] * 2 * p).toFixed(1);
      list.forEach((t) => (t.style.translate = `0 ${y}px`));
    });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  // The true-shape layout positions tiles after load, so regroup whenever the gallery changes size.
  new ResizeObserver(() => { group(); queue(); }).observe(gallery);
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  group();
  update();
})();
