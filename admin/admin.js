let content = null;
let current = null; // slug of the open tab, or "about"

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mediaUrl = (p) => "/" + p.split("/").map(encodeURIComponent).join("/");

// ---------- helpers ----------
function toast(msg, isErr = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "show" + (isErr ? " err" : "");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (t.className = ""), isErr ? 6000 : 2200);
}

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Request failed (${res.status})`), { stale: !!data.stale });
  return data;
}

const cat = (slug) => content.categories.find((c) => c.slug === slug);

// Saves go out one at a time, in order, so a quick second edit can't overtake the first.
let saving = Promise.resolve();
const pendingText = new Map(); // text boxes typed in but not saved yet: element -> save function

// Text boxes save as you type (after a short pause) and when you click away, so nothing is lost.
function liveText(el, apply, msg) {
  let timer = 0;
  const flush = () => {
    clearTimeout(timer);
    if (!pendingText.has(el)) return saving;
    pendingText.delete(el);
    apply(el.value);
    return saveContent(msg);
  };
  el.oninput = () => {
    pendingText.set(el, flush);
    clearTimeout(timer);
    timer = setTimeout(flush, 800);
  };
  el.onchange = flush;
}
const flushText = () => Promise.all([...pendingText.values()].map((f) => f()));

async function reloadContent(note) {
  content = await api("/api/content");
  render();
  refreshStatus();
  if (note) toast(note, true);
}

function saveContent(msg = "Saved ✓") {
  saving = saving.then(() => doSave(msg));
  return saving;
}

async function doSave(msg) {
  try {
    // Keep this page's own copy (the boxes on screen are tied to it); just take the server's new revision number.
    const saved = await api("/api/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rev: content.rev,
        categories: content.categories.map((c) => ({ slug: c.slug, cover: c.cover, items: c.items.map((i) => ({ id: i.id, title: i.title })) })),
        projects: content.projects,
        about: { bio: content.about.bio || "" },
        site: { motion: content.site.motion !== false, galleryFx: content.site.galleryFx !== false, trueShapes: content.site.trueShapes === true, homeHover: content.site.homeHover === true, cinema: content.site.cinema === true, grain: content.site.grain === true, tilt: content.site.tilt === true, pageTransitions: content.site.pageTransitions === true, nextGallery: content.site.nextGallery === true, bigMenu: content.site.bigMenu === true, depth: content.site.depth === true, gift: content.site.gift !== false },
      }),
    });
    content.rev = saved.rev;
    toast(msg);
    refreshStatus();
  } catch (e) {
    if (e.stale) {
      // Another admin window saved newer changes. Load them instead of overwriting them.
      await reloadContent("This window was out of date, so it has been refreshed with your latest saved changes. Please redo your last edit.").catch(() => {});
    } else toast(e.message, true);
  }
}

// ---------- tabs ----------
function renderTabs() {
  const tabs = $("#tabs");
  tabs.innerHTML = "";
  const all = [...content.categories.map((c) => ({ id: c.slug, label: c.title, count: c.items.length })), { id: "about", label: "About & Projects" }];
  for (const t of all) {
    const b = document.createElement("button");
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(t.id === current));
    b.innerHTML = `${esc(t.label)}${t.count != null ? `<span class="count">${t.count}</span>` : ""}`;
    b.onclick = () => { current = t.id; location.hash = t.id; render(); };
    tabs.appendChild(b);
  }
}

function render() {
  renderTabs();
  current === "about" ? renderAbout() : renderCategory(cat(current));
}

// ---------- category view ----------
function renderCategory(c) {
  const view = $("#view");
  view.innerHTML = "";
  const node = $("#tpl-category").content.cloneNode(true);
  const dz = $(".dropzone", node);
  const input = $("input", dz);
  const uploads = $(".uploads", node);

  input.onchange = () => { uploadFiles(c.slug, [...input.files], uploads); input.value = ""; };
  dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => {
    if (![...e.dataTransfer.types].includes("Files")) return;
    e.preventDefault(); dz.classList.add("over");
  }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("over")));
  dz.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    uploadFiles(c.slug, [...e.dataTransfer.files], uploads);
  });

  view.appendChild(node);
  renderGrid(c);
}

function renderGrid(c) {
  const grid = $("#view .grid");
  grid.innerHTML = "";
  c.items.forEach((it, idx) => {
    const li = document.createElement("li");
    li.className = "item";
    li.draggable = true;
    li.dataset.id = it.id;
    const isCover = c.cover && [it.thumb, it.poster, it.src].includes(c.cover);
    const thumb = it.thumb ? `<img src="${mediaUrl(it.thumb)}" alt="" loading="lazy">` : "";
    const others = content.categories.filter((o) => o.slug !== c.slug).map((o) => `<option value="${o.slug}">${esc(o.title)}</option>`).join("");
    li.innerHTML = `
      <div class="thumb">${thumb}<span class="badge">${it.type}</span>${isCover ? '<span class="cover-flag">★ Home cover</span>' : ""}<span class="pos">${idx + 1}</span>${it.type === "video" && !/\.mp4$/i.test(it.src) ? '<button class="convert" title="This format may only play in Safari">⚠ Fix for all browsers</button>' : ""}</div>
      <input class="title" placeholder="Caption (optional)" value="${esc(it.title)}" aria-label="Caption">
      <div class="actions">
        <button class="left" title="Move earlier" aria-label="Move earlier">←</button>
        <button class="right" title="Move later" aria-label="Move later">→</button>
        <button class="cover ${isCover ? "is-cover" : ""}" title="Use as home page cover" aria-label="Use as home page cover">★</button>
        ${it.type === "video" ? '<button class="frame" title="Choose thumbnail" aria-label="Choose thumbnail">🎞</button>' : ""}
        <select class="move" aria-label="Move to another category"><option value="">Move…</option>${others}</select>
        <button class="del" title="Remove" aria-label="Remove">🗑</button>
      </div>`;

    $(".title", li).addEventListener("change", (e) => { it.title = e.target.value; saveContent(); });
    $(".left", li).onclick = () => moveItem(c, idx, idx - 1);
    $(".right", li).onclick = () => moveItem(c, idx, idx + 1);
    $(".cover", li).onclick = () => { c.cover = it.thumb || it.poster || it.src; saveContent("Home page cover updated ✓").then(() => renderGrid(cat(c.slug))); };
    if (it.type === "video") {
      $(".frame", li).onclick = () => openThumbPicker(c.slug, it);
      const conv = $(".convert", li);
      if (conv) conv.onclick = (e) => { e.stopPropagation(); convertVideo(c.slug, it, conv); };
    }
    $(".move", li).onchange = async (e) => {
      const to = e.target.value;
      if (!to) return;
      try {
        content = await api("/api/move", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from: c.slug, to, id: it.id }) });
        toast(`Moved to ${cat(to).title} ✓`);
        render(); refreshStatus();
      } catch (err) { toast(err.message, true); }
    };
    $(".del", li).onclick = async () => {
      if (!confirm(`Remove this ${it.type} from ${c.title}?\n\nThe file is moved to the .trash folder, so you can still get it back.`)) return;
      try {
        content = await api("/api/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: c.slug, id: it.id }) });
        toast("Removed ✓");
        render(); refreshStatus();
      } catch (err) { toast(err.message, true); }
    };

    // drag to reorder
    li.addEventListener("dragstart", (e) => { li.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", it.id); });
    li.addEventListener("dragend", () => { li.classList.remove("dragging"); grid.querySelectorAll(".item").forEach((n) => n.classList.remove("drop-before", "drop-after")); });
    li.addEventListener("dragover", (e) => {
      if ([...e.dataTransfer.types].includes("Files")) return;
      e.preventDefault();
      const r = li.getBoundingClientRect();
      const after = e.clientX > r.left + r.width / 2;
      li.classList.toggle("drop-after", after);
      li.classList.toggle("drop-before", !after);
    });
    li.addEventListener("dragleave", () => li.classList.remove("drop-before", "drop-after"));
    li.addEventListener("drop", (e) => {
      const id = e.dataTransfer.getData("text/plain");
      if (!id || id === it.id) return;
      e.preventDefault();
      const from = c.items.findIndex((x) => x.id === id);
      let to = idx + (li.classList.contains("drop-after") ? 1 : 0);
      if (from < to) to -= 1;
      moveItem(c, from, to);
    });

    grid.appendChild(li);
  });
  if (!c.items.length) grid.innerHTML = '<li class="muted">Nothing here yet — drop some files above.</li>';
}

function moveItem(c, from, to) {
  if (to < 0 || to >= c.items.length || from === to) return;
  const [moved] = c.items.splice(from, 1);
  c.items.splice(to, 0, moved);
  renderGrid(c);
  saveContent("Order saved ✓");
}

// ---------- uploads ----------
function uploadOne(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      xhr.status < 300 ? resolve(data) : reject(new Error(data.error || `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Upload failed — is the admin still running?"));
    xhr.send(file);
  });
}

