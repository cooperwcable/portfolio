// Card tilt: home cards and About Me / Projects cards lean slightly toward the pointer, with a light sheen.
// Mouse/trackpad only, and off for people who ask their device for reduced motion.
(() => {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("tilt-on");

  document.querySelectorAll(".cards > .card, .more-link").forEach((el) => {
    const MAX = el.classList.contains("more-link") ? 2.5 : 5; // degrees at the very edge
    let last = null;
    let frame = 0;
    let settle = 0;
    let follow = 0;

    const apply = () => {
      frame = 0;
      if (!last) return;
      const r = el.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (last.clientX - r.left) / r.width));
      const y = Math.min(1, Math.max(0, (last.clientY - r.top) / r.height));
      el.style.setProperty("--ry", `${((x - 0.5) * 2 * MAX).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - y) * 2 * MAX).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    };
    const queue = (e) => { last = e; if (!frame) frame = requestAnimationFrame(apply); };

    el.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      clearTimeout(settle);
      el.classList.add("tilting");
      el.style.setProperty("--shine", "1");
      queue(e);
      follow = setTimeout(() => el.classList.add("moving"), 200); // ease in, then follow closely
    });
    el.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") queue(e); });
    el.addEventListener("pointerleave", () => {
      clearTimeout(follow);
      last = null;
      el.classList.remove("moving");
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--shine", "0");
      settle = setTimeout(() => el.classList.remove("tilting"), 560);
    });
  });
})();
