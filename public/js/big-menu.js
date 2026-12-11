// Full-screen menu: numbered links rise in one after another; hovering one shows a preview of its work.
(() => {
  const nav = document.querySelector(".has-big-menu .nav");
  if (!nav) return;
  const links = [...nav.querySelectorAll("ul a")];
  links.forEach((a, i) => a.style.setProperty("--i", i));

  const box = document.createElement("div");
  box.className = "bm-preview";
  box.setAttribute("aria-hidden", "true");
  const imgs = new Map();
  links.forEach((a) => {
    if (!a.dataset.preview) return;
    const img = document.createElement("img");
    img.alt = "";
    img.decoding = "async";
    img.dataset.src = a.dataset.preview; // loaded the first time the menu opens
    box.appendChild(img);
    imgs.set(a, img);
  });
  nav.appendChild(box);

  const show = (a) => {
    imgs.forEach((img, link) => img.classList.toggle("on", link === a));
  };
  links.forEach((a) => {
    a.addEventListener("mouseenter", () => show(a));
    a.addEventListener("focus", () => show(a));
  });
  nav.querySelector("ul").addEventListener("mouseleave", () => show(links.find((a) => a.getAttribute("aria-current")) || null));

  // Lock the page behind the menu while it's open, load previews, and close on Escape.
  new MutationObserver(() => {
    const open = nav.classList.contains("open");
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (open) {
      imgs.forEach((img) => { if (!img.src) img.src = img.dataset.src; });
      show(links.find((a) => a.getAttribute("aria-current")) || links[0]);
    }
  }).observe(nav, { attributes: true, attributeFilter: ["class"] });
  // Widening the window past the point where the links fit closes the menu (the links show in the header again).
  matchMedia("(min-width: 1100px)").addEventListener("change", (e) => { if (e.matches) nav.classList.remove("open"); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) nav.classList.remove("open");
  });
})();