// ---------- video thumbnails ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Load a video into a hidden <video> that is attached to the page.
// (Safari only hands back real pixels for videos that are in the page; otherwise frames come out black.)
function loadVideo(src) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "320px", opacity: "0", pointerEvents: "none", zIndex: "-1" });
    const timer = setTimeout(() => { v.remove(); reject(new Error("Timed out reading the video.")); }, 30000);
    v.onloadeddata = () => { clearTimeout(timer); resolve(v); };
    v.onerror = () => { clearTimeout(timer); v.remove(); reject(new Error("This browser can't read the video.")); };
    document.body.appendChild(v);
    v.src = src;
  });
}

// Wait until the frame at the new position has actually been decoded and shown.
function nextFrame(v) {
  return new Promise((res) => {
    if (v.requestVideoFrameCallback) {
      let done = false;
      v.requestVideoFrameCallback(() => { done = true; res(); });
      setTimeout(() => { if (!done) res(); }, 300);
    } else setTimeout(res, 150);
  });
}

async function seekTo(v, t) {
  await new Promise((res) => { v.onseeked = res; v.currentTime = Math.max(0.01, Math.min(t, v.duration - 0.05)); });
  await nextFrame(v);
}

// How "interesting" a frame is: brightness + contrast. Pure black frames score ~0.
function frameScore(v) {
  const cv = document.createElement("canvas");
  cv.width = 96;
  cv.height = Math.max(1, Math.round(96 * v.videoHeight / v.videoWidth));
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(v, 0, 0, cv.width, cv.height);
  const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
  let s = 0, s2 = 0;
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; s2 += l * l; }
  const n = d.length / 4, mean = s / n, sd = Math.sqrt(Math.max(0, s2 / n - mean * mean));
  return { mean, sd, score: sd + 0.3 * mean, black: mean < 3 && sd < 3 };
}

