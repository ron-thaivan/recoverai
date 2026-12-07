/* Landing page behavior: tone shifts, the scroll story, reveals and the water-bead backdrop. */
(function () {
  "use strict";

  // Where "Ask for a free audit" should go (a form or mailto: link). Empty keeps the button hidden.
  var CONTACT_URL = "";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var body = document.body;
  var header = document.querySelector(".site-header");

  /* ---------- audit link ---------- */
  if (CONTACT_URL) {
    var a = document.getElementById("audit-link");
    a.href = CONTACT_URL; a.hidden = false;
    document.getElementById("audit-pending").hidden = true;
  }

  /* ---------- section tones (the page color shifts as you scroll) ---------- */
  var toneObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) body.dataset.tone = e.target.dataset.tone; });
  }, { rootMargin: "-50% 0px -50% 0px" });
  document.querySelectorAll("main [data-tone], footer[data-tone]").forEach(function (el) { toneObserver.observe(el); });

  /* ---------- the scroll story: the conversation ages, then gets flagged ---------- */
  var phone = document.querySelector(".phone");
  var seenWhen = phone.querySelector(".seen-when");
  var seenText = ["just now", "2 days ago", "6 days ago", "6 days ago", "6 days ago"];
  function setState(n) {
    for (var i = 1; i <= 4; i++) phone.classList.toggle("s" + i, n >= i);
    phone.dataset.state = n;
    seenWhen.textContent = seenText[n];
  }
  var stepObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) setState(+e.target.dataset.step); });
  }, { rootMargin: "-45% 0px -45% 0px" });
  document.querySelectorAll("[data-step]").forEach(function (el) { stepObserver.observe(el); });

  /* ---------- reveals ---------- */
  var revealEls = document.querySelectorAll(".reveal, .slip-row");
  var groups = new Map();
  revealEls.forEach(function (el) {
    var list = groups.get(el.parentElement) || [];
    list.push(el); groups.set(el.parentElement, list);
    el.style.setProperty("--i", list.length - 1);
  });
  var revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target, i = +getComputedStyle(el).getPropertyValue("--i") || 0;
      if (el.classList.contains("slip-row")) setTimeout(function () { el.classList.add("is-in"); }, i * 140);
      else el.classList.add("is-in");
      revealObserver.unobserve(el);
    });
  }, { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
  revealEls.forEach(function (el) { revealObserver.observe(el); });

  /* ---------- scroll-linked: header and "how it works" progress line ---------- */
  var howSection = document.querySelector(".how");
  var howTrack = document.querySelector(".how-track");
  var canvas = document.querySelector(".beads");
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      header.classList.toggle("scrolled", window.scrollY > 24);
      var r = howSection.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height * 0.75)));
      howTrack.style.setProperty("--progress", reduceMotion ? 1 : p.toFixed(3));
      if (!reduceMotion && window.scrollY < vh * 1.2) canvas.style.transform = "translateY(" + (window.scrollY * 0.3).toFixed(1) + "px)";
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- water beading on a coated panel ---------- */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6d2b79f5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function drawBeads() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // a soft reflection streak across the paint
    var sheen = ctx.createLinearGradient(w * 0.2, 0, w * 0.9, h);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(0.45, "rgba(150,190,215,0.10)");
    sheen.addColorStop(0.55, "rgba(255,255,255,0.05)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, w, h);

    var rand = rng(20261207);
    var count = Math.round((w * h) / 2600);
    for (var n = 0; n < count; n++) {
      var x = rand() * w, y = rand() * h;
      // denser toward the right, lighter behind the headline
      var keep = 0.25 + 0.75 * (x / w);
      if (rand() > keep) continue;
      var r = 1.2 + Math.pow(rand(), 3) * 10;
      var squash = 0.82 + rand() * 0.18;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, squash);

      ctx.beginPath(); ctx.arc(r * 0.22, r * 0.3, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(3,10,18,0.35)"; ctx.fill();

      var g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, "rgba(220,236,245,0.22)");
      g.addColorStop(0.7, "rgba(120,160,190,0.07)");
      g.addColorStop(1, "rgba(200,225,240,0.20)");
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.fill();

      if (r > 2.2) {
        ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.28, r * 0.17, -0.6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255," + (0.45 + rand() * 0.35).toFixed(2) + ")"; ctx.fill();
      }
      ctx.restore();
    }
  }
  var resizeTimer;
  window.addEventListener("resize", function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawBeads, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawBeads); else drawBeads();
  drawBeads();
})();
