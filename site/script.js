// Opens and closes projects.
// Each project has its own link, taken from its id in index.html,
// for example: yoursite.com/#agi-iceland
// The about text works the same way: yoursite.com/#about
// The animation speed is set in style.css (--speed).

const projects = document.querySelectorAll(".project");
const siteTitle = document.title;
const desktop = window.matchMedia("(min-width: 1000px)");
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
const main = document.querySelector(".main");
const footer = document.querySelector(".footer");
const aboutLink = document.querySelector(".about-link");
const speed = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--speed"));

// Tells the desktop layout how many rows the project list needs.
main.style.setProperty("--project-count", projects.length);

// On desktop, the footer sits at the end of the open project's images.
// Otherwise it sits at the bottom of the page.
function placeFooter() {
  const images = document.querySelector(".project.is-open .images");
  if (images && desktop.matches) images.append(footer);
  else document.body.append(footer);
}
desktop.addEventListener("change", placeFooter);

// Shows whatever the web address points to: a project, about, or the homepage.
function showProjectFromAddress() {
  const id = location.hash.slice(1);
  const aboutLeft = aboutLink.getBoundingClientRect().left;
  let openProject = null;

  projects.forEach((project) => {
    const button = project.querySelector("button[aria-expanded]");
    if (!button) return; // this project has no page yet
    const isOpen = project.id === id;
    project.classList.toggle("is-open", isOpen);
    button.setAttribute("aria-expanded", isOpen);
    if (isOpen) openProject = project;
  });

  document.body.classList.toggle("project-open", Boolean(openProject));
  document.body.classList.toggle("about-open", id === "about");
  placeFooter();
  slideAboutLink(aboutLeft);

  if (openProject) {
    const name = openProject.querySelector(".card-title").textContent;
    document.title = name.replace(/\s+/g, " ").trim() + " – " + siteTitle;
    if (desktop.matches) {
      const images = openProject.querySelector(".images");
      images.tabIndex = 0; // lets keyboard users scroll the images
      images.scrollTop = 0;
    }
  } else {
    document.title = siteTitle;
    if (id === "about" && !desktop.matches) {
      document.getElementById("about").scrollIntoView({
        behavior: calm.matches ? "auto" : "smooth",
      });
    }
  }
  return openProject;
}

// "about" moves when its text opens or closes, so slide it across.
function slideAboutLink(oldLeft) {
  const distance = oldLeft - aboutLink.getBoundingClientRect().left;
  if (!distance || calm.matches || !document.body.classList.contains("ready")) return;
  aboutLink.animate(
    [{ transform: `translateX(${distance}px)` }, { transform: "none" }],
    { duration: speed, easing: "cubic-bezier(.4, 0, .2, 1)" }
  );
}

// While tiles grow and shrink, the list would jump around. This steers the
// scrolling so the clicked tile glides to a spot where its text can be read.
let glide = 0;
function glideTo(project, startTop) {
  cancelAnimationFrame(glide);
  const tile = project.firstElementChild; // the card, or the flower for the secret project
  const isOpen = project.classList.contains("is-open");
  const list = desktop.matches ? main : window;
  const viewTop = document.querySelector(".header").offsetHeight + (desktop.matches ? 0 : 12);
  const viewBottom = window.innerHeight;

  let endTop = startTop;
  if (isOpen) {
    const text = project.querySelector(".card-text");
    const height =
      text.getBoundingClientRect().top - tile.getBoundingClientRect().top +
      project.querySelector(".card-text-inner").scrollHeight;
    if (startTop + height > viewBottom) endTop = viewBottom - height - 14;
    if (endTop < viewTop) endTop = viewTop;
  }

  const started = performance.now();
  const duration = calm.matches ? 0 : speed + 50;
  function step() {
    const t = duration ? Math.min((performance.now() - started) / duration, 1) : 1;
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    const wanted = startTop + (endTop - startTop) * eased;
    list.scrollBy(0, tile.getBoundingClientRect().top - wanted);
    if (t < 1) glide = requestAnimationFrame(step);
  }
  step();
}

// Scrolling by hand always wins over the glide.
["wheel", "touchstart"].forEach((type) =>
  window.addEventListener(type, () => cancelAnimationFrame(glide), { passive: true })
);