function frameToJpeg(v) {
  const scale = Math.min(1, 1600 / v.videoWidth);
  const cv = document.createElement("canvas");
  cv.width = Math.round(v.videoWidth * scale);
  cv.height = Math.round(v.videoHeight * scale);
  cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
  return new Promise((res) => cv.toBlob(res, "image/jpeg", 0.88));
}

// Make a poster JPEG. With no time given, try several points in the video and keep the best-looking frame.
async function capturePoster(src, time = null) {
  const v = await loadVideo(src);
  try {
    let best = time;
    if (best == null) {
      let top = -1;
      for (const f of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) {
        await seekTo(v, v.duration * f);
        const s = frameScore(v);
        if (s.score > top) { top = s.score; best = v.currentTime; }
      }
    }
    await seekTo(v, best);
    if (frameScore(v).black) {
      // Safari sometimes needs the video to actually play before it gives up real pixels.
      try { await v.play(); await sleep(250); v.pause(); } catch {}
      if (frameScore(v).black) return null;
    }
    return { blob: await frameToJpeg(v), time: v.currentTime };
  } finally {
    v.remove();
  }
}

// Width/height of a local file before uploading (so portrait videos keep their full size when converted).
async function videoShape(file) {
  const url = URL.createObjectURL(file);
  try {
    const v = await loadVideo(url);
    const shape = { portrait: v.videoHeight > v.videoWidth };
    v.remove();
    return shape;
  } catch { return { portrait: false }; } finally { URL.revokeObjectURL(url); }
}

async function makePoster(item) {
  const shot = await capturePoster(mediaUrl(item.src)).catch(() => null);
  if (shot) return api(`/api/poster?id=${item.id}`, { method: "POST", body: shot.blob });
  return api(`/api/poster-auto?id=${item.id}`, { method: "POST" }); // macOS Quick Look fallback
}

