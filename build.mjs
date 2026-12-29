// Turns the content files into the finished website, in the "dist" folder.
// GitHub runs this automatically after every save (.github/workflows/publish.yml).
//
//   content/  what the editor changes: projects, their order, about, site details
//   media/    original images and clips, one file each
//   site/     the design: style.css, script.js, trail.js, fonts

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const OUT = "dist";
const CACHE = ".cache"; // finished images and clips, so only new files take time
const FULL = { widths: [800, 1600, 2400], sizes: "(min-width: 1000px) 68vw, 95vw" };
const HALF = { widths: [800, 1600], sizes: "(min-width: 1000px) 34vw, 48vw" };
const IMAGES = [".jpg", ".jpeg", ".png", ".webp", ".avif"];
const CLIPS = [".mp4", ".mov", ".m4v", ".webm"];

// ---------- Helpers ----------

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const escape = (text) =>
  String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const extension = (file) => path.extname(file).toLowerCase();
const clean = (text) => String(text ?? "").replace(/\r\n/g, "\n").trim();

// Line breaks are kept, and *stars* make italics.
const inline = (text) =>
  escape(clean(text)).replace(/\*([^*\n]+)\*/g, "<i>$1</i>").replace(/ *\n */g, " <br>");

// A blank line starts a new paragraph.
const paragraphs = (text) => clean(text).split(/\n\s*\n/).map(clean).filter(Boolean);

function stop(where, problem) {
  console.error(`\nThe site was not published. ${where}: ${problem}\n`);
  process.exit(1);
}

// ---------- Images and clips ----------

const hashes = new Map();
function hash(file) {
  if (!hashes.has(file)) {
    hashes.set(file, createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 16));
  }
  return hashes.get(file);
}

// Makes a file once, keeps it in the cache, and copies it into the site.
async function produce(name, key, make) {
  const extensionOut = path.extname(name);
  const cached = path.join(CACHE, key + extensionOut);
  if (!fs.existsSync(cached)) {
    const temporary = path.join(CACHE, `unfinished-${key}${extensionOut}`);
    await make(temporary);
    fs.renameSync(temporary, cached);
  }
  const target = `images/${name}`;
  fs.copyFileSync(cached, path.join(OUT, target));
  return target;
}

const names = new Map();
function outputName(file) {
  const base = path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "file";
  const owner = names.get(base);
  if (owner && owner !== file) return `${base}-${hash(file).slice(0, 6)}`;
  names.set(base, file);
  return base;
}

function locate(item, where) {
  const file = clean(item?.file).replace(/^\/+/, "");
  if (!file) stop(where, "an image or clip has no file selected.");
  if (!fs.existsSync(file)) stop(where, `the file "${file}" can't be found. It may have been renamed or deleted.`);
  const kind = IMAGES.includes(extension(file)) ? "image" : CLIPS.includes(extension(file)) ? "clip" : null;
  if (!kind) stop(where, `"${file}" isn't a supported type. Use JPG, PNG, WebP or AVIF images, and MP4 or MOV clips.`);
  return { file, kind };
}

async function imageInfo(file, where) {
  try {
    const { width, height, orientation } = await sharp(file).metadata();
    return orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    stop(where, `"${file}" can't be opened as an image. Try exporting it again.`);
  }
}

const probed = new Map();
function clipInfo(file, where) {
  if (probed.has(file)) return probed.get(file);
  try {
    const data = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
    const video = data.streams.find((stream) => stream.codec_type === "video");
    const [a, b] = (video.sample_aspect_ratio ?? "1:1").split(":").map(Number);
    let width = a && b ? Math.round((video.width * a) / b) : video.width;
    let height = video.height;
    const turned = video.side_data_list?.some((side) => Math.abs(side.rotation ?? 0) === 90);
    if (turned) [width, height] = [height, width];
    const audio = data.streams.find((stream) => stream.codec_type === "audio");
    const info = {
      width, height, turned,
      hasSound: Boolean(audio),
      seconds: Number(data.format.duration) || 0,
      // Already small enough for the web? Then it is used exactly as it is.
      ready: extension(file) === ".mp4" && video.codec_name === "h264" && video.pix_fmt === "yuv420p" &&
        video.width <= 1920 && !turned && Number(data.format.bit_rate) < 6_000_000 &&
        (!audio || audio.codec_name === "aac"),
    };
    probed.set(file, info);
    return info;
  } catch {
    stop(where, `"${file}" can't be opened as a video. Try exporting it again as an MP4.`);
  }
}

