// Local admin for the portfolio. Runs only on this computer (127.0.0.1).
//   Admin:   http://localhost:4321/admin
//   Preview: http://localhost:4321/
// No npm install needed: uses only Node's built-in modules + macOS `sips` for thumbnails.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { pipeline } = require("stream");
const { build } = require("../build");

const PORT = Number(process.env.PORT) || 4321;
const ROOT = path.resolve(__dirname, "..");
const PUBLIC = path.join(ROOT, "public");
const ADMIN = __dirname;
const CONTENT_FILE = path.join(ROOT, "content.json");
const TRASH = path.join(ROOT, ".trash");

const IMAGE = ["jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif", "tif", "tiff"];
const CONVERT_TO_JPG = ["heic", "heif", "tif", "tiff"]; // formats browsers can't show
const VIDEO = ["mp4", "mov", "m4v", "webm"];
const PDF = ["pdf"];
const ABOUT_SLOTS = {
  resume: { dir: "media/docs", types: PDF },
  coverLetter: { dir: "media/docs", types: PDF },
  businessCard: { dir: "media/site", types: IMAGE },
  resumePreview: { dir: "media/site", types: IMAGE },
  photo: { dir: "media/site", types: IMAGE },
};

let content = JSON.parse(fs.readFileSync(CONTENT_FILE, "utf8"));
// Revision number: goes up on every change. An admin window must send the revision it loaded, so an old
// window (opened before other changes were made) can't save over newer work.
let rev = Date.now();
const withRev = () => ({ ...content, rev });

function save() {
  rev++;
  fs.writeFileSync(CONTENT_FILE + ".tmp", JSON.stringify(content, null, 2));
  fs.renameSync(CONTENT_FILE + ".tmp", CONTENT_FILE);
  build(content);
}

const run = (cmd, args, opts = {}) =>
  new Promise((resolve) =>
    execFile(cmd, args, { cwd: ROOT, maxBuffer: 10 * 1024 * 1024, ...opts }, (err, stdout, stderr) =>
      resolve({ ok: !err, out: (stdout + stderr).trim() })
    )
  );

const pub = (rel) => path.join(PUBLIC, rel);
const extOf = (name) => path.extname(name).slice(1).toLowerCase();
const kindOf = (ext) => (IMAGE.includes(ext) ? "image" : VIDEO.includes(ext) ? "video" : PDF.includes(ext) ? "pdf" : null);

function safeName(original) {
  const ext = extOf(original);
  const base = path
    .basename(original, path.extname(original))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "file";
  return `${base}-${crypto.randomBytes(3).toString("hex")}.${ext}`;
}

async function makeThumb(srcRel, category) {
  const name = path.basename(srcRel, path.extname(srcRel)).replace(/-poster$/, "") + ".jpg";
  const thumbRel = `media/${category}/thumbs/${name}`;
  fs.mkdirSync(path.dirname(pub(thumbRel)), { recursive: true });
  const r = await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", "-Z", "900", pub(srcRel), "--out", pub(thumbRel)]);
  return r.ok && fs.existsSync(pub(thumbRel)) ? thumbRel : null;
}

// ---------- video helpers ----------
// A video plays in every browser only if it's an MP4 with H.264 video (8-bit, baseline/main/high profile).
// iPhone / Final Cut exports are often HEVC (H.265) or ProRes, which only Safari handles reliably.
function isWebSafeVideo(abs) {
  if (!/\.(mp4|m4v)$/i.test(abs)) return false;
  const d = fs.readFileSync(abs);
  const i = d.indexOf("avcC");
  if (i < 0 || d.indexOf("hvcC") >= 0) return false; // no H.264, or HEVC present
  return [66, 77, 100].includes(d[i + 5]); // baseline / main / high (8-bit)
}

// GitHub refuses files of 100 MB or more, so everything published stays a little under that.
const MAX_BYTES = 95 * 1048576;
const sizeOf = (rel) => fs.statSync(pub(rel)).size;
const mb = (n) => (n / 1048576).toFixed(0) + " MB";

