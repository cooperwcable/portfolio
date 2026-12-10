// Home cards: rest the pointer on a card and its clip fades in over the cover (silent, looping).
// Nothing downloads until the first hover. Mouse/trackpad only; phones keep the still covers.
(() => {
  const cards = document.querySelectorAll(".cards .card");
  cards.forEach((card) => {
    const img = card.querySelector("img");
    if (!img || img.parentElement.classList.contains("card-media")) return;
    const box = document.createElement("span");
    box.className = "card-media";
    img.replaceWith(box);
    box.appendChild(img);
  });

  const canHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!canHover || calm) return;

  cards.forEach((card) => {
    const src = card.dataset.hoverVideo;
    if (!src) return;
    const box = card.querySelector(".card-media");
    let video = null;
    let timer = null;
    let leaveTimer = null;
    let inside = false;

    card.addEventListener("mouseenter", () => {
      inside = true;
      clearTimeout(leaveTimer);
      timer = setTimeout(() => {
        if (!video) {
          video = document.createElement("video");
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.preload = "auto";
          video.setAttribute("aria-hidden", "true");
          video.src = src;
          video.addEventListener("playing", () => { if (inside) card.classList.add("is-playing"); });
          box.appendChild(video);
        }
        video.play().then(() => { if (inside && !video.paused && video.readyState > 2) card.classList.add("is-playing"); }).catch(() => {});
      }, 180);
    });

    card.addEventListener("mouseleave", () => {
      inside = false;
      clearTimeout(timer);
      card.classList.remove("is-playing");
      // pause after the fade-out, and start from the beginning next time
      leaveTimer = setTimeout(() => {
        if (video) { video.pause(); video.currentTime = 0; }
      }, 450);
    });
  });
})();
