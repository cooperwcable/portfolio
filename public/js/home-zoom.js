// Zoom into a gallery: clicking a home-page card grows its picture (or its playing clip) to fill the screen,
// then opens the gallery. Cmd/Ctrl-clicks, middle clicks and reduced-motion settings just open the link normally.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const DURATION = 620;
  let shot = null;
  let restore = null;

  const cleanUp = () => {
    if (restore) restore();
    restore = null;
    if (shot) shot.remove();
    shot = null;
    document.documentElement.classList.remove("zooming");
  };
  // Coming back with the Back button can show the page exactly as it was left; put the card back together.
  addEventListener("pageshow", (e) => { if (e.persisted) cleanUp(); });

  document.querySelectorAll(".cards .card").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const media = card.querySelector(".card-media") || card.querySelector("img");
      if (!media || shot) return;
      e.preventDefault();
      const href = card.href;
      const r = media.getBoundingClientRect();
      const radius = getComputedStyle(card).borderRadius;

      shot = document.createElement("div");
      shot.className = "zoom-shot";
      Object.assign(shot.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius });
      const push = document.createElement("div");
      push.className = "zoom-push";
      const img = card.querySelector("img");
      if (img) push.appendChild(img.cloneNode());
      // If the hover clip is playing, carry the clip itself up so it keeps moving while it grows.
      const video = card.classList.contains("is-playing") && card.querySelector("video");
      if (video) {
        const home = video.parentNode;
        const next = video.nextSibling;
        push.appendChild(video);
        restore = () => home.insertBefore(video, next);
      }
      shot.appendChild(push);
      document.body.appendChild(shot);
      document.documentElement.classList.add("zooming");

      const anim = shot.animate(
        [
          { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: radius },
          { top: "0px", left: "0px", width: `${innerWidth}px`, height: `${innerHeight}px`, borderRadius: "0px" },
        ],
        { duration: DURATION, easing: "cubic-bezier(0.7, 0, 0.2, 1)", fill: "forwards" }
      );
      let gone = false;
      const go = () => { if (!gone) { gone = true; location.href = href; } };
      anim.finished.then(go, go);
      setTimeout(go, DURATION + 300); // in case the animation is interrupted
    });
  });
})();
