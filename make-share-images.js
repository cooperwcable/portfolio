// Makes the link-preview pictures (1200×630) that show up when the site is shared in
// iMessage, LinkedIn, Instagram DMs, Slack, etc. Saved to public/media/site/share-*.jpg.
// Uses Google Chrome to draw them. Run again after changing covers: `node make-share-images.js`
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const OUT = path.join(PUBLIC, "media", "site");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const { site, categories } = JSON.parse(fs.readFileSync(path.join(ROOT, "content.json"), "utf8"));

const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const file = (rel) => "file://" + path.join(PUBLIC, rel).split(path.sep).map(encodeURIComponent).join("/");
const cover = (c) => c.cover || (c.items[0] && c.items[0].thumb) || "";

const css = `
*{box-sizing:border-box;margin:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:#e9e1d4 url("${file("media/site/background.jpg")}") center/cover;color:#000;
  font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;display:flex}
.text{flex:1;padding:64px 56px 56px 72px;display:flex;flex-direction:column}
.kicker,.url,.list{font-family:"Courier New",Courier,monospace;letter-spacing:.06em;text-transform:uppercase}
.kicker{font-size:20px}
.name{font-family:Georgia,Palatino,serif;font-weight:700;text-transform:uppercase;letter-spacing:.04em;line-height:1.02;margin-top:22px}
.tag{font-size:24px;text-transform:uppercase;margin-top:18px}
.rule{border-top:3px solid #000;margin:30px 0 26px;width:100%}
.list{font-size:18px;line-height:1.7}
.url{margin-top:auto;font-size:20px;font-weight:700}
.art{flex:0 0 auto;position:relative}
.art img{display:block;width:100%;height:100%;object-fit:cover}
.grid{width:520px;padding:40px 40px 40px 0;display:grid;grid-template-columns:1fr 1fr;gap:12px}
.grid img{border-radius:12px;height:269px}
.single{width:560px}
`;

const shot = (name, body) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "share-"));
  const html = path.join(tmp, "card.html");
  fs.writeFileSync(html, `<!DOCTYPE html><meta charset="utf-8"><style>${css}</style><body>${body}</body>`);
  const png = path.join(tmp, "card.png");
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    `--user-data-dir=${path.join(tmp, "profile")}`, "--force-device-scale-factor=1", "--window-size=1200,630",
    "--virtual-time-budget=3000", `--screenshot=${png}`, "file://" + html], { stdio: "ignore" });
  const out = path.join(OUT, `share-${name}.jpg`);
  execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", png, "--out", out], { stdio: "ignore" });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log("made", path.relative(ROOT, out));
};

const domain = "cooperwcable.com";
const list = categories.map((c) => esc(c.title)).join(" · ");

// Home (also used for Projects)
shot("home", `<div class="text">
  <div class="kicker">Portfolio</div>
  <div class="name" style="font-size:76px">${esc(site.name)}</div>
  <div class="tag">${esc(site.tagline)}</div>
  <div class="rule"></div>
  <div class="list">${list}</div>
  <div class="url">${domain} →</div>
</div>
<div class="art grid">${categories.slice(0, 4).map((c) => `<img src="${file(cover(c))}">`).join("")}</div>`);

// One per gallery
categories.forEach((c, i) => {
  const big = c.title.length > 12 ? 60 : 72;
  shot(c.slug, `<div class="text">
  <div class="kicker">${String(i + 1).padStart(2, "0")} — ${esc(site.name)}</div>
  <div class="name" style="font-size:${big}px">${esc(c.title)}</div>
  <div class="tag">${esc(site.tagline)}</div>
  <div class="rule"></div>
  <div class="list">${c.items.length} pieces</div>
  <div class="url">${domain} →</div>
</div>
<div class="art single"><img src="${file(cover(c))}"></div>`);
});

// About
shot("about", `<div class="text">
  <div class="kicker">About me</div>
  <div class="name" style="font-size:76px">${esc(site.name)}</div>
  <div class="tag">${esc(site.tagline)}</div>
  <div class="rule"></div>
  <div class="list">Bio · Résumé · Cover letter</div>
  <div class="url">${domain} →</div>
</div>
<div class="art" style="width:470px"><img src="${file("media/site/cooper-photo-e97931.jpg")}"></div>`);
