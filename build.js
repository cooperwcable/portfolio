// Builds the static site in public/ from content.json.
// Run directly with `node build.js`, or let the admin run it for you on every change.
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Width ÷ height of a JPEG (read from its header), for the true-shape gallery layout. 1 if unknown.
function jpegAspect(file) {
  try {
    const d = fs.readFileSync(file);
    let i = 2;
    while (i + 9 < d.length && d[i] === 0xff) {
      const m = d[i + 1];
      const len = d.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
        const h = d.readUInt16BE(i + 5), w = d.readUInt16BE(i + 7);
        return w && h ? Math.round((w / h) * 1000) / 1000 : 1;
      }
      i += 2 + len;
    }
  } catch {}
  return 1;
}

// Encode each path segment so file names with spaces etc. still work.
const url = (p = "") => p.split("/").map(encodeURIComponent).join("/");

function build(content) {
  const { site, categories, projects, about } = content;
  // Add a fingerprint of each file to its address (e.g. main.js?v=3f2a91c0), so browsers and phones fetch the
  // new version as soon as it changes instead of using a cached old copy.
  const ver = (f) => `${f}?v=${require("crypto").createHash("sha1").update(fs.readFileSync(path.join(PUBLIC, f))).digest("hex").slice(0, 8)}`;
  // Extra animations (css/motion.css + js/motion.js). Switch in the admin: About & Projects → Site settings.
  const motion = site.motion !== false;
  // Gallery viewer effects (css/gallery-fx.css + js/gallery-fx.js), only on gallery pages. Separate switch.
  const galleryFx = site.galleryFx !== false;
  const galleryFiles = new Set(categories.map((c) => `${c.slug}.html`));
  // True-shape layout (pieces at their real proportions, staggered). Separate switch, off unless turned on.
  const trueShapes = site.trueShapes === true;
  // Home cards play a short clip on hover (css/home-hover.css + js/home-hover.js). Off unless turned on.
  const homeHover = site.homeHover === true;
  // Cinema mode: video-heavy galleries dim to near-black as you scroll into the work. Off unless turned on.
  const cinema = site.cinema === true;
  // Subtle grain on the tan background (css/grain.css). Off unless turned on.
  const grain = site.grain === true;
  // Card tilt on the home page (css/tilt.css + js/tilt.js). Off unless turned on.
  const tilt = site.tilt === true;
  // Gift pop-up on the home page, first visit only (css/gift.css + js/gift.js). On unless turned off.
  const gift = site.gift !== false && fs.existsSync(path.join(PUBLIC, "media/site/gift-photo.jpg"));
  // Smooth page transitions (css/transitions.css). Off unless turned on.
  const transitions = site.pageTransitions === true;
  // "Next gallery" link at the end of each gallery. Off unless turned on.
  const nextGallery = site.nextGallery === true;
  // Full-screen menu with previews (css/big-menu.css + js/big-menu.js). Off unless turned on.
  const bigMenu = site.bigMenu === true;
  // Subtle scroll depth on gallery pages (js/depth.js). Off unless turned on.
  const depth = site.depth === true;
  // Name shared by a home card's title and the matching page title, so transitions can morph one into the other.
  const vt = (slug) => (transitions ? ` style="view-transition-name: t-${slug}"` : "");
  const cinemaFiles = new Set(
    categories.filter((c) => c.items.length && c.items.filter((i) => i.type === "video").length * 2 >= c.items.length).map((c) => `${c.slug}.html`)
  );
  // Clip for a home card: the category's hoverVideo, else the video whose thumbnail is the cover.
  const hoverClip = (c) => {
    if (c.hoverVideo && fs.existsSync(path.join(PUBLIC, c.hoverVideo))) return c.hoverVideo;
    const match = c.items.find((i) => i.type === "video" && (i.thumb === c.cover || i.poster === c.cover));
    return match ? match.src : "";
  };

  const pages = [
    ...categories.map((c) => ({ file: `${c.slug}.html`, title: c.title })),
    { file: "projects.html", title: "Projects / Experience" },
    { file: "about.html", title: "About Me" },
  ];

  const previewFor = (file) => {
    const c = categories.find((x) => `${x.slug}.html` === file);
    if (c) return c.cover || (c.items[0] && c.items[0].thumb) || "";
    if (file === "about.html") return about.photo || "";
    if (file === "projects.html") {
      const id = (projects.entries.find((e) => (e.media || []).length) || {}).media?.[0];
      const hit = id && categories.flatMap((x) => x.items).find((it) => it.id === id);
      return hit ? hit.thumb || "" : "";
    }
    return "";
  };
  const header = (current) => `<header class="site-header${bigMenu ? " has-big-menu" : ""}"><div class="wrap">
  <a class="logo" href="index.html" aria-label="${esc(site.name)} — home"><img src="media/site/logo-cc.png" alt="${esc(site.name)} logo" width="78" height="53"></a>
  <div class="header-end">
  <nav class="nav" aria-label="Site"><button class="menu-toggle menu-close" aria-label="Close menu">Close</button><ul>
${pages.map((p) => `    <li><a href="${p.file}"${p.file === current ? ' aria-current="page"' : ""}${bigMenu && previewFor(p.file) ? ` data-preview="${url(previewFor(p.file))}"` : ""}>${esc(p.title)}</a></li>`).join("\n")}
  </ul></nav>
  <a class="contact-btn" href="mailto:${esc(site.email)}" data-contact>Contact</a>
  <button class="menu-toggle" aria-label="Open menu">Menu</button>
  </div>
</div></header>`;

  // "Let's work together" section at the bottom of every page, plus the small card the header's
  // Contact button opens (email address, Copy button, and a link that opens the mail app).
  const linkedinIcon = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/></svg>`;
  const linkedin = (cls) =>
    site.linkedin ? `\n    <a class="${cls}" href="${esc(site.linkedin)}" target="_blank" rel="noopener">${linkedinIcon}LinkedIn <span aria-hidden="true">↗</span></a>` : "";
  const contact = `<section class="contact-cta" aria-labelledby="contact-title"><div class="wrap">
  <p class="cta-kicker">Have a project in mind?</p>
  <h2 class="cta-title" id="contact-title">Let’s work together</h2>
  <div class="cta-row">
    <a class="cta-email" href="mailto:${esc(site.email)}">${esc(site.email)} <span aria-hidden="true">↗</span></a>
    <button class="cta-copy" type="button" data-copy="${esc(site.email)}">Copy email</button>${linkedin("cta-linkedin")}
  </div>
</div></section>
<dialog class="contact-dialog" aria-labelledby="contact-dialog-title">
  <form method="dialog"><button class="contact-close" aria-label="Close">×</button></form>
  <p class="cta-kicker">Get in touch</p>
  <h2 class="contact-dialog-title" id="contact-dialog-title">Let’s work together</h2>
  <p class="contact-address">${esc(site.email)}</p>
  <div class="contact-actions">
    <button class="contact-primary" type="button" data-copy="${esc(site.email)}">Copy email</button>
    <a class="contact-secondary" href="mailto:${esc(site.email)}">Open mail app <span aria-hidden="true">↗</span></a>${linkedin("contact-secondary contact-linkedin")}
  </div>
</dialog>
`;
  const footer = `${contact}<footer class="site-footer"><div class="wrap"><span>${esc(site.name.toUpperCase())}</span><a href="mailto:${esc(site.email)}">EMAIL ↗</a>${site.linkedin ? `<a href="${esc(site.linkedin)}" target="_blank" rel="noopener">LINKEDIN ↗</a>` : ""}</div></footer>
<script src="${ver("js/main.js")}"></script>${motion ? `\n<script src="${ver("js/motion.js")}"></script>` : ""}`;
  const galleryScript = `\n<script src="${ver("js/gallery-fx.js")}"></script>`;
  const shapesScript = `\n<script src="${ver("js/true-shapes.js")}"></script>`;

  // Link previews (iMessage, LinkedIn, Slack…): pictures made by make-share-images.js.
  const SITE_URL = (site.url || "https://cooperwcable.com").replace(/\/$/, "");
  const shareFor = (file) => {
    const own = `media/site/share-${file.replace(/\.html$/, "")}.jpg`;
    const pick = fs.existsSync(path.join(PUBLIC, own)) ? own : "media/site/share-home.jpg";
    return fs.existsSync(path.join(PUBLIC, pick)) ? `${SITE_URL}/${ver(pick)}` : "";
  };
  const describe = (file, title) => {
    const cat = categories.find((c) => `${c.slug}.html` === file);
    if (cat) return `${cat.title} by ${site.name}: ${cat.items.length} pieces. ${site.tagline} portfolio.`;
    if (file === "about.html") return `About ${site.name}: bio, résumé and cover letter. ${site.tagline}.`;
    if (file === "projects.html") return `Projects and experience from ${site.name}, ${site.tagline}.`;
    return `${site.name}: ${site.tagline}. ${categories.map((c) => c.title).join(", ")}.`;
  };
  const previewTags = (file, fullTitle) => {
    const pageUrl = file === "index.html" ? `${SITE_URL}/` : `${SITE_URL}/${file}`;
    const img = shareFor(file);
    const d = esc(describe(file, fullTitle));
    return `<link rel="canonical" href="${pageUrl}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)} Portfolio">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${pageUrl}">${img ? `
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(fullTitle)}">` : ""}
<meta name="twitter:card" content="${img ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${d}">${img ? `
<meta name="twitter:image" content="${img}">` : ""}`;
  };

  const page = (file, title, body) => {
    const fullTitle = file === "index.html" ? `${site.name} Portfolio` : `${title} | ${site.name} Portfolio`;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(describe(file, fullTitle))}">
<meta name="theme-color" content="#e9e1d4">
${previewTags(file, fullTitle)}
<link rel="icon" type="image/png" href="media/site/favicon.png">
<link rel="apple-touch-icon" href="media/site/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400&display=swap">
<link rel="stylesheet" href="${ver("css/style.css")}">${motion ? `\n<link rel="stylesheet" href="${ver("css/motion.css")}">\n<script>if (!matchMedia("(prefers-reduced-motion: reduce)").matches) document.documentElement.classList.add("motion");</script>` : ""}${galleryFx && galleryFiles.has(file) ? `\n<link rel="stylesheet" href="${ver("css/gallery-fx.css")}">` : ""}${trueShapes && galleryFiles.has(file) ? `\n<link rel="stylesheet" href="${ver("css/true-shapes.css")}">` : ""}${grain ? `\n<link rel="stylesheet" href="${ver("css/grain.css")}">` : ""}${homeHover && file === "index.html" ? `\n<link rel="stylesheet" href="${ver("css/home-hover.css")}">` : ""}${cinema && cinemaFiles.has(file) ? `\n<link rel="stylesheet" href="${ver("css/cinema.css")}">` : ""}${tilt && file === "index.html" ? `\n<link rel="stylesheet" href="${ver("css/tilt.css")}">` : ""}${gift && file === "index.html" ? `\n<link rel="stylesheet" href="${ver("css/gift.css")}">` : ""}${transitions ? `\n<link rel="stylesheet" href="${ver("css/transitions.css")}">` : ""}${nextGallery && galleryFiles.has(file) ? `\n<link rel="stylesheet" href="${ver("css/next-gallery.css")}">` : ""}${bigMenu ? `\n<link rel="stylesheet" href="${ver("css/big-menu.css")}">` : ""}
</head>
<body${gift && file === "index.html" ? ` data-gift-photo="${ver("media/site/gift-photo.jpg")}"` : ""}>
${header(file)}
<main><div class="wrap">
${body}
</div></main>
${footer}${trueShapes && galleryFiles.has(file) ? shapesScript : ""}${galleryFx && galleryFiles.has(file) ? galleryScript : ""}${homeHover && file === "index.html" ? `\n<script src="${ver("js/home-hover.js")}"></script>` : ""}${cinema && cinemaFiles.has(file) ? `\n<script src="${ver("js/cinema.js")}"></script>` : ""}${tilt && file === "index.html" ? `\n<script src="${ver("js/tilt.js")}"></script>` : ""}${gift && file === "index.html" ? `\n<script src="${ver("js/gift.js")}"></script>` : ""}${bigMenu ? `\n<script src="${ver("js/big-menu.js")}"></script>` : ""}${depth && galleryFiles.has(file) ? `\n<script src="${ver("js/depth.js")}"></script>` : ""}
</body>
</html>
`;
    fs.writeFileSync(path.join(PUBLIC, file), html);
  };

  // Home
  const cards = categories
    .map((c, i) => {
      const cover = c.cover || (c.items[0] && c.items[0].thumb) || "";
      const clip = homeHover ? hoverClip(c) : "";
      return `<a class="card" href="${c.slug}.html"${clip ? ` data-hover-video="${url(clip)}"` : ""}>${cover ? `<img src="${url(cover)}" alt="${esc(c.title)}">` : '<span class="card-empty"></span>'}<span class="card-label">${String(i + 1).padStart(2, "0")}<br><span class="card-title"${vt(c.slug)}>${esc(c.title)}</span> →</span></a>`;
    })
    .join("\n");
  page("index.html", "Home", `<h1 class="page-title hero-title">${esc(site.name)}</h1>
<p class="subtitle">${esc(site.tagline)}</p>
<hr class="rule">
<div class="cards">
${cards}
</div>
<nav class="more" aria-label="More about ${esc(site.name)}">
${[
    ["about.html", "About Me", "Bio, résumé & cover letter"],
    ["projects.html", "Projects / Experience", projects.subtitle || "Selected projects & experience"],
  ]
    .map(([href, title, sub], i) => `<a class="more-link" href="${href}"><span class="more-num">${String(categories.length + i + 1).padStart(2, "0")}</span><span class="more-title"${vt(href.replace(".html", ""))}>${esc(title)}</span><span class="more-sub">${esc(sub)}</span><span class="more-arrow" aria-hidden="true">→</span></a>`)
    .join("\n")}
</nav>`);

  // One clickable piece (opens the full-size viewer). Used by the galleries and the Projects page.
  const tileHtml = (it, altText, shaped) => {
    const alt = esc(it.title || altText);
    const cap = it.title ? ` data-title="${esc(it.title)}"` : "";
    const img = it.thumb ? `<img src="${url(it.thumb)}" alt="${alt}" loading="lazy">` : "";
    const ar = shaped && it.thumb ? ` data-ar="${jpegAspect(path.join(PUBLIC, it.thumb))}"` : "";
    if (it.type === "video")
      return `<button class="tile"${ar} data-video="${url(it.src)}" data-full="${url(it.poster || it.thumb || "")}"${cap}>${img}<span class="play" aria-hidden="true"></span></button>`;
    if (it.type === "pdf")
      return `<button class="tile tile-pdf"${ar} data-pdf="${url(it.src)}"${cap}>${img}<span class="pdf-badge">PDF</span></button>`;
    return `<button class="tile"${ar} data-full="${url(it.src)}"${cap}>${img}</button>`;
  };

  // Gallery pages
  for (const c of categories) {
    const tiles = c.items.map((it, i) => tileHtml(it, `${c.title} ${i + 1}`, trueShapes)).join("\n");
    const ci = categories.indexOf(c);
    const nx = categories[(ci + 1) % categories.length];
    const nxCover = nx.cover || (nx.items[0] && nx.items[0].thumb) || "";
    const nextLink = nextGallery && categories.length > 1
      ? `\n<a class="next-gallery" href="${nx.slug}.html">
  <span class="ng-text"><span class="ng-kicker">Next — ${String(categories.indexOf(nx) + 1).padStart(2, "0")}</span>
  <span class="ng-title"><span${vt(nx.slug)}>${esc(nx.title)}</span> <span class="ng-arrow" aria-hidden="true">→</span></span></span>
  ${nxCover ? `<span class="ng-media"><img src="${url(nxCover)}" alt="" loading="lazy"></span>` : ""}
</a>`
      : "";
    page(`${c.slug}.html`, c.title, `<h1 class="page-title"${vt(c.slug)}>${esc(c.title)}</h1>
<div class="gallery${trueShapes ? " gallery--true" : ""}">
${tiles || '<p class="empty">New work coming soon.</p>'}
</div>${nextLink}`);
  }

  // Projects
  // Entry text: a blank line starts a new paragraph, a single line break stays a line break.
  const paras = (t = "") => String(t).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
    .map((x) => `<p>${esc(x).replace(/\n/g, "<br>")}</p>`).join("");
  // Linked media: pieces from the galleries, picked per entry in the admin.
  const byId = new Map(categories.flatMap((c) => c.items.map((it) => [it.id, { it, c }])));
  const entries = projects.entries
    .map((e, i) => {
      const linked = (e.media || []).map((id) => byId.get(id)).filter(Boolean);
      const media = linked.length
        ? `<div class="entry-media">${linked.map(({ it, c }) => tileHtml(it, `${e.title} — ${c.title}`, false)).join("")}</div>`
        : "";
      return `<details><summary>${String(i + 1).padStart(2, "0")} / ${esc(e.title)}</summary>${paras(e.body)}${media}</details>`;
    })
    .join("\n");
  page("projects.html", "Projects / Experience", `<h1 class="page-title"${vt("projects")}>Projects / Experience</h1>
<p class="subtitle">${esc(projects.subtitle)}</p>
<hr class="rule">
<div class="accordion">
${entries}
</div>`);

  // About
  const bio = String(about.bio || "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
    .map((t) => `    <p>${esc(t).replace(/\n/g, "<br>")}</p>`).join("\n");
  const intro = about.photo || bio ? `<section class="about-intro">
  ${bio ? `<div class="about-bio">\n${bio}\n  </div>` : ""}
  ${about.photo ? `<img class="about-photo" src="${url(about.photo)}" alt="Portrait of ${esc(site.name)}" width="1046" height="1320">` : ""}
</section>
` : "";
  page("about.html", "About Me", `<h1 class="page-title"${vt("about")}>About Me</h1>
${intro}<div class="about">
  <div>
    <img src="${url(about.resumePreview)}" alt="Preview of ${esc(site.name)}'s résumé">
    <a class="btn" href="${url(about.resume)}" target="_blank" rel="noopener">Download Résumé ↓</a>
  </div>
  <div class="about-side">
    <a class="btn" href="${url(about.businessCard)}" download>Download Business Card ↓</a>
    <a class="btn" href="${url(about.coverLetter)}" target="_blank" rel="noopener">Download Cover Letter ↓</a>
  </div>
</div>`);
}

function loadContent() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, "content.json"), "utf8"));
}

module.exports = { build, loadContent };

if (require.main === module) {
  build(loadContent());
  console.log("Site built into public/");
}
