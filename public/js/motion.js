// Extra movement and click/swipe effects (styles in css/motion.css).
// Optional: turn it off in the admin (About & Projects → Site settings → Extra animations)
// and this file stops being loaded. Nothing in main.js depends on it.
(() => {
  // The "motion" class is set in the page <head> (so nothing flashes before it hides); this is a backup.
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!calm) document.documentElement.classList.add("motion");

  // ---------- Scroll reveal: things glide up as they come into view, one after another ----------
  const targets = document.querySelectorAll(
    ".cards > .card, .more-link, .gallery > .tile, .accordion details, .about-intro > *, .about > *, .contact-cta .wrap > *"
  );
  if (calm || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("shown", "settled"));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .forEach((e, i) => {
            const el = e.target;
            io.unobserve(el);
            const delay = Math.min(i, 8) * 60;
            el.style.transitionDelay = `${delay}ms`;
            el.classList.add("shown");
            // Afterwards, hand back to the normal hover/press styles.
            setTimeout(() => {
              el.classList.add("settled");
              el.style.transitionDelay = "";
            }, delay + 800);
          });
      },
      { rootMargin: "0px 0px -5% 0px", threshold: 0.05 }
    );
    targets.forEach((el) => io.observe(el));
  }

  // ---------- Lightbox: slide direction, swipe left/right, swipe down to close ----------
  const lb = document.querySelector(".lightbox");
  if (!lb) return;
  const stage = lb.querySelector(".stage");
  const prev = lb.querySelector(".lb-prev");
  const next = lb.querySelector(".lb-next");
  const closeBtn = lb.querySelector(".lb-close");
  const setDir = (d) => (d ? (lb.dataset.dir = d) : delete lb.dataset.dir);

  // Opening from a tile zooms in; arrows and swipes slide.
  document.querySelectorAll(".tile").forEach((t) => t.addEventListener("click", () => setDir(""), true));
  prev.addEventListener("click", () => setDir("prev"), true);
  next.addEventListener("click", () => setDir("next"), true);
  window.addEventListener(
    "keydown",
    (e) => {
      if (!lb.classList.contains("open")) return;
      if (e.key === "ArrowLeft") setDir("prev");
      if (e.key === "ArrowRight") setDir("next");
      if (e.key === "Escape" && !calm) {
        e.stopImmediatePropagation();
        closeSoftly();
      }
    },
    true
  );

  // Fade out before closing (the close itself is done by main.js).
  let bypass = false;
  function closeSoftly() {
    // The gallery viewer effects (gallery-fx.js) have their own close animation.
    if (window.lightbox && window.lightbox.fx) return window.lightbox.close();
    if (calm) return closeBtn.click();
    lb.classList.add("closing");
    setTimeout(() => {
      bypass = true;
      closeBtn.click();
      bypass = false;
      lb.classList.remove("closing");
      stage.style.transform = stage.style.opacity = "";
    }, 220);
  }
  lb.addEventListener(
    "click",
    (e) => {
      if (bypass || calm) return;
      if (e.target === closeBtn || e.target === lb) {
        e.stopImmediatePropagation();
        closeSoftly();
      }
    },
    true
  );

  // Touch swipes. The finger drags the picture; let go past the threshold to move on.
  let start = null;
  lb.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 1) return (start = null);
      const t = e.touches[0];
      const media = stage.querySelector("video");
      // Leave the video's own control bar (bottom 70px) alone so scrubbing still works.
      if (media && e.target === media) {
        const r = media.getBoundingClientRect();
        if (t.clientY > r.bottom - 70) return (start = null);
      }
      start = { x: t.clientX, y: t.clientY, axis: null };
    },
    { passive: true }
  );
  lb.addEventListener(
    "touchmove",
    (e) => {
      if (!start) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!start.axis && Math.hypot(dx, dy) > 10) start.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      if (!start.axis || calm) return;
      stage.classList.add("dragging");
      stage.style.transform = start.axis === "x" ? `translateX(${dx}px)` : `translateY(${Math.max(0, dy)}px)`;
      if (start.axis === "y") stage.style.opacity = String(Math.max(0.3, 1 - Math.max(0, dy) / 400));
    },
    { passive: true }
  );
  lb.addEventListener("touchend", (e) => {
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const axis = start.axis;
    start = null;
    if (axis === "x" && Math.abs(dx) > 60) {
      stage.style.transform = ""; // jump back instantly; the next picture slides in on its own
      (dx < 0 ? next : prev).click();
      requestAnimationFrame(() => stage.classList.remove("dragging"));
    } else if (axis === "y" && dy > 110) {
      stage.classList.remove("dragging");
      closeSoftly();
    } else {
      stage.classList.remove("dragging"); // spring back
      stage.style.transform = stage.style.opacity = "";
    }
  });
})();
