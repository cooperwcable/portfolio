// Mobile menu
const nav = document.querySelector(".nav");
document.querySelectorAll(".menu-toggle").forEach((btn) =>
  btn.addEventListener("click", () => nav.classList.toggle("open"))
);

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

  const show = (i) => {
    index = (i + tiles.length) % tiles.length;
    const t = tiles[index];
    stage.innerHTML = "";
    if (t.dataset.video) {
      const v = document.createElement("video");
      v.src = t.dataset.video;
      v.poster = t.dataset.full || "";
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      stage.appendChild(v);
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
    count.textContent = `${index + 1} / ${tiles.length}`;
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

  tiles.forEach((t, i) => t.addEventListener("click", () => open(i)));
  lb.querySelector(".lb-close").addEventListener("click", close);
  lb.querySelector(".lb-prev").addEventListener("click", () => show(index - 1));
  lb.querySelector(".lb-next").addEventListener("click", () => show(index + 1));
  lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
  document.addEventListener("keydown", (e) => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") show(index - 1);
    if (e.key === "ArrowRight") show(index + 1);
  });
}
