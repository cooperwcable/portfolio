// Cinema mode: dim the page once the gallery fills the screen, undim at "Let's work together".
(() => {
  const gallery = document.querySelector(".gallery");
  if (!gallery) return;
  const cta = document.querySelector(".contact-cta") || document.querySelector(".site-footer");
  const veil = document.createElement("div");
  veil.className = "cinema-veil";
  veil.setAttribute("aria-hidden", "true");
  document.body.prepend(veil);

  const bar = document.querySelector('meta[name="theme-color"]');
  const light = bar ? bar.content : "";
  let on = null;
  let queued = false;

  const check = () => {
    queued = false;
    const vh = window.innerHeight;
    const intoWork = gallery.getBoundingClientRect().top < vh * 0.22;
    const beforeEnd = !cta || cta.getBoundingClientRect().top > vh * 0.7;
    const next = intoWork && beforeEnd;
    if (next === on) return;
    on = next;
    document.documentElement.classList.toggle("cinema-on", on);
    if (bar) bar.content = on ? "#0c0b0a" : light;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  check();
})();
