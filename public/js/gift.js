// Gift pop-up: on someone's first visit to the home page, a gift appears; clicking it reveals a photo.
// Shown once per browser. Add ?gift to the address to see it again.
(() => {
  const KEY = "cc-gift-seen";
  const photo = document.body.dataset.giftPhoto;
  const force = /[?&]gift\b/.test(location.search);
  let seen = false;
  try { seen = localStorage.getItem(KEY) === "1"; } catch {}
  if (!photo || (seen && !force) || typeof HTMLDialogElement !== "function") return;

  const d = document.createElement("dialog");
  d.className = "gift-dialog";
  d.setAttribute("aria-label", "A gift for you");
  d.innerHTML = `<div class="gift-card">
      <button class="gift-close" aria-label="Close">✕</button>
      <p class="gift-kicker">Hey, you made it</p>
      <h2 class="gift-title">You've got a gift</h2>
      <button class="gift-box" aria-label="Open your gift">🎁</button>
      <p class="gift-hint">Tap to open</p>
    </div>`;
  document.body.appendChild(d);
  const pre = new Image();
  pre.src = photo; // ready by the time the gift is opened

  const close = () => d.close();
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest(".gift-close")) close(); });

  d.querySelector(".gift-box").addEventListener("click", (e) => {
    const box = e.currentTarget;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.classList.add("opening");
    setTimeout(() => {
      d.innerHTML = `<div style="position:relative">
          <button class="gift-close" aria-label="Close">✕</button>
          <img class="gift-photo" src="${photo}" alt="Surprise!">
        </div>`;
    }, calm ? 0 : 450);
  });

  setTimeout(() => {
    try { localStorage.setItem(KEY, "1"); } catch {}
    d.showModal();
  }, 900);
})();
