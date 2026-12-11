# Cooper Cable — Portfolio

## Adding or changing work

1. Double-click **Open Portfolio Admin.command**. Your browser opens the admin page.
2. Pick a tab (Graphic Design, 3D Work, Motion Design, Photography).
3. Drag images, videos or PDFs onto the box at the top, or click it to choose files.
4. Drag tiles to reorder them. You can also use ← →, set the ★ home page cover, add captions,
   move a piece to another category, or remove it.
5. Use **View site ↗** to check it, then click **Publish** to put it live.

The **About & Projects** tab lets you replace your résumé, cover letter and business card,
and edit the Projects / Experience list.

Close the Terminal window when you're done to stop the admin.

## Good to know

- **Videos:** any MP4 or MOV works. Videos that aren't already web-friendly (e.g. HEVC/H.265 from an
  iPhone or Final Cut, or ProRes) are converted to H.264 MP4 automatically so they play in every browser.
  Big videos are fine: if the MP4 would be over 100 MB (GitHub's limit), it's shrunk to 720p or 540p to fit.
  Other files (images, PDFs) must be under 100 MB.
- **Video thumbnails** are picked automatically from the best-looking frame. To choose your own, click
  🎞 on the tile, scrub to the frame you want and click **Use this frame**.
- If a video tile shows **⚠ Fix for all browsers**, click it to convert that video.
- On the live site, resting the mouse on a video tile plays a silent preview.
- **Extra animations** (entrance and scroll-in effects, hover/click effects, swiping between photos) can be
  switched off in **About & Projects → Site settings**. They live in `public/css/motion.css` and
  `public/js/motion.js`. Visitors whose device has *Reduce Motion* turned on don't see them.
- **Gallery viewer effects** (grow-from-tile, colour glow, thumbnail strip, hover spotlight) have
  their own switch in the same place. They live in `public/css/gallery-fx.css` and `public/js/gallery-fx.js`.
- **True-shape gallery layout** (pieces at their real proportions in a staggered grid) has its own switch too.
  It lives in `public/css/true-shapes.css` and `public/js/true-shapes.js`.
- **Home cards play on hover** and **Cinema mode** each have their own switch in Site settings. The 3D Work card's clip
  is set by `hoverVideo` in content.json; other cards use the video whose thumbnail is the cover (no clip → slow zoom).
  Files: `public/css|js/home-hover.*` and `public/css|js/cinema.*`.
- **Background grain** has its own switch in Site settings. The tile is `public/media/site/grain.png`, made by
  `node make-grain.js` (add a number for strength, e.g. `node make-grain.js 0.7` for softer). Styles: `public/css/grain.css`.
- **Smooth page transitions, Next gallery link, Full-screen menu, Scroll depth** each have a switch in Site settings.
  Files: `public/css/transitions.css`, `public/css/next-gallery.css`, `public/css/big-menu.css` + `public/js/big-menu.js`
  (hover previews use each section's cover), and `public/js/depth.js`.
- **Zoom into galleries** (switch): `public/css/home-zoom.css` + `public/js/home-zoom.js`. The full-screen menu only
  replaces the written-out links below 1100px.
- **Linked media on Projects / Experience:** in About & Projects, each entry has "+ Link media" to pick pieces from your
  galleries. They show as small thumbnails inside that entry's dropdown and open in the same viewer.
- **Link previews** (the picture and text shown when a link is shared): `node make-share-images.js` redraws the
  pictures in `public/media/site/share-*.jpg` (needs Google Chrome). Run it again after changing a cover.
- **iPhone photos (HEIC)** are converted to JPG automatically.
- **Removed files** go to the `.trash` folder (not deleted), so you can get them back.
- Click **Publish** and your live site updates within a couple of minutes (via GitHub Pages).
- Needs Node.js (https://nodejs.org). The admin only runs on your computer; it is never part of the live site.

## How it's put together

- `content.json` — the list of everything on the site, in order (the admin edits this for you)
- `public/` — the finished website that gets hosted (`media/` holds all images, videos and PDFs)
- `build.js` — turns `content.json` into the HTML pages in `public/`
- `admin/` — the local admin page
