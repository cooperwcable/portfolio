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
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const cat = (slug) => content.categories.find((c) => c.slug === slug);

async function saveContent(msg = "Saved ✓") {
  try {
    content = await api("/api/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categories: content.categories.map((c) => ({ slug: c.slug, cover: c.cover, items: c.items.map((i) => ({ id: i.id, title: i.title })) })),
        projects: content.projects,
      }),
    });
    toast(msg);
    refreshStatus();
  } catch (e) {
    toast(e.message, true);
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
      <div class="thumb">${thumb}<span class="badge">${it.type}</span>${isCover ? '<span class="cover-flag">★ Home cover</span>' : ""}<span class="pos">${idx + 1}</span></div>
      <input class="title" placeholder="Caption (optional)" value="${esc(it.title)}" aria-label="Caption">
      <div class="actions">
        <button class="left" title="Move earlier" aria-label="Move earlier">←</button>
        <button class="right" title="Move later" aria-label="Move later">→</button>
        <button class="cover ${isCover ? "is-cover" : ""}" title="Use as home page cover" aria-label="Use as home page cover">★</button>
        <select class="move" aria-label="Move to another category"><option value="">Move…</option>${others}</select>
        <button class="del" title="Remove" aria-label="Remove">🗑</button>
      </div>`;

    $(".title", li).addEventListener("change", (e) => { it.title = e.target.value; saveContent(); });
    $(".left", li).onclick = () => moveItem(c, idx, idx - 1);
    $(".right", li).onclick = () => moveItem(c, idx, idx + 1);
    $(".cover", li).onclick = () => { c.cover = it.thumb || it.poster || it.src; saveContent("Home page cover updated ✓").then(() => renderGrid(cat(c.slug))); };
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

// Grab a frame from a video file in the browser to use as its thumbnail.
function grabPoster(file) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const objUrl = URL.createObjectURL(file);
    const done = (blob) => { URL.revokeObjectURL(objUrl); resolve(blob); };
    const timer = setTimeout(() => done(null), 20000);
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.onerror = () => { clearTimeout(timer); done(null); };
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 0) * 0.1); };
    v.onseeked = () => {
      const scale = Math.min(1, 1600 / v.videoWidth);
      const cv = document.createElement("canvas");
      cv.width = Math.round(v.videoWidth * scale);
      cv.height = Math.round(v.videoHeight * scale);
      if (!cv.width || !cv.height) { clearTimeout(timer); return done(null); }
      cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
      cv.toBlob((b) => { clearTimeout(timer); done(b); }, "image/jpeg", 0.85);
    };
    v.src = objUrl;
  });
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
      if (file.size > 95 * 1048576) {
        throw new Error(`${file.name} is ${mb} MB. GitHub only accepts files under 100 MB; export a smaller version (e.g. 1080p H.264 MP4) and try again.`);
      }
      const { item } = await uploadOne(`/api/upload?category=${encodeURIComponent(slug)}&name=${encodeURIComponent(file.name)}`, file, (p) => (bar.value = p));
      if (item.type === "video") {
        bar.removeAttribute("value"); // indeterminate while making the thumbnail
        const poster = await grabPoster(file);
        if (poster) await api(`/api/poster?id=${item.id}`, { method: "POST", body: poster });
        else li.insertAdjacentHTML("beforeend", `<span class="error">Uploaded, but this browser couldn't read the video to make a thumbnail. It may not play on the site either. Export it as MP4 (H.264) for the best results.</span>`);
      }
      bar.replaceWith(Object.assign(document.createElement("span"), { className: "done", textContent: "✓ Added" }));
    } catch (e) {
      bar.remove();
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
    const file = content.about[s.key];
    const isPdf = /\.pdf$/i.test(file);
    const div = document.createElement("div");
    div.className = "slot";
    div.innerHTML = `
      <h3>${s.label}</h3>
      <div class="preview">${isPdf ? `<span class="muted">PDF</span>` : `<img src="${mediaUrl(file)}" alt="">`}</div>
      <a href="${mediaUrl(file)}" target="_blank" rel="noopener">Open current ↗</a>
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

  const sub = $("#proj-subtitle");
  sub.value = content.projects.subtitle;
  sub.onchange = () => { content.projects.subtitle = sub.value; saveContent(); };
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
    </div>`;
    $("input", li).onchange = (ev) => { e.title = ev.target.value; saveContent(); };
    $("textarea", li).onchange = (ev) => { e.body = ev.target.value; saveContent(); };
    const swap = (j) => { if (j < 0 || j >= entries.length) return; [entries[i], entries[j]] = [entries[j], entries[i]]; renderProjects(); saveContent("Order saved ✓"); };
    $(".up", li).onclick = () => swap(i - 1);
    $(".down", li).onclick = () => swap(i + 1);
    $(".rm", li).onclick = () => { if (confirm(`Remove “${e.title}”?`)) { entries.splice(i, 1); renderProjects(); saveContent("Removed ✓"); } };
    ol.appendChild(li);
  });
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
    const r = await api("/api/publish", { method: "POST" });
    toast(r.message);
  } catch (e) {
    toast(e.message, true);
  }
  btn.textContent = "Publish";
  refreshStatus();
};

// ---------- start ----------
(async () => {
  content = await api("/api/content");
  const hash = location.hash.slice(1);
  current = hash === "about" || content.categories.some((c) => c.slug === hash) ? hash : content.categories[0].slug;
  render();
  refreshStatus();
})();