// Clicking a card opens it. Clicking an open card closes it.
projects.forEach((project) => {
  const button = project.querySelector("button[aria-expanded]");
  if (!button) return;
  button.addEventListener("click", () => {
    const isOpen = project.classList.contains("is-open");
    const top = project.firstElementChild.getBoundingClientRect().top;
    history.pushState(null, "", isOpen ? location.pathname : "#" + project.id);
    showProjectFromAddress();
    glideTo(project, top);
  });
});

// Clicking "about" shows the about text. Clicking it again hides it.
aboutLink.addEventListener("click", (event) => {
  event.preventDefault();
  cancelAnimationFrame(glide);
  const isOpen = document.body.classList.contains("about-open");
  history.pushState(null, "", isOpen ? location.pathname : "#about");
  showProjectFromAddress();
});

// Clips play only while they are on screen. Click one to pause or resume it.
// Every clip starts muted. Ones with sound can be turned up with their own controls.
// Visitors who ask for less motion get still frames with play buttons instead.
const clips = document.querySelectorAll(".images video");
const watcher = new IntersectionObserver((entries) => {
  entries.forEach(({ target: clip, isIntersecting }) => {
    clip.onScreen = isIntersecting;
    if (!isIntersecting) {
      clip.pause();
      clip.muted = true; // so it never comes back with sound by surprise
    } else if (!calm.matches && !clip.dataset.paused) clip.play().catch(() => {});
  });
}, { threshold: 0.2 });
clips.forEach((clip) => {
  watcher.observe(clip);
  if ("sound" in clip.dataset) {
    clip.addEventListener("volumechange", () => { // only one clip is heard at a time
      if (!clip.muted) clips.forEach((other) => { if (other !== clip) other.muted = true; });
    });
  }
  if (calm.matches) clip.controls = true;
  if (clip.controls) { // its own buttons handle clicks; a clip paused by hand stays paused
    clip.addEventListener("pause", () => { if (clip.onScreen && !document.hidden) clip.dataset.paused = "yes"; });
    clip.addEventListener("play", () => { delete clip.dataset.paused; });
    return;
  }
  clip.addEventListener("click", () => {
    if (clip.paused) {
      delete clip.dataset.paused;
      clip.play();
    } else {
      clip.dataset.paused = "yes";
      clip.pause();
    }
  });
});

// Slideshows: arrows and a counter. Swiping works too.
// Add data-autoplay to a slideshow in index.html to make it advance by itself.
const AUTOPLAY_EVERY = 4000; // milliseconds

document.querySelectorAll(".slideshow").forEach((show) => {
  const track = show.querySelector(".slides");
  const count = track.children.length;
  let current = 0;
  let timer = null;
  let settle = null;

  show.setAttribute("role", "group");
  const controls = document.createElement("div");
  controls.className = "slide-controls";
  controls.innerHTML =
    '<button type="button" aria-label="Previous image">←</button>' +
    '<span></span>' +
    '<button type="button" aria-label="Next image">→</button>';
  show.append(controls);
  const [previous, counter, next] = controls.children;

  function goTo(index) {
    const wraps = index < 0 || index >= count;
    current = (index + count) % count;
    counter.textContent = `${current + 1} / ${count}`;
    track.scrollTo({
      left: current * track.clientWidth,
      behavior: wraps || calm.matches ? "instant" : "smooth",
    });
  }

  // Autoplay runs only on screen, and stops for good once someone takes over.
  function takeOver() {
    clearInterval(timer);
    delete show.dataset.autoplay;
    counter.setAttribute("aria-live", "polite");
  }
  new IntersectionObserver(([entry]) => {
    clearInterval(timer);
    if (entry.isIntersecting) {
      // Fetch the rest of the images now, so the next one is ready to show.
      track.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    }
    if (entry.isIntersecting && "autoplay" in show.dataset && !calm.matches) {
      timer = setInterval(() => goTo(current + 1), AUTOPLAY_EVERY);
    }
  }, { threshold: 0.4 }).observe(show);

  const step = (by) => { takeOver(); goTo(current + by); };
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));

  track.addEventListener("click", takeOver); // the click opens the light box

  // Keeps the counter right after a swipe, trackpad scroll or arrow key.
  ["touchstart", "wheel", "keydown"].forEach((type) =>
    track.addEventListener(type, (event) => {
      if (type === "wheel" && Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      takeOver();
    }, { passive: true })
  );
  track.addEventListener("scroll", () => {
    clearTimeout(settle);
    settle = setTimeout(() => {
      if (!track.clientWidth) return; // hidden while its project is closed
      current = Math.round(track.scrollLeft / track.clientWidth);
      counter.textContent = `${current + 1} / ${count}`;
    }, 150);
  });

  // Stays on the same image when the window changes size or the project reopens.
  new ResizeObserver(() => {
    track.scrollTo({ left: current * track.clientWidth, behavior: "instant" });
  }).observe(track);

  goTo(0);
});