// Convert to H.264 MP4 with macOS's built-in avconvert. Landscape videos are capped at 1920x1080;
// portrait videos at 1080x1920 (the 4K preset caps the long side at 2160, so they aren't shrunk).
// If the result is still too big for GitHub, step down in size (720p, then 540p) until it fits.
async function toWebMp4(rel, portrait) {
  const out = rel.replace(/\.[^.]+$/, "") + (/\.mp4$/i.test(rel) ? "-web" : "") + ".mp4";
  const steps = portrait
    ? [["Preset3840x2160", "1080p"], ["Preset1920x1080", "720p"], ["Preset1280x720", "540p"]]
    : [["Preset1920x1080", "1080p"], ["Preset1280x720", "720p"], ["Preset960x540", "540p"]];
  for (const [preset, label] of steps) {
    const r = await run("avconvert", ["--source", pub(rel), "--preset", preset, "--output", pub(out), "--replace"], { timeout: 60 * 60 * 1000 });
    if (!r.ok || !fs.existsSync(pub(out)) || !isWebSafeVideo(pub(out))) {
      if (fs.existsSync(pub(out))) fs.unlinkSync(pub(out));
      return { ok: false, rel, error: r.out };
    }
    const size = sizeOf(out);
    if (size <= MAX_BYTES) {
      moveToTrash(rel); // keep the original in .trash, not in the published site
      return { ok: true, rel: out, note: `Converted to a ${label} MP4 (${mb(size)}).` };
    }
  }
  const size = sizeOf(out);
  fs.unlinkSync(pub(out));
  return { ok: false, rel, tooBig: true, error: `Even shrunk to 540p this video is ${mb(size)}, and the site can only hold files under 100 MB. Trim it shorter and try again.` };
}

// Fallback thumbnail using macOS Quick Look, for when the browser can't capture a frame.
async function quickLookPoster(rel) {
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "ql-"));
  await run("qlmanage", ["-t", "-s", "1600", "-o", tmp, pub(rel)], { timeout: 60 * 1000 });
  const png = fs.readdirSync(tmp).find((f) => f.endsWith(".png"));
  if (!png) return null;
  const poster = rel.replace(/\.[^.]+$/, "-poster.jpg");
  const r = await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "85", path.join(tmp, png), "--out", pub(poster)]);
  fs.rmSync(tmp, { recursive: true, force: true });
  return r.ok ? poster : null;
}

function receiveFile(req, destAbs) {
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });
  return new Promise((resolve, reject) =>
    pipeline(req, fs.createWriteStream(destAbs), (err) => (err ? reject(err) : resolve()))
  );
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
      if (body.length > 5e6) req.destroy();
    });
    req.on("end", () => {
      try { resolve(JSON.parse(body || "{}")); } catch (e) { reject(e); }
    });
  });
}