const isWide = ({ width, height }) => Math.abs(width / height - 16 / 9) < 0.03;

async function imageHtml(item, file, layout, pad, title, where) {
  const { width, height } = await imageInfo(file, where);
  const name = outputName(file);
  const widths = [...new Set(layout.widths.map((w) => Math.min(w, width)))];
  const made = [];
  for (const w of widths) {
    made.push([await produce(`${name}-${w}.webp`, `${hash(file)}-${w}`, (to) =>
      sharp(file).rotate().flatten({ background: "#fff" }).toColourspace("srgb").resize({ width: w }).webp({ quality: 82 }).toFile(to)), w]);
  }
  const [main, w] = made[Math.min(1, made.length - 1)];
  const ratio = layout === HALF ? ` style="--ratio: ${(width / height).toFixed(4)}"` : "";
  return `${pad}<img src="${main}"
${pad}     srcset="${made.map(([to, size]) => `${to} ${size}w`).join(", ")}"
${pad}     sizes="${layout.sizes}"
${pad}     width="${w}" height="${Math.round((w * height) / width)}" loading="lazy"${ratio}
${pad}     alt="${escape(clean(item.description) || title)}">`;
}

async function clipHtml(item, file, layout, pad, title, where) {
  const info = clipInfo(file, where);
  const name = outputName(file);
  // Sound is kept only when it's switched on in the editor and the file has some.
  const sound = Boolean(item.sound && info.hasSound);
  if (item.sound && !info.hasSound) console.log(`${where}: "${file}" has no sound in it, so it plays silently.`);
  const video = await produce(`${name}${sound ? "-sound" : ""}.mp4`, `${hash(file)}-${sound ? "sound" : "clip"}`, (to) => {
    if (info.ready && sound === info.hasSound) return fs.copyFileSync(file, to);
    console.log(`Compressing ${file}`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, ...(sound ? ["-c:a", "aac", "-b:a", "160k", "-ac", "2"] : ["-an"]),
      "-vf", "scale='min(1920,iw*sar)':-2,setsar=1", "-fpsmax", "30",
      "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "4M", "-bufsize", "8M",
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", to]);
  });
  // The still shown before a clip plays: the chosen second, or just before the middle.
  const chosen = Number(item.cover);
  const second = item.cover != null && item.cover !== "" && chosen >= 0 && chosen < info.seconds ? chosen : info.seconds * 0.45;
  const mark = second.toFixed(2).replace(".", "_");
  const poster = await produce(`${name}-poster-${mark}.webp`, `${hash(file)}-poster-${mark}`, async (to) => {
    const still = `${to}.png`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", String(second), "-i", path.join(OUT, video), "-frames:v", "1", "-vf", "scale=iw*sar:ih,setsar=1", still]);
    await sharp(still).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 76 }).toFile(to);
    fs.unlinkSync(still);
  });
  const ratio = layout === HALF ? ` style="--ratio: ${(info.width / info.height).toFixed(4)}"` : "";
  return `${pad}<video src="${video}" poster="${poster}"
${pad}       width="${info.width}" height="${info.height}" preload="none" muted loop playsinline${sound ? " data-sound" : ""}${sound || item.controls ? " controls" : ""}${ratio}
${pad}       aria-label="${escape(clean(item.description) || title)}"></video>`;
}

async function itemHtml(item, layout, pad, title, where) {
  const { file, kind } = locate(item, where);
  return (kind === "image" ? imageHtml : clipHtml)(item, file, layout, pad, title, where);
}