async function convertVideo(slug, it, btn) {
  btn.disabled = true;
  btn.textContent = "Converting…";
  try {
    const v = await loadVideo(mediaUrl(it.src)).catch(() => null);
    const portrait = v ? v.videoHeight > v.videoWidth : false;
    if (v) v.remove();
    const { item } = await api(`/api/convert?id=${it.id}&portrait=${portrait ? 1 : 0}`, { method: "POST" });
    await makePoster(item);
    content = await api("/api/content");
    renderGrid(cat(slug)); refreshStatus();
    toast("Converted — it now plays in every browser ✓");
  } catch (e) {
    toast(e.message, true);
    btn.disabled = false;
    btn.textContent = "⚠ Fix for all browsers";
  }
}

// Pick-a-frame dialog for a video's thumbnail.
function openThumbPicker(slug, it) {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true" aria-label="Choose thumbnail">
    <h3>Choose thumbnail</h3>
    <video src="${mediaUrl(it.src)}" controls muted playsinline preload="auto"></video>
    <p class="hint">Scrub or play to the frame you want, then click <strong>Use this frame</strong>.</p>
    <div class="modal-actions">
      <button class="ghost auto">Auto-pick best frame</button>
      <span style="flex:1"></span>
      <button class="ghost cancel">Cancel</button>
      <button class="primary use">Use this frame</button>
    </div></div>`;
  document.body.appendChild(m);
  const v = $("video", m);
  const close = () => m.remove();
  m.addEventListener("click", (e) => { if (e.target === m) close(); });
  $(".cancel", m).onclick = close;
  const busy = (on, label) => m.querySelectorAll("button").forEach((b) => { b.disabled = on; if (on && b.classList.contains("use")) b.textContent = label; });
  const finish = async (promise) => {
    try {
      await promise;
      content = await api("/api/content");
      renderGrid(cat(slug)); refreshStatus();
      toast("Thumbnail updated ✓");
      close();
    } catch (e) { toast(e.message, true); busy(false); $(".use", m).textContent = "Use this frame"; }
  };
  $(".use", m).onclick = () => {
    busy(true, "Saving…");
    v.pause();
    finish((async () => {
      let blob = null;
      if (!frameScore(v).black) blob = await frameToJpeg(v);
      else { const shot = await capturePoster(mediaUrl(it.src), v.currentTime); blob = shot && shot.blob; }
      if (!blob) throw new Error("Couldn't capture that frame — try another spot in the video.");
      return api(`/api/poster?id=${it.id}`, { method: "POST", body: blob });
    })());
  };
  $(".auto", m).onclick = () => { busy(true, "Picking…"); finish(makePoster(it)); };
}

async function uploadFiles(slug, files, list) {
  // Upload in reverse so the first file you picked ends up first in the grid.
  for (const file of [...files].reverse()) {
    const li = document.createElement("li");
    const mb = (file.size / 1048576).toFixed(1);
    li.innerHTML = `<span>${esc(file.name)} <span class="muted">(${mb} MB)</span></span><progress max="1" value="0"></progress>`;
    list.prepend(li);
    const bar = $("progress", li);
    try {
      const isVideo = /^video\//.test(file.type) || /\.(mov|mp4|m4v|webm)$/i.test(file.name);
      // Big videos are fine: the admin shrinks them to fit. Other files must already be under 100 MB.
      if (!isVideo && file.size > 95 * 1048576) {
        throw new Error(`${file.name} is ${mb} MB. The site can only hold files under 100 MB; export a smaller version and try again.`);
      }
      const shape = isVideo ? await videoShape(file) : { portrait: false };
      const label = $("span", li);
      const { item, warning, note } = await uploadOne(
        `/api/upload?category=${encodeURIComponent(slug)}&name=${encodeURIComponent(file.name)}&portrait=${shape.portrait ? 1 : 0}`,
        file,
        (p) => {
          bar.value = p;
          if (p >= 1 && isVideo && !li.dataset.prep) { li.dataset.prep = 1; bar.removeAttribute("value"); label.insertAdjacentHTML("beforeend", ' <span class="muted prep">· preparing video for all browsers… (big files can take a few minutes)</span>'); }
        }
      );
      if (item.type === "video") {
        bar.removeAttribute("value");
        await makePoster(item).catch(() => li.insertAdjacentHTML("beforeend", `<span class="error">Uploaded, but no thumbnail could be made. Use 🎞 on the tile to pick one.</span>`));
      }
      if (warning) li.insertAdjacentHTML("beforeend", `<span class="error">${esc(warning)}</span>`);
      $(".prep", li)?.remove();
      if (note) label.insertAdjacentHTML("beforeend", ` <span class="muted">· ${esc(note)}</span>`);
      bar.replaceWith(Object.assign(document.createElement("span"), { className: "done", textContent: "✓ Added" }));
    } catch (e) {
      bar.remove();
      $(".prep", li)?.remove();
      li.insertAdjacentHTML("beforeend", `<span class="error">${esc(e.message)}</span>`);
    }
    content = await api("/api/content");
    if (current === slug) { renderTabs(); renderGrid(cat(slug)); }
  }
  refreshStatus();
  toast("Uploads finished ✓");
}

// ---------- About & Projects ----------
const SLOTS = [
  { key: "photo", label: "Your photo", accept: "image/*,.heic" },
  { key: "resume", label: "Résumé (PDF)", accept: ".pdf" },
  { key: "resumePreview", label: "Résumé preview image", accept: "image/*,.heic" },
  { key: "businessCard", label: "Business card image", accept: "image/*,.heic" },
  { key: "coverLetter", label: "Cover letter (PDF)", accept: ".pdf" },
];

function renderAbout() {
  const view = $("#view");
  view.innerHTML = "";
  view.appendChild($("#tpl-about").content.cloneNode(true));
  const slots = $(".slots", view);
  for (const s of SLOTS) {
    const file = content.about[s.key] || "";
    const isPdf = /\.pdf$/i.test(file);
    const div = document.createElement("div");
    div.className = "slot";
    div.innerHTML = `
      <h3>${s.label}</h3>
      <div class="preview">${!file ? `<span class="muted">None yet</span>` : isPdf ? `<span class="muted">PDF</span>` : `<img src="${mediaUrl(file)}" alt="">`}</div>
      ${file ? `<a href="${mediaUrl(file)}" target="_blank" rel="noopener">Open current ↗</a>` : ""}
      <label class="ghost" style="text-align:center">Replace…<input type="file" accept="${s.accept}" hidden></label>`;
    $("input", div).onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        toast("Uploading…");
        const r = await uploadOne(`/api/upload?slot=${s.key}&name=${encodeURIComponent(f.name)}`, f, () => {});
        content.about = r.about;
        toast(`${s.label} replaced ✓`);
        renderAbout(); refreshStatus();
      } catch (err) { toast(err.message, true); }
    };
    slots.appendChild(div);
  }

  const motion = $("#site-motion");
  motion.checked = content.site.motion !== false;
  motion.onchange = () => {
    content.site.motion = motion.checked;
    saveContent(motion.checked ? "Extra animations on ✓" : "Extra animations off ✓");
  };

  const gfx = $("#site-gallery-fx");
  gfx.checked = content.site.galleryFx !== false;
  gfx.onchange = () => {
    content.site.galleryFx = gfx.checked;
    saveContent(gfx.checked ? "Gallery viewer effects on ✓" : "Gallery viewer effects off ✓");
  };

  const shapes = $("#site-true-shapes");
  shapes.checked = content.site.trueShapes === true;
  shapes.onchange = () => {
    content.site.trueShapes = shapes.checked;
    saveContent(shapes.checked ? "True-shape layout on ✓" : "True-shape layout off ✓");
  };

  const homeHover = $("#site-home-hover");
  homeHover.checked = content.site.homeHover === true;
  homeHover.onchange = () => {
    content.site.homeHover = homeHover.checked;
    saveContent(homeHover.checked ? "Home cards play on hover ✓" : "Home card hover clips off ✓");
  };

  const cinema = $("#site-cinema");
  cinema.checked = content.site.cinema === true;
  cinema.onchange = () => {
    content.site.cinema = cinema.checked;
    saveContent(cinema.checked ? "Cinema mode on ✓" : "Cinema mode off ✓");
  };

  const grain = $("#site-grain");
  grain.checked = content.site.grain === true;
  grain.onchange = () => {
    content.site.grain = grain.checked;
    saveContent(grain.checked ? "Background grain on ✓" : "Background grain off ✓");
  };

  const tilt = $("#site-tilt");
  tilt.checked = content.site.tilt === true;
  tilt.onchange = () => {
    content.site.tilt = tilt.checked;
    saveContent(tilt.checked ? "Card tilt on ✓" : "Card tilt off ✓");
  };

  const gift = $("#site-gift");
  gift.checked = content.site.gift !== false;
  gift.onchange = () => {
    content.site.gift = gift.checked;
    saveContent(gift.checked ? "Gift pop-up on ✓" : "Gift pop-up off ✓");
  };

  [["pageTransitions", "#site-transitions", "Smooth page transitions"], ["nextGallery", "#site-next-gallery", "Next gallery link"],
   ["bigMenu", "#site-big-menu", "Full-screen menu"], ["depth", "#site-depth", "Scroll depth"]].forEach(([key, sel, name]) => {
    const box = $(sel);
    box.checked = content.site[key] === true;
    box.onchange = () => {
      content.site[key] = box.checked;
      saveContent(`${name} ${box.checked ? "on" : "off"} ✓`);
    };
  });


  const bio = $("#about-bio");
  bio.value = content.about.bio || "";
  liveText(bio, (v) => (content.about.bio = v), "Bio saved ✓");

  const sub = $("#proj-subtitle");
  sub.value = content.projects.subtitle;
  liveText(sub, (v) => (content.projects.subtitle = v));
  renderProjects();
  $("#proj-add").onclick = () => {
    content.projects.entries.push({ title: "NEW ROLE — YEAR", body: "" });
    renderProjects();
    saveContent("Entry added ✓");
  };
}

function renderProjects() {
  const ol = $("#proj-list");
  ol.innerHTML = "";
  const entries = content.projects.entries;
  entries.forEach((e, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<div class="proj-row">
      <input value="${esc(e.title)}" aria-label="Title">
      <div class="proj-btns">
        <button class="up" title="Move up" aria-label="Move up">↑</button>
        <button class="down" title="Move down" aria-label="Move down">↓</button>
        <button class="rm" title="Remove" aria-label="Remove">✕</button>
      </div>
      <textarea aria-label="Description">${esc(e.body)}</textarea>
      <div class="proj-media"></div>
    </div>`;
    renderLinked(e, $(".proj-media", li));
    liveText($("input", li), (v) => (e.title = v));
    liveText($("textarea", li), (v) => (e.body = v));
    const swap = (j) => { if (j < 0 || j >= entries.length) return; [entries[i], entries[j]] = [entries[j], entries[i]]; renderProjects(); saveContent("Order saved ✓"); };
    $(".up", li).onclick = () => swap(i - 1);
    $(".down", li).onclick = () => swap(i + 1);
    $(".rm", li).onclick = () => { if (confirm(`Remove “${e.title}”?`)) { entries.splice(i, 1); renderProjects(); saveContent("Removed ✓"); } };
    ol.appendChild(li);
  });
}