function moveToTrash(rel) {
  if (!rel) return;
  const abs = pub(rel);
  if (!abs.startsWith(PUBLIC + path.sep) || !fs.existsSync(abs)) return;
  const dest = path.join(TRASH, new Date().toISOString().slice(0, 10), rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.renameSync(abs, dest);
}

const isUsedElsewhere = (rel) =>
  JSON.stringify(content).split(`"${rel}"`).length > 1;

const findCategory = (slug) => content.categories.find((c) => c.slug === slug);

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

const MIME = {
  html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript", json: "application/json",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif",
  svg: "image/svg+xml", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", pdf: "application/pdf",
};

// Static files, with byte-range support so videos can be scrubbed.
function serveStatic(req, res, baseDir, relPath) {
  let rel = decodeURIComponent(relPath).replace(/^\/+/, "");
  if (rel === "" || rel.endsWith("/")) rel += "index.html";
  const abs = path.join(baseDir, rel);
  if (!abs.startsWith(baseDir + path.sep) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("Not found");
  }
  const size = fs.statSync(abs).size;
  const type = MIME[extOf(abs)] || "application/octet-stream";
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
    return fs.createReadStream(abs, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, "Content-Length": size });
  fs.createReadStream(abs).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  const p = u.pathname;
  try {
    // Only accept requests addressed to this machine (blocks DNS-rebinding tricks).
    const host = (req.headers.host || "").split(":")[0];
    if (!["localhost", "127.0.0.1"].includes(host)) return send(res, 403, { error: "Forbidden" });
    if (req.method !== "GET" && req.headers.origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin))
      return send(res, 403, { error: "Forbidden" });

    if (p === "/api/content" && req.method === "GET") return send(res, 200, withRev());

    // Save order / titles / covers / projects. Only known fields are accepted.
    if (p === "/api/content" && req.method === "PUT") {
      const next = await readJson(req);
      if (next.rev !== rev)
        return send(res, 409, { stale: true, error: "This admin page is out of date (changes were made in another window). Reload the page (⌘R) and redo your last change." });
      for (const nc of next.categories || []) {
        const c = findCategory(nc.slug);
        if (!c) continue;
        const byId = new Map(c.items.map((i) => [i.id, i]));
        const ordered = nc.items.map((ni) => byId.get(ni.id)).filter(Boolean);
        if (ordered.length !== c.items.length) return send(res, 409, { error: "Out of date — reload the page." });
        nc.items.forEach((ni, idx) => (ordered[idx].title = String(ni.title || "").slice(0, 200)));
        c.items = ordered;
        if (typeof nc.cover === "string") c.cover = nc.cover;
      }
      if (next.site) {
        for (const k of ["name", "tagline", "email", "linkedin"]) if (typeof next.site[k] === "string") content.site[k] = next.site[k];
        if (typeof next.site.motion === "boolean") content.site.motion = next.site.motion;
        if (typeof next.site.galleryFx === "boolean") content.site.galleryFx = next.site.galleryFx;
        if (typeof next.site.trueShapes === "boolean") content.site.trueShapes = next.site.trueShapes;
        if (typeof next.site.homeHover === "boolean") content.site.homeHover = next.site.homeHover;
        if (typeof next.site.cinema === "boolean") content.site.cinema = next.site.cinema;
        if (typeof next.site.grain === "boolean") content.site.grain = next.site.grain;
        if (typeof next.site.tilt === "boolean") content.site.tilt = next.site.tilt;
        if (typeof next.site.pageTransitions === "boolean") content.site.pageTransitions = next.site.pageTransitions;
        if (typeof next.site.nextGallery === "boolean") content.site.nextGallery = next.site.nextGallery;
        if (typeof next.site.bigMenu === "boolean") content.site.bigMenu = next.site.bigMenu;
        if (typeof next.site.depth === "boolean") content.site.depth = next.site.depth;
        if (typeof next.site.homeZoom === "boolean") content.site.homeZoom = next.site.homeZoom;
      }
      if (next.about && typeof next.about.bio === "string") content.about.bio = next.about.bio.slice(0, 5000);
      if (next.projects && Array.isArray(next.projects.entries)) {
        content.projects.subtitle = String(next.projects.subtitle || "");
        // Linked media: ids of pieces already in a gallery (only ones that still exist are kept).
        const known = new Set(content.categories.flatMap((c) => c.items.map((i) => i.id)));
        content.projects.entries = next.projects.entries.map((e) => {
          const out = { title: String(e.title || ""), body: String(e.body || "") };
          const media = Array.isArray(e.media) ? [...new Set(e.media.map(String))].filter((id) => known.has(id)).slice(0, 24) : [];
          if (media.length) out.media = media;
          return out;
        });
      }
      save();
      return send(res, 200, withRev());
    }

    // Upload a file: raw body, ?category=slug&name=original.ext  (or ?slot=resume etc. for the About page)
    if (p === "/api/upload" && req.method === "POST") {
      const original = u.searchParams.get("name") || "file";
      let ext = extOf(original);
      const slot = u.searchParams.get("slot");

      if (slot) {
        const s = ABOUT_SLOTS[slot];
        if (!s || !s.types.includes(ext)) return send(res, 400, { error: `That slot needs a ${s ? s.types.join("/") : "valid"} file.` });
        let rel = `${s.dir}/${safeName(original)}`;
        await receiveFile(req, pub(rel));
        if (CONVERT_TO_JPG.includes(ext)) {
          const jpg = rel.replace(/\.[^.]+$/, ".jpg");
          await run("sips", ["-s", "format", "jpeg", pub(rel), "--out", pub(jpg)]);
          fs.unlinkSync(pub(rel));
          rel = jpg;
        }
        const old = content.about[slot];
        content.about[slot] = rel;
        if (old && !isUsedElsewhere(old)) moveToTrash(old);
        save();
        return send(res, 200, { about: content.about });
      }

      const cat = findCategory(u.searchParams.get("category"));
      const kind = kindOf(ext);
      if (!cat) return send(res, 400, { error: "Unknown category." });
      if (!kind) return send(res, 400, { error: `“${original}” isn't a supported file type.` });

      let rel = `media/${cat.slug}/${safeName(original)}`;
      await receiveFile(req, pub(rel));
      if (kind === "image" && CONVERT_TO_JPG.includes(ext)) {
        const jpg = rel.replace(/\.[^.]+$/, ".jpg");
        const r = await run("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "90", pub(rel), "--out", pub(jpg)]);
        if (r.ok) { fs.unlinkSync(pub(rel)); rel = jpg; }
      }
      let warning, note;
      const reject = (msg) => { fs.unlinkSync(pub(rel)); return send(res, 400, { error: msg }); }; // your original file is untouched
      if (kind === "video" && (!isWebSafeVideo(pub(rel)) || sizeOf(rel) > MAX_BYTES)) {
        const conv = await toWebMp4(rel, u.searchParams.get("portrait") === "1");
        if (conv.ok) { rel = conv.rel; note = conv.note; }
        else if (conv.tooBig) return reject(conv.error);
        else if (sizeOf(rel) > MAX_BYTES) return reject(`“${original}” is ${mb(sizeOf(rel))} and couldn't be shrunk. Export it as a 1080p H.264 MP4 under 100 MB and try again.`);
        else warning = "This video couldn't be converted to MP4, so it may only play in Safari. Try exporting it as H.264 MP4.";
      }
      if (kind !== "video" && sizeOf(rel) > MAX_BYTES) return reject(`“${original}” is ${mb(sizeOf(rel))}. The site can only hold files under 100 MB; export a smaller version and try again.`);
      const item = { id: crypto.randomBytes(5).toString("hex"), type: kind, src: rel, title: "" };
      if (kind !== "video") item.thumb = (await makeThumb(rel, cat.slug)) || (kind === "image" ? rel : undefined);
      const position = u.searchParams.get("position") === "end" ? "end" : "start";
      position === "end" ? cat.items.push(item) : cat.items.unshift(item);
      save();
      return send(res, 200, { item, category: cat.slug, warning, note });
    }

    const findVideo = (id) => {
      const cat = content.categories.find((c) => c.items.some((i) => i.id === id && i.type === "video"));
      return cat ? { cat, item: cat.items.find((i) => i.id === id) } : {};
    };

    // Swap in a new poster/thumbnail. Old files go to .trash; new names avoid stale browser caches.
    async function setPoster(cat, item, posterRel) {
      const oldFiles = [item.poster, item.thumb];
      const wasCover = cat.cover && oldFiles.includes(cat.cover);
      item.poster = posterRel;
      item.thumb = (await makeThumb(posterRel, cat.slug)) || posterRel;
      if (wasCover) cat.cover = item.thumb;
      for (const f of oldFiles) if (f && f !== item.poster && f !== item.thumb && !isUsedElsewhere(f)) moveToTrash(f);
      save();
    }

    // Poster frame for a video (the browser grabs it and sends a JPEG).
    if (p === "/api/poster" && req.method === "POST") {
      const { cat, item } = findVideo(u.searchParams.get("id"));
      if (!item) return send(res, 404, { error: "Video not found." });
      const rel = item.src.replace(/\.[^.]+$/, `-poster-${crypto.randomBytes(2).toString("hex")}.jpg`);
      await receiveFile(req, pub(rel));
      await setPoster(cat, item, rel);
      return send(res, 200, { item });
    }

    // Fallback: let macOS Quick Look make the poster (used if the browser can't read the video).
    if (p === "/api/poster-auto" && req.method === "POST") {
      const { cat, item } = findVideo(u.searchParams.get("id"));
      if (!item) return send(res, 404, { error: "Video not found." });
      const rel = await quickLookPoster(item.src);
      if (!rel) return send(res, 500, { error: "Couldn't make a thumbnail for this video." });
      const named = rel.replace(/\.jpg$/, `-${crypto.randomBytes(2).toString("hex")}.jpg`);
      fs.renameSync(pub(rel), pub(named));
      await setPoster(cat, item, named);
      return send(res, 200, { item });
    }

    // Convert an existing video to a format every browser can play.
    if (p === "/api/convert" && req.method === "POST") {
      const { item } = findVideo(u.searchParams.get("id"));
      if (!item) return send(res, 404, { error: "Video not found." });
      if (isWebSafeVideo(pub(item.src))) return send(res, 200, { item, unchanged: true });
      const conv = await toWebMp4(item.src, u.searchParams.get("portrait") === "1");
      if (!conv.ok) return send(res, conv.tooBig ? 400 : 500, { error: conv.tooBig ? conv.error : "Conversion failed: " + conv.error });
      item.src = conv.rel;
      save();
      return send(res, 200, { item });
    }

    // Remove an item (files go to .trash/, not permanently deleted).
    if (p === "/api/delete" && req.method === "POST") {
      const { category, id } = await readJson(req);
      const cat = findCategory(category);
      const item = cat && cat.items.find((i) => i.id === id);
      if (!item) return send(res, 404, { error: "Not found." });
      cat.items = cat.items.filter((i) => i.id !== id);
      if (cat.cover && [item.thumb, item.poster, item.src].includes(cat.cover)) cat.cover = "";
      for (const f of new Set([item.src, item.thumb, item.poster])) if (f && !isUsedElsewhere(f)) moveToTrash(f);
      save();
      return send(res, 200, withRev());
    }

    // Move an item to another category.
    if (p === "/api/move" && req.method === "POST") {
      const { from, to, id } = await readJson(req);
      const a = findCategory(from), b = findCategory(to);
      const item = a && a.items.find((i) => i.id === id);
      if (!item || !b) return send(res, 404, { error: "Not found." });
      a.items = a.items.filter((i) => i.id !== id);
      b.items.unshift(item);
      save();
      return send(res, 200, withRev());
    }

    if (p === "/api/status" && req.method === "GET") {
      const remote = await run("git", ["remote", "get-url", "origin"]);
      const changes = await run("git", ["status", "--porcelain"]);
      return send(res, 200, { connected: remote.ok, remote: remote.ok ? remote.out : null, unpublished: changes.ok && changes.out.length > 0 });
    }

    // Publish: commit everything and push to GitHub; the host redeploys automatically.
    if (p === "/api/publish" && req.method === "POST") {
      const remote = await run("git", ["remote", "get-url", "origin"]);
      if (!remote.ok) return send(res, 400, { error: "This portfolio isn't connected to GitHub yet, so there's nowhere to publish to." });
      await run("git", ["add", "-A"]);
      const stamp = new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
      const commit = await run("git", ["commit", "-m", `Portfolio update — ${stamp}`]);
      if (!commit.ok && !/nothing to commit/.test(commit.out)) return send(res, 500, { error: commit.out });
      const push = await run("git", ["push"], { timeout: 10 * 60 * 1000 });
      if (!push.ok) return send(res, 500, { error: push.out });
      return send(res, 200, { ok: true, message: "Published! Your live site updates in a minute or two." });
    }

    if (p === "/admin") { res.writeHead(302, { Location: "/admin/" }); return res.end(); }
    if (p.startsWith("/admin/")) return serveStatic(req, res, ADMIN, p.slice("/admin/".length));
    return serveStatic(req, res, PUBLIC, p);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: String(err.message || err) });
  }
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.log(`Admin is already running at http://localhost:${PORT}/admin/`);
    process.exit(0);
  }
  throw err;
});

server.listen(PORT, "127.0.0.1", () => {
  build(content);
  console.log(`\n  Portfolio admin:  http://localhost:${PORT}/admin/`);
  console.log(`  Site preview:     http://localhost:${PORT}/\n`);
  console.log("  Keep this window open while you work. Close it to stop the admin.\n");
});