// Light box: click any project image to see it full screen.
// Arrows, arrow keys and swiping move through the project's images.
// Escape, the close button or a click on the image closes it.
const lightbox = document.createElement("dialog");
lightbox.className = "lightbox";
lightbox.setAttribute("aria-label", "Enlarged image");
lightbox.innerHTML =
  '<img alt="">' +
  '<button type="button" class="lightbox-close" aria-label="Close">×</button>' +
  '<button type="button" class="lightbox-previous" aria-label="Previous image">←</button>' +
  '<span class="lightbox-count" aria-live="polite"></span>' +
  '<button type="button" class="lightbox-next" aria-label="Next image">→</button>';
document.body.append(lightbox);

const bigImage = lightbox.querySelector("img");
let lightboxImages = [];
let lightboxIndex = 0;

function showInLightbox(index) {
  lightboxIndex = (index + lightboxImages.length) % lightboxImages.length;
  const source = lightboxImages[lightboxIndex];
  bigImage.removeAttribute("srcset"); // clears the last image straight away
  bigImage.src = source.currentSrc || source.src; // already loaded, so it shows at once
  bigImage.sizes = "100vw";
  bigImage.srcset = source.srcset; // then the sharpest version that fits the screen
  bigImage.alt = source.alt;
  lightbox.querySelector(".lightbox-count").textContent =
    `${lightboxIndex + 1} / ${lightboxImages.length}`;
}

function openLightbox(image) {
  lightboxImages = [...image.closest(".project").querySelectorAll(".images img")];
  showInLightbox(lightboxImages.indexOf(image));
  document.documentElement.classList.add("lightbox-open");
  lightbox.showModal();
}

document.querySelectorAll(".images img").forEach((image) => {
  image.tabIndex = 0;
  image.setAttribute("role", "button");
  image.setAttribute("aria-haspopup", "dialog");
  image.addEventListener("click", () => openLightbox(image));
  image.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openLightbox(image);
  });
});

let swipeStart = null;
let swiped = false;
lightbox.addEventListener("click", (event) => {
  if (event.target.closest(".lightbox-previous")) showInLightbox(lightboxIndex - 1);
  else if (event.target.closest(".lightbox-next")) showInLightbox(lightboxIndex + 1);
  else if (!swiped) lightbox.close();
  swiped = false;
});
lightbox.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") showInLightbox(lightboxIndex - 1);
  if (event.key === "ArrowRight") showInLightbox(lightboxIndex + 1);
});
lightbox.addEventListener("touchstart", (event) => {
  swiped = false;
  // Leave two-finger zooming, and moving around a zoomed image, to the phone.
  const isZoomed = window.visualViewport && window.visualViewport.scale > 1.01;
  swipeStart = event.touches.length === 1 && !isZoomed ? event.touches[0].clientX : null;
}, { passive: true });
lightbox.addEventListener("touchend", (event) => {
  if (swipeStart === null) return;
  const distance = event.changedTouches[0].clientX - swipeStart;
  swipeStart = null;
  if (Math.abs(distance) < 50) return;
  swiped = true;
  showInLightbox(lightboxIndex + (distance < 0 ? 1 : -1));
});
lightbox.addEventListener("close", () => {
  document.documentElement.classList.remove("lightbox-open");
});

// Clicking the name returns to the homepage without reloading.
document.querySelector(".home-link").addEventListener("click", (event) => {
  event.preventDefault();
  cancelAnimationFrame(glide);
  history.pushState(null, "", location.pathname);
  showProjectFromAddress();
  window.scrollTo(0, 0);
  main.scrollTop = 0;
});

// Keeps the browser's back and forward buttons working.
window.addEventListener("popstate", () => {
  if (lightbox.open) lightbox.close();
  cancelAnimationFrame(glide);
  showProjectFromAddress();
});

// First load: show the right project straight away, then switch motion on.
const firstProject = showProjectFromAddress();
if (firstProject) firstProject.firstElementChild.scrollIntoView({ block: desktop.matches ? "nearest" : "start" });
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("ready")));