// Linked media on a Projects entry: pieces already in a gallery, shown inside that entry's dropdown.
const findItem = (id) => {
  for (const c of content.categories) {
    const it = c.items.find((x) => x.id === id);
    if (it) return { it, c };
  }
  return null;
};

function renderLinked(e, box) {
  const linked = (e.media || []).map(findItem).filter(Boolean);
  box.innerHTML = `${linked.map(({ it, c }, k) => `<span class="pm-item" title="${esc(c.title)}${it.title ? " — " + esc(it.title) : ""}">
      ${it.thumb ? `<img src="${mediaUrl(it.thumb)}" alt="" loading="lazy">` : `<span class="pm-none">${esc(it.type)}</span>`}
      ${it.type === "video" ? '<span class="pm-badge">▶</span>' : ""}
      <button class="pm-left" data-k="${k}" title="Move left" aria-label="Move left">‹</button>
      <button class="pm-rm" data-k="${k}" title="Unlink" aria-label="Unlink">✕</button>
    </span>`).join("")}
    <button class="ghost pm-add">${linked.length ? "Change media" : "+ Link media"}</button>`;
  const ids = linked.map(({ it }) => it.id);
  const commit = (next, msg) => { e.media = next; renderLinked(e, box); saveContent(msg); };
  box.querySelectorAll(".pm-rm").forEach((b) => (b.onclick = () => commit(ids.filter((_, k) => k !== +b.dataset.k), "Unlinked ✓")));
  box.querySelectorAll(".pm-left").forEach((b) => (b.onclick = () => {
    const k = +b.dataset.k;
    if (k === 0) return;
    const next = [...ids];
    [next[k - 1], next[k]] = [next[k], next[k - 1]];
    commit(next, "Order saved ✓");
  }));
  $(".pm-add", box).onclick = () => openMediaPicker(ids, (next) => commit(next, next.length ? "Media linked ✓" : "Media unlinked ✓"));
}