async function mediaHtml(blocks, title, where) {
  const html = [];
  for (const block of blocks ?? []) {
    const type = block._block;
    if (type === "heading") {
      if (clean(block.text)) html.push(`          <h3>${inline(block.text)}</h3>`);
    } else if (type === "pair") {
      const both = [block.left, block.right];
      const shapes = [];
      for (const item of both) {
        const { file, kind } = locate(item, `${where}, side by side`);
        shapes.push(kind === "image" ? await imageInfo(file, where) : clipInfo(file, where));
      }
      if (shapes.some(isWide)) { // 16:9 always gets the full width
        for (const item of both) html.push(await itemHtml(item, FULL, " ".repeat(10), title, where));
      } else {
        const sides = [];
        for (const item of both) sides.push(await itemHtml(item, HALF, " ".repeat(12), title, where));
        html.push(`          <div class="pair">\n${sides.join("\n")}\n          </div>`);
      }
    } else if (type === "slideshow") {
      const slides = [];
      for (const item of block.images ?? []) slides.push(await itemHtml(item, FULL, " ".repeat(14), title, `${where}, slideshow`));
      if (slides.length === 1) html.push(slides[0]);
      if (slides.length > 1) {
        html.push(`          <div class="slideshow" aria-label="${escape(clean(block.label) || title)}"${block.autoplay ? " data-autoplay" : ""}>
            <div class="slides">
${slides.join("\n")}
            </div>
          </div>`);
      }
    } else {
      html.push(await itemHtml(block, FULL, " ".repeat(10), title, where));
    }
  }
  return html.join("\n");
}

// ---------- Projects ----------

function textHtml(project) {
  const lines = paragraphs(project.text).map((text) => `              <p>${inline(text)}</p>`);
  if (clean(project.credit)) lines.push(`              <p class="credit">${inline(project.credit)}</p>`);
  return lines.join("\n");
}

async function projectHtml(id, project) {
  const title = clean(project.title);
  if (!title) stop(`content/projects/${id}.json`, "the project has no title.");
  const plain = title.replace(/\s+/g, " ");
  const media = await mediaHtml(project.media, plain, `"${plain}"`);
  const text = textHtml(project);

  // Nothing to show yet: the tile appears but doesn't open.
  if (!media && !clean(project.text)) {
    return `      <article class="project" id="${id}">
        <div class="card">
          <div class="card-head">
            <h2 class="card-title">${inline(title)}</h2>
            <p class="card-type">${inline(project.category)}</p>
          </div>
        </div>
      </article>`;
  }
  return `      <article class="project" id="${id}">
        <div class="card">
          <h2>
            <button class="card-head" aria-expanded="false" aria-controls="${id}-text">
              <span class="card-title">${inline(title)}</span>
              <span class="card-type">${inline(project.category)}</span>
            </button>
          </h2>
          <div class="card-text" id="${id}-text">
            <div class="card-text-inner">
${text}
            </div>
          </div>
        </div>
        <div class="images">
${media}
        </div>
      </article>`;
}

async function flowerHtml(project) {
  const flower = `<img src="images/flower.svg" width="37" height="44" alt="">`;
  const { id } = project;
  const title = clean(project.title);
  if (project.hidden || !title) return "";
  return `      <article class="project secret" id="${id}">
        <button class="flower" aria-expanded="false" aria-controls="${id}-text" aria-label="${escape(title)}">
          ${flower}
        </button>
        <div class="card">
          <div class="card-text" id="${id}-text">
            <div class="card-text-inner">
              <h2 class="secret-head">
                <span class="card-title">${inline(title)}</span>
                <span class="card-type">${inline(project.category)}</span>
              </h2>
${textHtml(project)}
            </div>
          </div>
        </div>
        <div class="images">
${await mediaHtml(project.media, title, `"${title}"`)}
        </div>
      </article>`;
}

// ---------- About ----------

function link(url, label, arrow = "") {
  const address = clean(url);
  if (!/^(https?:|mailto:)/i.test(address)) stop("About", `the link "${label}" needs a full address starting with https://`);
  const newTab = address.startsWith("mailto:") ? "" : ` target="_blank" rel="noopener"`;
  return `<a href="${escape(address)}"${newTab}>${arrow}${escape(label)}</a>`;
}

function aboutHtml(about) {
  const awards = (about.awards ?? []).map(clean).filter(Boolean);
  const company = clean(about.company_url) ? link(about.company_url, about.company) : escape(about.company);
  const links = (about.links ?? []).filter((item) => clean(item.label) && clean(item.url));
  const contact = [
    ...(clean(about.email) ? [link(`mailto:${clean(about.email)}`, "Email", "→ ")] : []),
    ...links.map((item) => link(item.url, item.label, "→ ")),
  ];
  return `    <aside class="about" id="about">
${paragraphs(about.bio).map((text) => `      <p>${inline(text)}</p>`).join("\n")}
${awards.length ? `
      <section>
        <h3>Awards &amp; Recognition:</h3>
${awards.map((award) => `        <p>${inline(award)}</p>`).join("\n")}
      </section>
` : ""}
      <section>
        <h3>Currently:</h3>
        <p>${escape(clean(about.job))}${clean(about.company) ? ` @ ${company}` : ""}${clean(about.location) ? `<br>${escape(clean(about.location))}` : ""}</p>
        <h3>Contact:</h3>
        <ul>
${contact.map((item) => `          <li>${item}</li>`).join("\n")}
        </ul>
      </section>
    </aside>`;
}

