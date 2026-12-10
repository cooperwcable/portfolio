// Mobile menu
const nav = document.querySelector(".nav");
document.querySelectorAll(".menu-toggle").forEach((btn) =>
  btn.addEventListener("click", () => nav.classList.toggle("open"))
);

// Contact: the header's Contact button opens a small card (email address, Copy, open mail app).
// Browsers without <dialog> support just follow the mailto link.
const contactCard = document.querySelector(".contact-dialog");
if (contactCard && contactCard.showModal) {
  document.querySelectorAll("[data-contact]").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      nav.classList.remove("open");
      contactCard.showModal();
    })
  );
  // Clicking the dimmed area around the card closes it.
  contactCard.addEventListener("click", (e) => { if (e.target === contactCard) contactCard.close(); });
}

// "Copy email" buttons: copy the address and confirm with "Copied ✓".
document.querySelectorAll("[data-copy]").forEach((btn) => {
  const label = btn.textContent;
  let timer = 0;
  btn.addEventListener("click", async () => {
    const text = btn.dataset.copy;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {}
    if (!ok) {
      // Fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand("copy"); } catch {}
      ta.remove();
    }
    btn.textContent = ok ? "Copied ✓" : "Select & copy above";
    btn.classList.toggle("copied", ok);
    clearTimeout(timer);
    timer = setTimeout(() => { btn.textContent = label; btn.classList.remove("copied"); }, 1800);
  });
});

// Gallery lightbox (images + videos)
const tiles = [...document.querySelectorAll(".tile")];
if (tiles.length) {
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.innerHTML = `
    <div class="stage"></div>
    <button class="lb-btn lb-close" aria-label="Close">✕</button>
    <button class="lb-btn lb-prev" aria-label="Previous">←</button>
    <button class="lb-btn lb-next" aria-label="Next">→</button>
    <div class="lb-count"></div>`;
  document.body.appendChild(lb);
  const stage = lb.querySelector(".stage");
  const count = lb.querySelector(".lb-count");
  let index = 0;
  // The viewer steps through the pieces in the same group: a gallery, or one Projects entry's linked media.
  let list = tiles;
  const groupOf = (t) => {
    const box = t.closest(".gallery, .entry-media");
    return box ? [...box.querySelectorAll(".tile")] : tiles;
  };

  // Video controls stay out of the way while a video plays: they appear when you move the mouse over it
  // or tap it, and hide again after a couple of seconds without movement. Paused videos keep their controls.
  const quietControls = (v) => {
    let idle = 0;
    const hideSoon = () => {
      clearTimeout(idle);
      idle = setTimeout(() => { if (!v.paused) v.controls = false; }, 2200);
    };
    const reveal = () => { v.controls = true; hideSoon(); };
    v.controls = false;
    v.addEventListener("pointermove", reveal);
    v.addEventListener("pointerdown", reveal);
    v.addEventListener("pause", () => { clearTimeout(idle); v.controls = true; });
    v.addEventListener("play", () => { if (v.controls) hideSoon(); });
  };

  const show = (i) => {
    index = (i + list.length) % list.length;
    const t = list[index];
    stage.innerHTML = "";
    if (t.dataset.video) {
      const v = document.createElement("video");
      v.src = t.dataset.video;
      v.poster = t.dataset.full || "";
      v.playsInline = true;
      v.loop = true; // keeps looping in the player and in fullscreen
      // Backup for players that ignore "loop" (e.g. some phone fullscreen players): restart when it ends.
      v.addEventListener("ended", () => { v.currentTime = 0; v.play().catch(() => {}); });
      quietControls(v);
      stage.appendChild(v);
      // Start playing straight away, controls hidden. If the browser won't allow sound (e.g. iPhone Low Power Mode),
      // play muted and still keep the screen clear — a tap brings up the controls to unmute. Only if it can't play
      // at all are the controls shown, so there's a play button.
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => { v.controls = true; });
      });
    } else if (t.dataset.pdf) {
      const f = document.createElement("iframe");
      f.src = t.dataset.pdf;
      f.title = t.dataset.title || "PDF";
      stage.appendChild(f);
    } else {
      const img = document.createElement("img");
      img.src = t.dataset.full;
      img.alt = t.querySelector("img")?.alt || "";
      stage.appendChild(img);
    }
    const cap = document.createElement("div");
    cap.className = "lb-caption";
    if (t.dataset.title) cap.textContent = t.dataset.title;
    if (t.dataset.pdf) {
      const a = document.createElement("a");
      a.href = t.dataset.pdf;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = (t.dataset.title ? "  ·  " : "") + "Open PDF ↗";
      cap.appendChild(a);
    }
    if (cap.textContent) stage.appendChild(cap);
    count.textContent = `${index + 1} / ${list.length}`;
    lb.classList.toggle("single", list.length < 2);
  };

  const open = (i) => {
    show(i);
    lb.classList.add("open");
    document.body.style.overflow = "hidden";
  };
  const close = () => {
    lb.classList.remove("open");
    stage.innerHTML = "";
    document.body.style.overflow = "";
  };

  // Everything goes through this object so the optional effect files (motion.js, gallery-fx.js) can hook in.
  const api = { open, close, show, el: lb, tiles, get index() { return index; } };
  window.lightbox = api;

  tiles.forEach((t) => t.addEventListener("click", () => {
    list = groupOf(t);
    api.open(list.indexOf(t));
  }));
  lb.querySelector(".lb-close").addEventListener("click", () => api.close());
  lb.querySelector(".lb-prev").addEventListener("click", () => api.show(index - 1));
  lb.querySelector(".lb-next").addEventListener("click", () => api.show(index + 1));
  lb.addEventListener("click", (e) => { if (e.target === lb) api.close(); });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") api.close();
    if (e.key === "ArrowLeft") api.show(index - 1);
    if (e.key === "ArrowRight") api.show(index + 1);
  });
}

// Hover preview: rest the mouse on a video tile and it starts playing (muted, looping).
// Only on devices with a real mouse/trackpad; phones and tablets just tap to open.
if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const HOVER_DELAY = 450; // ms before the preview starts
  document.querySelectorAll(".tile[data-video]").forEach((tile) => {
    let timer = null;
    let video = null;

    const stop = () => {
      clearTimeout(timer);
      timer = null;
      tile.classList.remove("previewing");
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load(); // releases the network connection
        video.remove();
        video = null;
      }
    };

    tile.addEventListener("mouseenter", () => {
      timer = setTimeout(() => {
        video = document.createElement("video");
        video.className = "preview";
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = "auto";
        video.setAttribute("aria-hidden", "true");
        video.src = tile.dataset.video;
        video.addEventListener("playing", () => tile.classList.add("previewing"), { once: true });
        tile.appendChild(video);
        video.play().catch(() => {});
      }, HOVER_DELAY);
    });
    tile.addEventListener("mouseleave", stop);
    tile.addEventListener("click", stop); // the full-size viewer takes over
  });
}