function openMediaPicker(current, done) {
  const chosen = [...current];
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-box picker-box" role="dialog" aria-modal="true" aria-label="Link media">
    <h3>Link media to this entry</h3>
    <p class="hint">Click pieces to add or remove them. They show up inside this entry's dropdown, in the order you pick them.
    To link something new, upload it to a gallery first.</p>
    <div class="picker-groups">${content.categories.map((c) => `<section>
      <h4>${esc(c.title)}</h4>
      <div class="picker-grid">${c.items.map((it) => `<button class="pick" data-id="${esc(it.id)}" title="${esc(it.title || "")}">
        ${it.thumb ? `<img src="${mediaUrl(it.thumb)}" alt="" loading="lazy">` : `<span class="pm-none">${esc(it.type)}</span>`}
        ${it.type === "video" ? '<span class="pm-badge">▶</span>' : ""}<span class="pick-num"></span></button>`).join("")}</div>
    </section>`).join("")}</div>
    <div class="modal-actions">
      <span class="picker-count hint"></span>
      <span style="flex:1"></span>
      <button class="ghost cancel">Cancel</button>
      <button class="primary use">Done</button>
    </div></div>`;
  document.body.appendChild(m);
  const paint = () => {
    m.querySelectorAll(".pick").forEach((b) => {
      const n = chosen.indexOf(b.dataset.id);
      b.classList.toggle("on", n >= 0);
      $(".pick-num", b).textContent = n >= 0 ? n + 1 : "";
    });
    $(".picker-count", m).textContent = `${chosen.length} linked`;
  };
  m.querySelectorAll(".pick").forEach((b) => (b.onclick = () => {
    const n = chosen.indexOf(b.dataset.id);
    if (n >= 0) chosen.splice(n, 1);
    else if (chosen.length < 24) chosen.push(b.dataset.id);
    else toast("Up to 24 pieces per entry.", true);
    paint();
  }));
  const close = () => m.remove();
  m.addEventListener("click", (ev) => { if (ev.target === m) close(); });
  $(".cancel", m).onclick = close;
  $(".use", m).onclick = () => { close(); done(chosen); };
  paint();
}

// ---------- publish ----------
async function refreshStatus() {
  try {
    const s = await api("/api/status");
    const btn = $("#publish");
    const label = $("#publish-status");
    if (!s.connected) {
      btn.disabled = true;
      label.textContent = "Not connected to GitHub yet";
    } else {
      btn.disabled = !s.unpublished;
      label.textContent = s.unpublished ? "You have unpublished changes" : "Everything is published";
    }
  } catch {}
}

$("#publish").onclick = async () => {
  const btn = $("#publish");
  btn.disabled = true;
  btn.textContent = "Publishing…";
  try {
    // Save anything still being typed, and wait for every save to finish, before publishing.
    await flushText();
    await saving;
    const r = await api("/api/publish", { method: "POST" });
    toast(r.message);
  } catch (e) {
    toast(e.message, true);
  }
  btn.textContent = "Publish";
  refreshStatus();
};

// When you come back to this window, pick up changes made in another window (if you have nothing unsaved here).
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !content || pendingText.size) return;
  try {
    const fresh = await api("/api/content");
    if (fresh.rev !== content.rev) { content = fresh; render(); refreshStatus(); }
  } catch {}
});

// ---------- start ----------
(async () => {
  content = await api("/api/content");
  const hash = location.hash.slice(1);
  current = hash === "about" || content.categories.some((c) => c.slug === hash) ? hash : content.categories[0].slug;
  render();
  refreshStatus();
})();
