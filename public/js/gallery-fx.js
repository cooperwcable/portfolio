// Gallery viewer effects (styles in css/gallery-fx.css):
//  - a piece grows out of its tile when opened and shrinks back into it when closed
//  - the viewer glows with the colours of the piece you're looking at
//  - a filmstrip of thumbnails to jump between pieces
//  - a VIEW / PLAY label that follows the mouse over the grid
//  - spotlight: hovering one piece dims the others (pure CSS)
// Optional: switch off in the admin (About & Projects → Site settings → Gallery viewer effects).
// Works with or without the "Extra animations" switch (motion.js).
(() => {
  const L = window.lightbox;
  if (!L || !document.querySelector(".gallery")) return;
  const root = document.documentElement;
  root.classList.add("gfx");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

  const lb = L.el;
  const stage = lb.querySelector(".stage");
  const tiles = L.tiles;
  const n = tiles.length;
  const thumbOf = (i) => tiles[i].querySelector("img");
  const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";

  // ---------- Size each piece from its thumbnail's shape, so the layout is right before the file loads ----------
  const reserve = () => parseFloat(getComputedStyle(lb).getPropertyValue("--gfx-reserve")) || 200;
  function aspectOf(i) {
    const im = thumbOf(i);
    return im && im.naturalWidth ? im.naturalWidth / im.naturalHeight : 16 / 9;
  }
  function sizeMedia(i) {
    const media = stage.querySelector("img, video");
    if (!media) return null;
    const a = aspectOf(i);
    const maxW = innerWidth * 0.9;
    const maxH = Math.min(innerHeight - reserve(), innerHeight * 0.86);
    let w = maxW, h = w / a;
    if (h > maxH) { h = maxH; w = h * a; }
    media.style.width = `${Math.round(w)}px`;
    media.style.height = `${Math.round(h)}px`;
    media.style.objectFit = "contain";
    return media;
  }

  // ---------- Ambient glow: two colours sampled from the thumbnail ----------
  const glowCache = new Map();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 12;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  function sample(img) {
    try {
      ctx.drawImage(img, 0, 0, 12, 12);
      const d = ctx.getImageData(0, 0, 12, 12).data;
      const avg = (x0, y0) => {
        let r = 0, g = 0, b = 0;
        for (let y = y0; y < y0 + 6; y++) for (let x = x0; x < x0 + 6; x++) {
          const k = (y * 12 + x) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2];
        }
        // Average, then push the colour away from grey a little so the glow has some life.
        let c = [r / 36, g / 36, b / 36];
        const m = (c[0] + c[1] + c[2]) / 3;
        c = c.map((v) => Math.max(0, Math.min(255, m + (v - m) * 1.5)));
        return `rgba(${c.map(Math.round).join(",")},0.55)`;
      };
      return [avg(0, 0), avg(6, 6)];
    } catch { return null; }
  }
  function glow(i) {
    const apply = (c) => { if (c && L.index === i) { lb.style.setProperty("--gfx-g1", c[0]); lb.style.setProperty("--gfx-g2", c[1]); } };
    if (glowCache.has(i)) return apply(glowCache.get(i));
    const im = thumbOf(i);
    if (!im) return;
    const run = (src) => { const c = sample(src); glowCache.set(i, c); apply(c); };
    if (im.complete && im.naturalWidth) run(im);
    else { const pre = new Image(); pre.onload = () => run(pre); pre.src = im.currentSrc || im.src; }
  }

  // ---------- Filmstrip ----------
  let strip = null;
  function buildStrip() {
    if (strip || n < 2) return;
    strip = document.createElement("div");
    strip.className = "gfx-strip";
    strip.setAttribute("role", "tablist");
    tiles.forEach((t, i) => {
      const b = document.createElement("button");
      b.className = "gfx-thumb" + (t.dataset.video ? " is-video" : "");
      b.setAttribute("aria-label", `Show item ${i + 1}`);
      const src = thumbOf(i) && thumbOf(i).getAttribute("src");
      if (src) b.innerHTML = `<img src="${src}" alt="" loading="lazy" decoding="async">`;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (i === L.index) return;
        lb.dataset.dir = i > L.index ? "next" : "prev"; // slide direction (used by motion.css)
        L.show(i);
      });
      strip.appendChild(b);
    });
    lb.appendChild(strip);
    lb.classList.add("gfx-has-strip");
  }
  function markStrip(i) {
    if (!strip) return;
    strip.querySelectorAll(".gfx-thumb").forEach((b, k) => b.classList.toggle("active", k === i));
    const b = strip.children[i];
    if (b) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: calm ? "auto" : "smooth" });
  }

  // ---------- Grow from the tile / shrink back into it ----------
  let ghost = null;
  function clearGhost() {
    if (ghost) { ghost.getAnimations().forEach((a) => a.cancel()); ghost.remove(); ghost = null; }
    lb.classList.remove("gfx-growing");
  }
  // Transform that makes a box at rect M look like (and be cropped to) rect T.
  function morph(M, T) {
    const s = Math.max(T.width / M.width, T.height / M.height);
    const dx = T.left + T.width / 2 - (M.left + M.width / 2);
    const dy = T.top + T.height / 2 - (M.top + M.height / 2);
    const ix = Math.max(0, (M.width - T.width / s) / 2);
    const iy = Math.max(0, (M.height - T.height / s) / 2);
    return { transform: `translate(${dx}px, ${dy}px) scale(${s})`, clipPath: `inset(${iy}px ${ix}px)` };
  }
  // Copy whatever is showing (image or current video frame) onto a canvas: it's on screen instantly, no decoding wait.
  function snapshot(src) {
    const w = src.videoWidth || src.naturalWidth, h = src.videoHeight || src.naturalHeight;
    if (!w || !h) return null;
    const c = document.createElement("canvas");
    c.width = Math.min(w, 1600);
    c.height = Math.round(c.width * (h / w));
    try { c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); } catch { return null; }
    return c;
  }
  function makeGhost(g, M) {
    g.className = "gfx-ghost";
    Object.assign(g.style, { left: `${M.left}px`, top: `${M.top}px`, width: `${M.width}px`, height: `${M.height}px` });
    document.body.appendChild(g);
    return g;
  }
  function mediaReady(media) {
    return new Promise((resolve) => {
      if (media.tagName === "IMG") {
        if (media.complete && media.naturalWidth) return resolve();
        media.addEventListener("load", resolve, { once: true });
        media.addEventListener("error", resolve, { once: true });
        setTimeout(resolve, 2500);
      } else {
        if (media.readyState >= 2) return resolve();
        media.addEventListener("loadeddata", resolve, { once: true });
        media.addEventListener("error", resolve, { once: true });
        setTimeout(resolve, 1500);
      }
    });
  }
  function grow(i) {
    const tileImg = thumbOf(i);
    const media = stage.querySelector("img, video");
    if (calm || !media || !tileImg || !tileImg.naturalWidth) return;
    const T = tiles[i].getBoundingClientRect();
    const M = media.getBoundingClientRect();
    if (!M.width || T.bottom < 0 || T.top > innerHeight) return;
    const shot = snapshot(tileImg);
    if (!shot) return;
    clearGhost();
    ghost = makeGhost(shot, M);
    lb.dataset.dir = "grow"; // no slide/zoom on the real piece; the ghost does the moving
    lb.classList.add("gfx-growing");
    const from = morph(M, T);
    const anim = ghost.animate(
      [{ transform: from.transform, clipPath: from.clipPath }, { transform: "none", clipPath: "inset(0px 0px)" }],
      { duration: 560, easing: EASE }
    );
    const mine = ghost;
    Promise.all([anim.finished.catch(() => {}), mediaReady(media)]).then(() => {
      if (ghost !== mine) return;
      lb.classList.remove("gfx-growing"); // real piece fades in over the ghost…
      setTimeout(() => { if (ghost === mine) clearGhost(); }, 180); // …then the ghost goes
    });
  }

  let closing = false;
  let hideCursor = () => {};
  const origClose = L.close;
  function shrinkClose() {
    if (closing) return;
    const i = L.index;
    const media = stage.querySelector("img, video");
    clearGhost();
    if (calm || !media || !lb.classList.contains("open")) return origClose();
    closing = true;
    tiles[i].scrollIntoView({ block: "nearest" });
    const T = tiles[i].getBoundingClientRect();
    const M = media.getBoundingClientRect();
    // Snapshot what's on screen: the full image, or the current video frame (else the tile's picture).
    const el = snapshot(media) || (thumbOf(i) && snapshot(thumbOf(i)));
    if (!el || !M.width) { closing = false; return origClose(); }
    ghost = makeGhost(el, M);
    if (media.tagName === "VIDEO") media.pause();
    media.style.visibility = "hidden";
    lb.classList.add("gfx-closing");
    const to = morph(M, T);
    const anim = ghost.animate(
      [{ transform: "none", clipPath: "inset(0px 0px)" }, { transform: to.transform, clipPath: to.clipPath }],
      { duration: 480, easing: EASE, fill: "forwards" }
    );
    anim.finished.catch(() => {}).then(() => {
      origClose();
      hideCursor(); // reappears on the next mouse move, at the right spot
      lb.classList.remove("gfx-closing");
      stage.style.transform = stage.style.opacity = "";
      requestAnimationFrame(() => { clearGhost(); closing = false; });
    });
  }

  // ---------- Hook into the viewer ----------
  function after() {
    const i = L.index;
    sizeMedia(i);
    glow(i);
    markStrip(i);
  }
  const origShow = L.show;
  const origOpen = L.open;
  L.show = (i) => { clearGhost(); origShow(i); after(); };
  L.open = (i) => {
    hideCursor();
    clearGhost();
    buildStrip();
    origOpen(i);
    after();
    grow(L.index);
  };
  L.close = () => { hideCursor(); shrinkClose(); };
  L.fx = true;
  addEventListener("resize", () => { if (lb.classList.contains("open")) sizeMedia(L.index); });

  // ---------- VIEW / PLAY label that follows the mouse ----------
  if (finePointer) {
    root.classList.add("gfx-cursor-on");
    const tag = document.createElement("div");
    tag.className = "gfx-cursor";
    tag.setAttribute("aria-hidden", "true");
    tag.innerHTML = "<span></span>";
    document.body.appendChild(tag);
    const label = tag.firstChild;
    let x = 0, y = 0, tx = 0, ty = 0, on = false, raf = 0;
    const loop = () => {
      x += (tx - x) * (calm ? 1 : 0.22);
      y += (ty - y) * (calm ? 1 : 0.22);
      tag.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      raf = on || Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(loop) : 0;
    };
    document.addEventListener("pointermove", (e) => {
      const t = !lb.classList.contains("open") && e.target.closest && e.target.closest(".gallery .tile");
      tx = e.clientX; ty = e.clientY;
      if (t) {
        const text = t.dataset.video ? "Play" : t.dataset.pdf ? "Open" : "View";
        if (label.textContent !== text) label.textContent = text;
        if (!on) { x = tx; y = ty; } // appear right at the pointer, then follow smoothly
      }
      if (!!t !== on) { on = !!t; tag.classList.toggle("show", on); }
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    hideCursor = () => { on = false; tag.classList.remove("show"); };
    document.addEventListener("pointerleave", hideCursor);
  }
})();
