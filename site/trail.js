// Landing page cursor trail: a tail of project images follows the mouse.
// It uses every image inside the projects in index.html, so new projects
// join in automatically. The secret project is left out. To remove it, delete the trail.js line in index.html.

// ===== SETTINGS =====
const START_TILES = 6;      // how long the tail can get straight away
const TILES_PER_SECOND = 4; // how many images it gains for each second of movement
const MAX_TILES = 60;       // the longest it can ever get
const TILE_SPACING = 62;    // distance between them, in pixels
const CHANGE_EVERY = 400;   // time before each image changes, in milliseconds
                            // (keep above 334: faster can trigger photosensitivity)
const PAUSE = 300;          // how long the mouse can rest before the tail shrinks, in milliseconds
const RETRACT_TIME = 1.5;   // seconds a tail takes to shrink away, however long it is
const MAX_IMAGES = 24;      // most images to load, so the page stays fast
const SHAPES = [            // width and height of the tiles, repeated along the tail
  [100, 100],
  [136, 92],
  [88, 116],
];

// Only runs with a mouse, and not for visitors who ask for less motion.
const canTrail = window.matchMedia(
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
);

const canvas = document.createElement("canvas");
canvas.className = "trail";
canvas.setAttribute("aria-hidden", "true");
document.body.append(canvas);
const pen = canvas.getContext("2d");

let pictures = [];     // each project image, cropped to every shape
let loading = false;
let path = [];         // where the cursor has been, newest first
let mouse = null;
let tailLength = 0;    // how long the tail is now, in pixels
let allowedLength = 0; // how long it may get: this grows while the mouse moves
let retractSpeed = 0;
let lastMove = 0;
let lastFrame = 0;
let running = false;

const isLandingPage = () =>
  !document.body.matches(".project-open, .about-open");

function fitCanvas() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
}

// Loads the smallest version of each image and crops it to each tile shape.
function loadPictures() {
  loading = true;
  const sources = [
    ...document.querySelectorAll(".project:not(.secret) .images :is(img, video)"),
  ].map((item) =>
    item.poster || (item.srcset ? item.srcset.trim().split(/\s+/)[0] : item.src)
  );
  sources.sort(() => Math.random() - 0.5);

  sources.slice(0, MAX_IMAGES).forEach((source) => {
    const img = new Image();
    img.onload = () => {
      pictures.push(SHAPES.map(([w, h]) => {
        const tile = document.createElement("canvas");
        tile.width = w * 2;
        tile.height = h * 2;
        const zoom = Math.max(tile.width / img.width, tile.height / img.height);
        const dw = img.width * zoom;
        const dh = img.height * zoom;
        const tilePen = tile.getContext("2d");
        tilePen.imageSmoothingQuality = "high";
        tilePen.drawImage(img, (tile.width - dw) / 2, (tile.height - dh) / 2, dw, dh);
        return tile;
      }));
    };
    img.src = source;
  });
}

// Walks back along the cursor's path and finds where each tile sits.
function findSpots(count) {
  const spots = [];
  let walked = 0;
  for (let i = 1; i < path.length && spots.length < count; i++) {
    const a = path[i - 1];
    const b = path[i];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    while (spots.length < count && walked + step >= (spots.length + 1) * TILE_SPACING) {
      const t = ((spots.length + 1) * TILE_SPACING - walked) / step;
      spots.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    walked += step;
  }
  return spots;
}

function stop() {
  running = false;
  tailLength = 0;
  allowedLength = 0;
  retractSpeed = 0;
  path = [];
  mouse = null;
  pen.clearRect(0, 0, innerWidth, innerHeight);
}

function draw(now) {
  if (!isLandingPage()) return stop();
  const seconds = Math.min(Math.max(now - lastFrame, 0) / 1000, 0.05);
  lastFrame = now;

  // The head eases towards the mouse, which smooths out jerky movement.
  const head = path[0];
  const ease = 1 - Math.exp(-22 * seconds);
  const next = {
    x: head.x + (mouse.x - head.x) * ease,
    y: head.y + (mouse.y - head.y) * ease,
  };
  const moved = Math.hypot(next.x - head.x, next.y - head.y);
  if (moved > 0.5) path.unshift(next);

  // Grow for as long as the mouse keeps moving. Shrink back once it rests.
  const startLength = (START_TILES + 1) * TILE_SPACING;
  const maxLength = (MAX_TILES + 1) * TILE_SPACING;
  const isStill = now - lastMove > PAUSE;
  if (isStill) {
    if (!retractSpeed) retractSpeed = Math.max(tailLength, startLength) / RETRACT_TIME;
    tailLength -= retractSpeed * seconds;
    allowedLength = Math.max(tailLength, startLength);
  } else {
    retractSpeed = 0;
    allowedLength = Math.max(allowedLength, startLength) + TILES_PER_SECOND * TILE_SPACING * seconds;
    allowedLength = Math.min(allowedLength, maxLength);
    tailLength = Math.min(tailLength + moved, allowedLength);
  }

  // Forget the part of the path the tail can no longer reach.
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    if (total > maxLength) { path.length = i + 1; break; }
  }

  pen.clearRect(0, 0, innerWidth, innerHeight);
  if (isStill && tailLength <= 0) return stop();

  // Draw from the tip to the cursor, so the nearest image is on top.
  const spots = findSpots(Math.min(Math.ceil(tailLength / TILE_SPACING), MAX_TILES));
  for (let i = spots.length - 1; i >= 0 && pictures.length; i--) {
    const spot = spots[i];
    const size = Math.min(tailLength / TILE_SPACING - i - 0.5, 1);
    if (size <= 0) continue;
    const shape = i % SHAPES.length;
    const turn = Math.floor(now / CHANGE_EVERY + i * 0.37); // tiles change at different moments
    const picture = pictures[(i + turn) % pictures.length][shape];
    const w = SHAPES[shape][0] * size;
    const h = SHAPES[shape][1] * size;
    pen.drawImage(picture, spot.x - w / 2, spot.y - h / 2, w, h);
  }
  requestAnimationFrame(draw);
}

window.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse" || !canTrail.matches || !isLandingPage()) return;
  if (!loading) loadPictures();
  mouse = { x: event.clientX, y: event.clientY };
  lastMove = performance.now();
  if (!running) {
    running = true;
    path = [mouse];
    lastFrame = lastMove;
    requestAnimationFrame(draw);
  }
});

window.addEventListener("resize", fitCanvas);
fitCanvas();