// ---------- Put it together ----------

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(`${OUT}/images`, { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });
fs.cpSync("site", OUT, { recursive: true });
fs.renameSync(`${OUT}/flower.svg`, `${OUT}/images/flower.svg`);

const site = read("content/site.json");
const about = read("content/about.json");
const flower = read("content/flower-project.json");
const projects = new Map(
  fs.readdirSync("content/projects").filter((file) => file.endsWith(".json")).sort()
    .map((file) => [file.slice(0, -5), read(`content/projects/${file}`)])
);
for (const id of projects.keys()) {
  if (id === "about" || id === flower.id) stop(`content/projects/${id}.json`, "that name is already used by the site. Rename the file.");
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(id)) stop(`content/projects/${id}.json`, "file names can only use letters, numbers and dashes.");
}

// Listed projects first, in order. Anything not in the list goes at the end.
const listed = (read("content/order.json").projects ?? []).filter((id) => projects.has(id));
const order = [...new Set([...listed, ...projects.keys()])].filter((id) => !projects.get(id).hidden);

const tiles = [];
for (const id of order) tiles.push(await projectHtml(id, projects.get(id)));

// PP Fragment Sans is licensed, so it isn't stored in this public repository.
// It comes from two private GitHub secrets (see README.md). Without them the
// site uses Schibsted Grotesk.
function licensedFont() {
  const text = [process.env.PP_FONT_1, process.env.PP_FONT_2].map(clean);
  if (text.every((part) => !part)) {
    console.log("PP Fragment Sans isn't set up, so the site uses Schibsted Grotesk.");
    return "";
  }
  const font = Buffer.from(text.join(""), "base64");
  const complete = font.length > 48 && font.toString("latin1", 0, 4) === "wOF2" && font.readUInt32BE(8) === font.length;
  if (!complete) stop("Font", "PP_FONT_1 and PP_FONT_2 don't fit together. Paste both parts into GitHub's secrets again.");
  const name = `fonts/pp-fragment-sans-${createHash("sha256").update(font).digest("hex").slice(0, 8)}.woff2`;
  fs.writeFileSync(path.join(OUT, name), font);
  console.log("Using PP Fragment Sans.");
  return `
  <link rel="preload" href="${name}" as="font" type="font/woff2" crossorigin>
  <style>@font-face { font-family: "PP Fragment Sans"; src: url("${name}") format("woff2"); font-display: swap; }</style>`;
}

// The code on the end makes browsers fetch a file again only when it changes.
const asset = (file) => `${file}?v=${hash(`site/${file}`).slice(0, 8)}`;

fs.writeFileSync(`${OUT}/index.html`, `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(site.title)}</title>
  <meta name="description" content="${escape(site.description)}">
  <link rel="icon" href="images/flower.svg" type="image/svg+xml">${licensedFont()}
  <link rel="stylesheet" href="${asset("style.css")}">
  <script src="${asset("script.js")}" defer></script>
  <script src="${asset("trail.js")}" defer></script>
</head>
<body>

  <header class="header">
    <h1><a class="home-link" href="./">laurensalerno</a></h1>
    <a class="about-link" href="#about">about</a>
  </header>

  <main class="main">

${tiles.join("\n\n")}

${await flowerHtml(flower)}

${aboutHtml(about)}

  </main>

  <footer class="footer">${escape(site.footer)}</footer>

</body>
</html>
`);

// Tidy the cache: drop versions of files that are no longer used.
const inUse = new Set(hashes.values());
for (const file of fs.readdirSync(CACHE)) if (!inUse.has(file.split("-")[0])) fs.unlinkSync(path.join(CACHE, file));

console.log(`Built ${order.length} projects.`);
