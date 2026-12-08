/* Landing page behavior.
   - The "Flagged this week" table is produced live by the rules engine from the sample shop.
   - Motion (GSAP + ScrollTrigger + SplitText): a title page whose name rises in on load, one hero entrance on arrival, heading line reveals, section content fading up on scroll,
     and one pinned moment ("One price, one week"). Everything rests under reduced motion. */
(function () {
  "use strict";

  // Audit requests post to the founder's Google Form ("RecoverAI free audit requests").
  var FORM_VIEW_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfnhvNpFCPQvYROo_ppfemB16k4xz_OKd7BEgGOL9BTX9sPyQ/viewform";
  var SAMPLE_AS_OF = "2026-12-07";
  var FACT_ROWS = 4;

  var E = window.RecoverEngine;
  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger && window.SplitText);
  var motionOn = hasGsap && !reduceMotion;
  if (!motionOn) root.classList.add("motion-off");

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* ---------- free audit request form ---------- */
  (function () {
    var toggle = $("audit-toggle"), panel = $("audit-panel"), form = $("audit-form");
    if (!toggle || !panel || !form) return;
    var status = $("audit-status"), submit = $("audit-submit"), done = $("audit-done");

    function refreshTriggers() { if (window.ScrollTrigger) window.ScrollTrigger.refresh(); }
    function setOpen(open) {
      toggle.setAttribute("aria-expanded", String(open));
      panel.classList.toggle("is-open", open);
      if (open) {
        panel.removeAttribute("inert");
        setTimeout(function () { $("f-name").focus({ preventScroll: true }); }, reduceMotion ? 0 : 260);
      } else {
        panel.setAttribute("inert", "");
      }
      setTimeout(refreshTriggers, 480);
    }
    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      submit.disabled = true;
      status.textContent = "Sending…";
      // Google Forms doesn't allow reading the reply from another site, so a completed
      // request counts as sent; a network failure shows the fallback link.
      fetch(form.action, { method: "POST", mode: "no-cors", body: new URLSearchParams(new FormData(form)) })
        .then(function () {
          status.textContent = "";
          form.hidden = true;
          done.hidden = false;
          done.focus({ preventScroll: true });
          toggle.disabled = true;
          toggle.textContent = "Request sent";
          setTimeout(refreshTriggers, 100);
        })
        .catch(function () {
          submit.disabled = false;
          status.textContent = "";
          var msg = el("span", null, "Couldn't send. Check your connection and try again, or ");
          var link = el("a", null, "use the Google form");
          link.href = FORM_VIEW_URL; link.target = "_blank"; link.rel = "noopener";
          status.appendChild(msg); status.appendChild(link); status.appendChild(document.createTextNode("."));
        });
    });
  })();

  if (E && $("rules-version")) $("rules-version").textContent = E.RULES_VERSION;

  /* ---------- title page: the name is sized to span the full content width exactly ---------- */
  var mark = document.querySelector(".title-mark");
  function fitMark() {
    if (!mark) return;
    var box = mark.parentElement, cs = getComputedStyle(box);
    var room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    /* the reduced-motion rule gives every property a 1ms transition, which would make this
       measure the old size; the name never animates its size, so switch transitions off */
    mark.style.transition = "none";
    mark.style.fontSize = "100px";
    var w = mark.scrollWidth;
    if (w) mark.style.fontSize = Math.min(99.5 * room / w, 460).toFixed(2) + "px";
  }
  fitMark();
  /* fonts.ready can resolve before the display face has even been requested, so wait for
     Playfair itself; without this the name stays sized to the fallback font when motion is off */
  if (document.fonts && document.fonts.load) document.fonts.load('400 100px "Playfair Display"', "RecoverAI").then(fitMark, fitMark);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitMark);
  window.addEventListener("load", fitMark);
  var fitTimer;
  window.addEventListener("resize", function () { clearTimeout(fitTimer); fitTimer = setTimeout(fitMark, 120); });

  /* ---------- bar: gains a hairline once you scroll past the hero ---------- */
  var bar = $("bar");
  var front = document.querySelector(".front");
  var ticking = false;
  function updateBar() {
    ticking = false;
    var limit = front ? front.offsetTop + front.offsetHeight - bar.offsetHeight : 40;
    bar.classList.toggle("is-scrolled", window.scrollY > limit);
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(updateBar); } }, { passive: true });
  updateBar();

  /* ---------- barcode (label furniture, decorative) ---------- */
  (function drawBarcode() {
    var svg = $("barcode");
    if (!svg) return;
    var seed = 0, s = "RECOVERAI-DETAIL-049";
    for (var i = 0; i < s.length; i++) seed = (seed * 31 + s.charCodeAt(i)) >>> 0;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    var x = 0, ns = "http://www.w3.org/2000/svg", bar = true;
    while (x < 220) {
      var w = 1 + Math.floor(rnd() * 4);
      if (bar) {
        var r = document.createElementNS(ns, "rect");
        r.setAttribute("x", x); r.setAttribute("y", 0); r.setAttribute("width", w); r.setAttribute("height", 56);
        r.setAttribute("fill", "currentColor");
        svg.appendChild(r);
      }
      x += w; bar = !bar;
    }
  })();

  /* ---------- flagged this week: the engine on the sample shop ---------- */
  function firstName(name) { return String(name || "").replace(/\s*\(sample\)\s*$/i, "").split(" ")[0] || "Customer"; }

  function priceCell(opp) {
    var span = el("span", "fact-price num r");
    if (opp.value && opp.value.currency) {
      span.textContent = E.fmtMoney(opp.value.amount, opp.value.currency);
    } else {
      span.classList.add("unknown");
      span.textContent = "—";
      span.setAttribute("aria-label", opp.value ? "price without currency" : "no price given");
    }
    return span;
  }

  function copyText(text, btn) {
    function done() {
      btn.classList.add("copied");
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { btn.classList.remove("copied"); }, 1600);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () {});
    } else {
      var ta = el("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {}
      ta.remove();
    }
  }

  function renderFacts(opps) {
    var list = $("facts-list");
    list.textContent = "";
    var rows = [];
    opps.slice(0, FACT_ROWS).forEach(function (opp, i) {
      var li = el("li");
      var id = "fact-more-" + i;
      var btn = el("button", "fact-row");
      btn.type = "button";
      btn.dataset.status = opp.status;
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", id);

      var who = el("span", "fact-who", firstName(opp.customer) + " ");
      who.appendChild(el("small", null, E.CHANNEL_LABELS[opp.channel] || "Other"));
      var job = el("span", "fact-job", [opp.service, opp.vehicle].filter(Boolean).join(", "));
      var days = el("span", "fact-days num r", opp.daysSinceLast + (opp.daysSinceLast === 1 ? " day" : " days"));
      btn.appendChild(who); btn.appendChild(job); btn.appendChild(priceCell(opp)); btn.appendChild(days);

      var more = el("div", "fact-more"); more.id = id; more.setAttribute("role", "region");
      more.setAttribute("aria-label", "Why " + firstName(opp.customer) + " was flagged");
      var clip = el("div"); var inner = el("div", "fact-more-inner");
      inner.appendChild(el("p", "fact-reason", opp.reason));
      inner.appendChild(el("p", "fact-draft", opp.draft));
      var tools = el("div", "fact-tools");
      var copy = el("button", "btn btn-ghost copy-btn"); copy.type = "button";
      var swap = el("span", "swap"); swap.appendChild(el("span", "idle", "Copy reply")); swap.appendChild(el("span", "done", "Copied"));
      copy.appendChild(swap);
      copy.addEventListener("click", function () { copyText(opp.draft, copy); });
      tools.appendChild(copy);
      tools.appendChild(el("p", "fact-note", "You send it yourself. Nothing goes out from here."));
      inner.appendChild(tools);
      clip.appendChild(inner); more.appendChild(clip);
      if (!("inert" in HTMLElement.prototype)) more.hidden = false; else more.inert = true;

      btn.addEventListener("click", function () { toggleRow(rows, i); });
      li.appendChild(btn); li.appendChild(more);
      list.appendChild(li);
      rows.push({ btn: btn, more: more });
    });

    var rest = opps.length - FACT_ROWS;
    if (rest > 0) {
      var li2 = el("li", "fact-more-link");
      var a2 = el("a", "text-link", rest + " more in the demo →"); a2.href = "demo.html";
      li2.appendChild(a2);
      list.appendChild(li2);
    }
    $("facts-count").textContent = String(opps.length);
    return rows;
  }

  function toggleRow(rows, idx, forceOpen) {
    rows.forEach(function (r, i) {
      var open = i === idx ? (forceOpen === true ? true : r.btn.getAttribute("aria-expanded") !== "true") : false;
      r.btn.setAttribute("aria-expanded", open ? "true" : "false");
      r.more.classList.toggle("open", open);
      if ("inert" in r.more) r.more.inert = !open;
    });
  }

  var factRows = null;
  var factsReady = (function loadFacts() {
    if (!E || !window.fetch) return Promise.resolve(null);
    return fetch("data/sample-shop.csv")
      .then(function (r) { if (!r.ok) throw new Error("load"); return r.text(); })
      .then(function (text) {
        var opts = { asOf: SAMPLE_AS_OF, waitingDays: E.DEFAULTS.waitingDays, quietDays: E.DEFAULTS.quietDays, maxAgeDays: E.DEFAULTS.maxAgeDays, maxRows: E.DEFAULTS.maxRows };
        var res = E.run(text, opts);
        var flagged = res.opportunities.filter(function (o) { return o.status === "quiet" || o.status === "waiting"; });
        flagged.sort(function (a, b) {
          var av = a.value && a.value.currency ? a.value.amount : -1;
          var bv = b.value && b.value.currency ? b.value.amount : -1;
          return (bv - av) || (a.daysSinceLast - b.daysSinceLast);
        });
        factRows = renderFacts(flagged);
        return factRows;
      })
      .catch(function () { return null; }); // keeps the static fallback row
  })();

  /* ---------- motion ---------- */
  if (!motionOn) return;

  var gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger, window.SplitText);
  var EASE = "expo.out";

  function splitLines(node) {
    return window.SplitText.create(node, { type: "lines", mask: "lines", linesClass: "split-line", autoSplit: true });
  }

  function start() {
    /* title page entrance, once on load: the letters rise out of a mask, the lines above and below follow */
    if (mark) {
      fitMark();
      gsap.set(mark, { visibility: "visible" });
      var markSplit = window.SplitText.create(mark, { type: "chars", mask: "chars" });
      fitMark(); // the char masks change the measured width
      gsap.timeline({ defaults: { ease: EASE } })
        .from(markSplit.chars, { yPercent: 105, duration: 1.2, stagger: 0.045 })
        .from(".title-meta > *, .title-line, .title-cue", { y: 14, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.45);
      /* as the page scrolls on, the name drifts up a little slower than the page */
      gsap.to(mark, { yPercent: -22, ease: "none", scrollTrigger: { trigger: ".title", start: "top top", end: "bottom top", scrub: true } });
    }
    /* the week graphic plays once on load: the days rule in, the price is asked and answered,
       the dotted line runs through the empty days, and Sunday's flag lands */
    var quiet = document.querySelector(".quiet");
    if (quiet) {
      var qq = gsap.utils.selector(quiet);
      gsap.timeline({ delay: 0.3, defaults: { ease: "power3.out" } })
        .from(qq(".quiet-cols i"), { scaleY: 0, duration: 0.9, stagger: 0.05, ease: "power2.out" })
        .from(qq(".quiet-days li"), { autoAlpha: 0, y: 6, duration: 0.5, stagger: 0.05 }, 0.15)
        .from(qq(".q-in"), { autoAlpha: 0, y: 12, duration: 0.6 }, 0.7)
        .from(qq(".q-out"), { autoAlpha: 0, y: 12, duration: 0.6 }, 1.1)
        .from(qq(".q-seen"), { autoAlpha: 0, duration: 0.4 }, 1.45)
        .from(qq(".q-line"), { scaleX: 0, duration: 1.6, ease: "power1.inOut" }, 1.7)
        .from(qq(".quiet-flag"), { autoAlpha: 0, scale: 1.3, duration: 0.45, ease: "back.out(2)" }, 3.2);
    }

    /* hero entrance, once, when it reaches the reader (the title page now opens the site) */
    var h1 = document.querySelector(".front-title");
    var copy = document.querySelector(".front-copy");
    var facts = document.querySelector(".facts");
    gsap.set([h1, copy, facts], { visibility: "visible" });
    var heroSplit = splitLines(h1);
    var tl = gsap.timeline({ defaults: { ease: EASE }, scrollTrigger: { trigger: ".front", start: "top 72%", once: true } });
    tl.from(heroSplit.lines, { yPercent: 108, duration: 1.05, stagger: 0.09 })
      .from(copy, { y: 18, autoAlpha: 0, duration: 0.8 }, 0.35)
      .fromTo(facts, { clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0% 0)", duration: 0.9, ease: "power4.out", clearProps: "clipPath" }, 0.45);
    factsReady.then(function (rows) {
      var items = facts.querySelectorAll(".facts-list > li");
      tl.from(items, { y: 10, autoAlpha: 0, duration: 0.5, stagger: 0.06, ease: "power3.out" }, 0.8);
      if (rows && rows.length) {
        tl.call(function () {
          var touched = rows.some(function (r) { return r.btn.getAttribute("aria-expanded") === "true"; });
          if (!touched) toggleRow(rows, 0, true);
        }, null, "+=0.5");
      }
    });

    /* section headings: lines rise out of a mask when they reach the reader */
    document.querySelectorAll("main [data-split]").forEach(function (node) {
      var s = splitLines(node);
      gsap.from(s.lines, { yPercent: 108, duration: 0.95, ease: EASE, stagger: 0.08, scrollTrigger: { trigger: node, start: "top 86%", once: true } });
    });

    /* the rest of each section fades up as it reaches the reader, once.
       Opacity only (never visibility), so links and buttons stay focusable before they appear. */
    var REVEAL = [
      ".slip-intro .prose", ".slip-list li",
      ".dir-list li > :not(.dir-n)",
      ".warn-list > div",
      ".price-figure", ".barcode", ".price-body > .prose", ".price-actions",
      ".faq-list > details",
      ".foot-grid > *"
    ].join(", ");
    var pending = new Set(); // registered here and not shown yet
    function show(nodes, opts) {
      nodes.forEach(function (n) { pending.delete(n); });
      gsap.to(nodes, Object.assign({ opacity: 1, y: 0, duration: 0.9, ease: "power3.out", overwrite: true }, opts));
    }
    function reveal(targets) {
      if (!targets.length) return function () {};
      targets.forEach(function (n) { pending.add(n); });
      gsap.set(targets, { opacity: 0, y: 26 });
      window.ScrollTrigger.batch(targets, {
        start: "top 90%",
        once: true,
        interval: 0.08,
        onEnter: function (batch) {
          /* a long jump fires many at once: ones already scrolled past just appear, the rest stagger */
          var past = batch.filter(function (n) { return n.getBoundingClientRect().bottom < 0; });
          var inView = batch.filter(function (n) { return past.indexOf(n) < 0; });
          if (past.length) show(past, { duration: 0.01 });
          if (inView.length) show(inView, { stagger: Math.min(0.09, 0.6 / inView.length) });
        }
      });
      return function () { targets.forEach(function (n) { pending.delete(n); }); };
    }
    reveal(gsap.utils.toArray(REVEAL));
    /* safety net: after any scroll settles, nothing at or above the fold stays hidden */
    window.ScrollTrigger.addEventListener("scrollEnd", function () {
      var late = [];
      pending.forEach(function (n) { if (n.getBoundingClientRect().top < window.innerHeight && !gsap.isTweening(n)) late.push(n); });
      if (late.length) show(late, { duration: 0.6, stagger: 0.06 });
    });
    /* keyboard users: anything that takes focus before its turn shows at once */
    document.addEventListener("focusin", function (e) {
      pending.forEach(function (n) { if (n.contains(e.target)) show([n], { duration: 0.2 }); });
    });

    /* the big direction numbers print in with their row */
    gsap.utils.toArray(".dir-list li").forEach(function (li, i) {
      gsap.from(li.querySelector(".dir-n"), { yPercent: 60, autoAlpha: 0, duration: 0.9, ease: EASE, delay: i * 0.08, scrollTrigger: { trigger: ".dir-list", start: "top 82%", once: true } });
    });

    /* the dark week fades in and out of the page instead of starting and stopping at a hard edge.
       The section before it darkens to the week's black as the week rises; the section after it
       arrives as dark as the week and turns back to stone once the week has gone. Each fade is
       scrubbed (it runs backwards too) and lasts about a third of a screen. The ground changes
       evenly; the ink flips light/dark quickly in the middle, where the ground is mid-grey and
       either ink still reads, so text never sits at its own colour for long. */
    var tok = getComputedStyle(document.documentElement);
    function tv(n) { return tok.getPropertyValue(n).trim(); }
    var DARK = { backgroundColor: tv("--walnut"), "--ink": tv("--ink-light"), "--ink-soft": "#c4c4c4", "--btn-fg": tv("--ink-dark"), "--focus": tv("--clay-light") };
    var LIGHT = { backgroundColor: tv("--stock"), "--ink": tv("--ink-dark"), "--ink-soft": tv("--ink-soft-dark"), "--btn-fg": tv("--paper"), "--focus": tv("--signal") };
    function pick(o, keys) { var r = {}; keys.forEach(function (k) { r[k] = o[k]; }); return r; }
    var INKS = ["--ink", "--ink-soft", "--btn-fg", "--focus"];
    /* layout position, not the on-screen box, so it holds while ScrollTrigger re-measures */
    function docTop(el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; }
    function groundFade(sec, from, to, startAt) {
      var span = function () { return Math.min(window.innerHeight * 0.34, 320); };
      gsap.set(sec, from);
      gsap.timeline({ scrollTrigger: { trigger: sec, scrub: true, start: startAt, end: function () { return startAt() + span(); } } })
        .fromTo(sec, pick(from, ["backgroundColor"]), { backgroundColor: to.backgroundColor, ease: "none", duration: 1, immediateRender: false }, 0)
        .fromTo(sec, pick(from, INKS), Object.assign(pick(to, INKS), { ease: "none", duration: 0.16, immediateRender: false }), 0.42);
    }
    var slipSec = document.querySelector(".slip"), weekSec = document.querySelector(".week");
    /* in: starts once the slip's top edge is off screen (or, on a tall phone stack, when the week is 80% down) */
    if (slipSec && weekSec) groundFade(slipSec, LIGHT, DARK, function () {
      var y = docTop(slipSec); return Math.max(y, y + slipSec.offsetHeight - window.innerHeight * 0.8);
    });

    /* the pinned week, desktop only */
    var mm = gsap.matchMedia();
    mm.add("(min-width: 901px) and (min-height: 640px)", function () {
      var week = document.querySelector(".week");
      week.classList.add("is-pinned");
      var q = gsap.utils.selector(week);
      var steps = q(".wk-step");
      var mark = q(".days-mark")[0];

      gsap.set(steps, { autoAlpha: 0, y: 28 });
      gsap.set(steps[0], { autoAlpha: 1, y: 0 });
      gsap.set(q(".msg.out, .seen, .gap-1, .gap-2"), { autoAlpha: 0, y: 10 });
      gsap.set(q(".flag"), { autoAlpha: 0, y: 24 });
      gsap.set(q(".stamp"), { autoAlpha: 0, scale: 1.6, rotation: -11 });
      gsap.set(q(".flag-draft, .flag-outcome"), { autoAlpha: 0, y: 10 });
      gsap.set(mark, { xPercent: 0 });

      var t = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.35 },
        scrollTrigger: { trigger: week, start: "top top", end: "+=360%", pin: true, scrub: 0.7, anticipatePin: 1, invalidateOnRefresh: true }
      });
      function swapStep(i, at) {
        t.to(steps[i - 1], { autoAlpha: 0, y: -28, duration: 0.3, ease: "power2.in" }, at)
         .to(steps[i], { autoAlpha: 1, y: 0, duration: 0.35 }, at + 0.22);
      }
      t.to(q(".msg.out"), { autoAlpha: 1, y: 0 }, 0.15)
       .to(q(".seen"), { autoAlpha: 1, y: 0, duration: 0.2 }, 0.55);
      swapStep(1, 1);
      t.to(mark, { xPercent: 200, duration: 0.6, ease: "power2.inOut" }, 1)
       .to(q(".gap-1"), { autoAlpha: 1, y: 0 }, 1.35);
      swapStep(2, 2);
      t.to(mark, { xPercent: 600, duration: 0.7, ease: "power2.inOut" }, 2)
       .to(q(".gap-2"), { autoAlpha: 1, y: 0 }, 2.4);
      swapStep(3, 3);
      t.to(q(".flag"), { autoAlpha: 1, y: 0, duration: 0.4 }, 3.05)
       .to(q(".stamp"), { autoAlpha: 1, scale: 1, rotation: -3, duration: 0.28, ease: "power4.out" }, 3.3)
       .to(q(".flag-draft"), { autoAlpha: 1, y: 0 }, 3.55);
      swapStep(4, 4);
      t.to(q(".flag-outcome"), { autoAlpha: 1, y: 0 }, 4.25)
       .to({}, { duration: 0.6 }, 4.6);

      return function () { week.classList.remove("is-pinned"); };
    });
    /* phones and short screens: the week is a plain stack, so it fades in like the rest */
    mm.add("(max-width: 900px), (max-height: 639px)", function () {
      return reveal(gsap.utils.toArray(".week-steps > li, .week .days, .week .thread"));
    });

    /* out: made after the pin so its position counts the pin's length; starts once the week's bottom edge is off screen */
    var dirSec = document.querySelector(".directions");
    if (dirSec && weekSec) groundFade(dirSec, DARK, LIGHT, function () { return docTop(dirSec); });

    window.ScrollTrigger.refresh();

    /* content above the pinned week changes height after load: the sample table fills in,
       its first row opens when the hero plays, a reader opens a row, an answer or the audit form.
       Any of these moves the week down, so its pin would start early and the section would jump
       up as it locks. Re-measure whenever the page's height actually changes. */
    var main = document.querySelector("main");
    if (main && "ResizeObserver" in window) {
      var lastH = main.offsetHeight, reTimer;
      new ResizeObserver(function () {
        clearTimeout(reTimer);
        reTimer = setTimeout(function () {
          var h = main.offsetHeight;
          if (Math.abs(h - lastH) < 2) return;
          lastH = h;
          window.ScrollTrigger.refresh();
          lastH = main.offsetHeight;
        }, 150);
      }).observe(main);
    }
  }

  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(start);
})();
