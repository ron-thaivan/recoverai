/* RecoverAI demo UI. All data stays in the browser. Imported text is only ever set with textContent. */
(function () {
  "use strict";
  var E = window.RecoverEngine;
  var ML = window.RecoverMyList;
  var MYLIST_KEY = "recoverai-mylist-v1";
  var MYLIST_REVIEWS_KEY = "recoverai-mylist-reviews-v1";
  var SAMPLE_URL = "data/sample-shop.csv";
  var SAMPLE_AS_OF = "2026-12-07";
  var MAX_FILE_BYTES = 2 * 1024 * 1024;

  var state = {
    csv: "", source: "sample", fileName: "",
    opts: { asOf: SAMPLE_AS_OF, waitingDays: E.DEFAULTS.waitingDays, quietDays: E.DEFAULTS.quietDays },
    result: null, reviews: {}, view: "followup", sort: "age", selected: null,
    entries: [], adding: false, editing: null
  };

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function announce(msg) { var l = $("live"); l.textContent = ""; setTimeout(function () { l.textContent = msg; }, 30); }

  /* ---------- review state, saved per dataset in this browser ---------- */
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function storeKey() { return state.source === "mine" ? MYLIST_REVIEWS_KEY : "recoverai-demo-v1:" + hash(state.csv); }
  function loadReviews() { try { state.reviews = JSON.parse(localStorage.getItem(storeKey()) || "{}") || {}; } catch (e) { state.reviews = {}; } }
  function saveReviews() { try { localStorage.setItem(storeKey(), JSON.stringify(state.reviews)); } catch (e) { /* private mode: keep in memory */ } }
  function review(id) { return state.reviews[id] || { state: "open" }; }
  function setReview(id, patch) { state.reviews[id] = Object.assign({}, review(id), patch); saveReviews(); }

  /* ---------- my list, saved in this browser ---------- */
  function loadEntries() { try { var v = JSON.parse(localStorage.getItem(MYLIST_KEY) || "[]"); state.entries = Array.isArray(v) ? v : []; } catch (e) { state.entries = []; } }
  function saveEntries() { try { localStorage.setItem(MYLIST_KEY, JSON.stringify(state.entries)); return true; } catch (e) { return false; } }
  function entryFor(oppId) { return state.entries.filter(function (x) { return "q-" + x.id === oppId; })[0]; }

  function loadMine() {
    state.source = "mine"; state.fileName = "";
    state.csv = ML.toCSV(state.entries);
    state.opts.asOf = ML.localToday(); $("as-of").value = state.opts.asOf;
    loadReviews();
    if (!state.entries.length) { state.adding = true; state.editing = null; state.view = "followup"; }
    analyze();
  }

  /* ---------- setup ---------- */
  function fillSelect(sel, values, unit, current) {
    values.forEach(function (v) { var o = el("option", null, v + " " + unit + (v === 1 ? "" : "s")); o.value = v; if (v === current) o.selected = true; sel.appendChild(o); });
  }
  fillSelect($("waiting-days"), [1, 2, 3], "day", state.opts.waitingDays);
  fillSelect($("quiet-days"), [2, 3, 5, 7, 14], "day", state.opts.quietDays);
  $("as-of").value = state.opts.asOf;

  $("as-of").addEventListener("change", function (e) { if (E.parseDate(e.target.value) != null) { state.opts.asOf = e.target.value; analyze(); } });
  $("waiting-days").addEventListener("change", function (e) { state.opts.waitingDays = +e.target.value; analyze(); });
  $("quiet-days").addEventListener("change", function (e) { state.opts.quietDays = +e.target.value; analyze(); });
  $("sort").addEventListener("change", function (e) { state.sort = e.target.value; renderList(); });
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { state.view = t.dataset.view; renderTabs(); renderList(); });
  });
  $("reset-sample").addEventListener("click", loadSample);
  $("open-report").addEventListener("click", openReport);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !document.body.classList.contains("detail-open") || !window.matchMedia("(max-width: 760px)").matches) return;
    var back = document.querySelector("#detail-body .back"); if (back) { e.preventDefault(); back.click(); }
  });
  $("use-mine").addEventListener("click", function () { state.selected = null; loadMine(); if (state.adding) openSheet(); });
  $("add-inquiry").addEventListener("click", function () { startAdd(null); });
  $("file-input").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) { showFatal("That file is " + Math.round(f.size / 1024) + " KB. The demo takes files up to 2 MB."); return; }
    var reader = new FileReader();
    reader.onload = function () {
      state.csv = String(reader.result); state.source = "file"; state.fileName = f.name; state.adding = false;
      state.opts.asOf = new Date().toISOString().slice(0, 10); $("as-of").value = state.opts.asOf;
      state.selected = null; loadReviews(); analyze();
    };
    reader.onerror = function () { showFatal("The file couldn’t be read. Check that it is a .csv file and try again."); };
    reader.readAsText(f);
  });

  function loadSample() {
    fetch(SAMPLE_URL).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (text) {
        state.csv = text; state.source = "sample"; state.fileName = ""; state.adding = false;
        state.opts.asOf = SAMPLE_AS_OF; $("as-of").value = SAMPLE_AS_OF;
        state.selected = null; loadReviews(); analyze();
      })
      .catch(function () { showFatal("The sample file didn’t load. Open this page through the local server (see README), not directly from disk."); });
  }

  /* ---------- analysis ---------- */
  function analyze() {
    try { state.result = E.run(state.csv, state.opts); }
    catch (err) { showFatal(err.message); return; }
    if (state.result.report.fatal) { showFatal(state.result.report.fatal); return; }
    $("fatal").hidden = true; $("app").hidden = false;
    state.result.opportunities.forEach(function (o) { o.review = review(o.id); });
    $("dataset-label").textContent = state.source === "sample" ? "Sample shop. These are not real customers."
      : state.source === "mine" ? "Your list. Saved only in this browser, on this device."
      : "Your file: " + state.fileName + ". Only in this browser.";
    $("reset-sample").hidden = state.source === "sample";
    $("use-mine").hidden = state.source === "mine";
    $("add-inquiry").hidden = state.source !== "mine";
    if (state.selected && !findOpp(state.selected)) state.selected = null;
    renderKeep();
    renderAll();
  }

  function showFatal(msg) {
    var f = $("fatal"); f.textContent = "";
    f.appendChild(el("h2", null, "This file can’t be used yet"));
    f.appendChild(el("p", null, msg));
    var b = el("button", "btn btn-primary", "Back to the sample"); b.type = "button"; b.addEventListener("click", loadSample);
    f.appendChild(b);
    f.hidden = false; $("app").hidden = true;
  }

  function findOpp(id) { return state.result.opportunities.filter(function (o) { return o.id === id; })[0]; }
  function flagged(o) { return o.status === "waiting" || o.status === "quiet"; }
  function inView(o, view) {
    var s = review(o.id).state;
    if (view === "followup") return flagged(o) && (s === "open" || s === "contacted");
    if (view === "review") return o.status === "review";
    if (view === "done") return flagged(o) && (s === "booked" || s === "lost" || s === "dismissed");
    return o.status === "excluded" || o.status === "recent";
  }

  /* ---------- rendering ---------- */
  function money(map, fallback) {
    var keys = Object.keys(map);
    if (!keys.length) return fallback;
    return keys.map(function (c) { return E.fmtMoney(map[c], c); }).join(" + ");
  }

  function renderAll() { renderSummary(); renderTabs(); renderList(); renderDetail(); }

  function renderSummary() {
    var opps = state.result.opportunities;
    var s = E.summarize(opps, state.reviews);
    var open = function (status) { return opps.filter(function (o) { var r = review(o.id).state; return o.status === status && (r === "open" || r === "contacted"); }).length; };
    $("t-waiting").textContent = open("waiting");
    $("t-quiet").textContent = open("quiet");
    $("t-review").textContent = s.review;
    $("m-potential").textContent = money(s.potential, "$0");
    $("m-unknown").textContent = s.potentialUnknown ? s.potentialUnknown + " more with no price given, or no currency. Not counted." : Object.keys(s.potential).length ? "Every open follow-up has a stated price." : "";
    $("m-booked").textContent = money(s.bookedValue, "None marked yet");
    $("m-booked").classList.toggle("is-empty", !Object.keys(s.bookedValue).length);

    var rep = state.result.report;
    if (state.source === "mine") { renderMineReport(); return; }
    var skipped = rep.invalid.length + rep.duplicates.length + rep.conflicts.length;
    $("import-summary").textContent = "Import: " + rep.rows.length + " rows used" + (skipped ? ", " + skipped + " set aside" : "") + (rep.warnings.length ? ", " + rep.warnings.length + " note" + (rep.warnings.length > 1 ? "s" : "") : "");
    var body = $("import-body"); body.textContent = "";
    function block(title, items, fmt) {
      if (!items.length) return;
      body.appendChild(el("h2", null, title));
      var ul = el("ul");
      items.forEach(function (it) { ul.appendChild(el("li", null, fmt(it))); });
      body.appendChild(ul);
    }
    block("Skipped, needs fixing", rep.invalid, function (x) { return "Line " + x.line + (x.recordId ? " (" + x.recordId + ")" : "") + ": " + x.reasons.join("; ") + "."; });
    block("Skipped, already imported", rep.duplicates, function (x) { return "Line " + x.line + " repeats line " + x.firstLine + " (" + x.recordId + ")."; });
    block("Skipped, conflicting", rep.conflicts, function (x) { return "Line " + x.line + ": " + x.message; });
    block("Notes", rep.warnings, function (x) { return "Line " + x.line + ": " + x.message; });
    if (rep.unknownColumns.length) block("Columns ignored", [rep.unknownColumns.join(", ")], function (x) { return x; });
    if (rep.tooManyRows) block("Too many rows", ["Only the first " + E.DEFAULTS.maxRows + " rows were used."], function (x) { return x; });
    if (!body.childNodes.length) body.appendChild(el("p", null, "Every row was used."));
    body.appendChild(el("p", "rules-version", "Rules version " + E.RULES_VERSION));
  }

  function renderMineReport() {
    var n = state.entries.length;
    $("import-summary").textContent = "Your list: " + n + " inquir" + (n === 1 ? "y" : "ies");
    var body = $("import-body"); body.textContent = "";
    body.appendChild(el("p", null, "Saved in this browser only. Clearing your browser data deletes it, so download a copy now and then."));
    var dl = el("button", "btn btn-quiet", "Download a copy (CSV)"); dl.type = "button";
    dl.disabled = !n;
    dl.addEventListener("click", function () {
      var blob = new Blob([ML.toCSV(state.entries, true)], { type: "text/csv" });
      var a = el("a"); a.href = URL.createObjectURL(blob); a.download = "recoverai-my-list-" + ML.localToday() + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    body.appendChild(dl);
    /* wipe the list and its marks from this browser; a second press within 5 seconds confirms */
    var del = el("button", "btn btn-quiet", "Delete my list"); del.type = "button";
    del.disabled = !n;
    var armed = false, disarm = null;
    del.addEventListener("click", function () {
      if (!armed) {
        armed = true; del.textContent = "Press again to delete";
        announce("Press again to delete all " + plural(n, "inquiry", "inquiries") + " and your marks from this browser. It can’t be undone.");
        disarm = setTimeout(function () { armed = false; del.textContent = "Delete my list"; }, 5000);
        return;
      }
      clearTimeout(disarm);
      try { localStorage.removeItem(MYLIST_KEY); localStorage.removeItem(MYLIST_REVIEWS_KEY); } catch (e) { /* nothing stored */ }
      state.entries = []; state.selected = null; state.editing = null;
      loadMine();
      announce("Your list and your marks were deleted from this browser");
      var sum = document.querySelector(".import-report summary"); if (sum) sum.focus();
    });
    body.appendChild(del);
    body.appendChild(el("p", "rules-version", "Rules version " + E.RULES_VERSION));
  }

  function renderTabs() {
    var opps = state.result.opportunities;
    ["followup", "review", "done", "other"].forEach(function (v) {
      $("c-" + v).textContent = opps.filter(function (o) { return inView(o, v); }).length;
    });
    document.querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-selected", String(t.dataset.view === state.view)); });
    revealTab();
  }

  /* On narrow screens the tabs scroll sideways in one row. Keep the selected tab in view
     (moving the row only, never the page) and fade whichever edge has more tabs past it. */
  var tabRow = document.querySelector(".tabs");
  function tabEdges() {
    var more = tabRow.scrollWidth - tabRow.clientWidth;
    tabRow.classList.toggle("more-left", more > 1 && tabRow.scrollLeft > 1);
    tabRow.classList.toggle("more-right", more > 1 && tabRow.scrollLeft < more - 1);
  }
  function revealTab() {
    var sel = tabRow.querySelector('[aria-selected="true"]');
    if (sel && tabRow.scrollWidth > tabRow.clientWidth) {
      var pad = 24, left = sel.offsetLeft, right = left + sel.offsetWidth; /* .tabs is position: relative, so offsets are within the row */
      if (left - pad < tabRow.scrollLeft) tabRow.scrollLeft = Math.max(0, left - pad);
      else if (right + pad > tabRow.scrollLeft + tabRow.clientWidth) tabRow.scrollLeft = right + pad - tabRow.clientWidth;
    }
    tabEdges();
  }
  tabRow.addEventListener("scroll", tabEdges, { passive: true });
  window.addEventListener("resize", revealTab);

  var STATUS_TEXT = { waiting: "Waiting on you", quiet: "Went quiet", review: "Needs a check", excluded: "Not flagged", recent: "Too recent" };
  var REVIEW_TEXT = { contacted: "Contacted", booked: "Booked", lost: "Lost", dismissed: "Dismissed" };

  function renderList() {
    var opps = state.result.opportunities.filter(function (o) { return inView(o, state.view); });
    opps.sort(state.sort === "value"
      ? function (a, b) { return (b.value && b.value.currency ? b.value.amount : -1) - (a.value && a.value.currency ? a.value.amount : -1) || b.daysSinceLast - a.daysSinceLast; }
      : function (a, b) { return b.daysSinceLast - a.daysSinceLast || a.id.localeCompare(b.id); });

    var ul = $("rows"); ul.textContent = "";
    var empty = $("empty");
    empty.hidden = !!opps.length;
    if (!opps.length) {
      empty.textContent = {
        followup: state.source === "mine"
          ? (state.entries.length ? "Nothing to follow up right now. Add new inquiries as they come in, or check back in a few days." : "Your list is empty. Add the inquiries you got this week: who asked, where, and any price you sent.")
          : "Nothing left to follow up. Change the settings above or load another file to look again.",
        review: "No inquiries need a check.",
        done: "Nothing marked yet. When you mark an inquiry contacted, booked, lost or dismissed, finished ones show up here.",
        other: "Every inquiry is in another list."
      }[state.view];
    }

    opps.forEach(function (o) {
      var li = el("li");
      var b = el("button", "row" + (o.id === state.selected ? " is-selected" : "")); b.type = "button";
      b.setAttribute("aria-pressed", String(o.id === state.selected));
      var top = el("span", "row-top");
      top.appendChild(el("span", "row-name", o.customer || "No name given"));
      var r = review(o.id).state;
      top.appendChild(el("span", "chip chip-" + (REVIEW_TEXT[r] ? "rv-" + r : o.status), REVIEW_TEXT[r] && r !== "open" ? REVIEW_TEXT[r] : STATUS_TEXT[o.status]));
      b.appendChild(top);
      b.appendChild(el("span", "row-job", [o.service, o.vehicle].filter(Boolean).join(", ") || "No service given"));
      var meta = el("span", "row-meta");
      meta.appendChild(el("span", null, o.reason));
      b.appendChild(meta);
      var known = o.value && o.value.currency;
      var val = el("span", "row-value", known ? E.fmtMoney(o.value.amount, o.value.currency) : o.value ? o.value.amount + ", no currency" : "Price unknown");
      if (!known) val.classList.add("is-unknown");
      b.appendChild(val);
      b.addEventListener("click", function () { select(o.id); });
      li.appendChild(b); ul.appendChild(li);
    });
  }

  function select(id) {
    state.selected = id; state.adding = false;
    renderList(); renderDetail();
    document.body.classList.add("detail-open");
    $("detail").focus({ preventScroll: window.innerWidth > 1000 });
  }

  function openSheet() { document.body.classList.add("detail-open"); $("detail").focus({ preventScroll: window.innerWidth > 1000 }); }

  function renderDetail() {
    if (state.adding) { renderAddForm(); return; }
    var o = state.selected && findOpp(state.selected);
    $("detail-empty").hidden = !!o;
    var d = $("detail-body"); d.hidden = !o; d.textContent = "";
    if (!o) { document.body.classList.remove("detail-open"); return; }
    var rv = review(o.id);

    var back = el("button", "back", "Back to the list"); back.type = "button";
    back.addEventListener("click", function () { document.body.classList.remove("detail-open"); state.selected = null; renderList(); renderDetail(); });
    d.appendChild(back);

    var head = el("div", "detail-head");
    head.appendChild(el("span", "chip chip-" + o.status, STATUS_TEXT[o.status]));
    head.appendChild(el("h2", null, o.customer || "No name given"));
    head.appendChild(el("p", "detail-job", [o.service, o.vehicle].filter(Boolean).join(", ")));
    d.appendChild(head);

    d.appendChild(el("p", "why", o.reason));

    if (o.flags.indexOf("value_unknown") !== -1 && (o.status === "waiting" || o.status === "quiet")) d.appendChild(el("p", "flag-note", "No price was given in this thread, so its value is unknown."));
    if (o.flags.indexOf("currency_missing") !== -1) d.appendChild(el("p", "flag-note", "A price was sent without a currency. It’s shown, but left out of totals and the draft."));

    /* evidence */
    d.appendChild(el("h3", "section-title", "What happened"));
    var ol = el("ol", "timeline");
    o.events.forEach(function (e) {
      var li = el("li", "tl-" + E.EVENTS[e.event].side);
      var line = el("p", "tl-line");
      line.appendChild(el("strong", null, E.EVENTS[e.event].label));
      var mine = state.source === "mine";  // typed-in entries have dates only, no real times
      var bits = [E.fmtDate(e._t) + (mine ? "" : timeOf(e.date))];
      if (e.channel) bits.push(E.CHANNEL_LABELS[e.channel] || e.channel);
      if (e._amount != null) bits.push(E.fmtMoney(e._amount, e.currency));
      line.appendChild(el("span", null, bits.join(", ")));
      li.appendChild(line);
      if (e.note) li.appendChild(el("p", "tl-note", "“" + e.note + "”"));
      if (!mine) li.appendChild(el("p", "tl-ref", "Record " + e.record_id + ", line " + e._line));
      ol.appendChild(li);
    });
    d.appendChild(ol);

    if (o.status !== "waiting" && o.status !== "quiet") {
      d.appendChild(el("p", "detail-foot", o.status === "review" ? (state.source === "mine" ? "Check the dates with Edit below." : "Fix the dates or names in your file, then load it again.") : o.status === "recent" ? "Not due yet. If nothing changes, it moves to To follow up once the wait in the settings above has passed." : "RecoverAI won’t suggest a follow-up for this one."));
      appendEntryTools(d, o);
      return;
    }

    /* draft */
    d.appendChild(el("h3", "section-title", "Reply you could send"));
    var ta = el("textarea", "draft"); ta.rows = 5; ta.value = rv.draft != null ? rv.draft : o.draft;
    ta.setAttribute("aria-label", "Reply draft");
    ta.addEventListener("copy", function () { setReview(o.id, { copied: true }); });
    ta.addEventListener("input", function () { setReview(o.id, { draft: ta.value }); });
    d.appendChild(ta);
    var dr = el("div", "draft-actions");
    var copy = el("button", "btn btn-primary", "Copy reply"); copy.type = "button";
    copy.addEventListener("click", function () {
      var done = function () { setReview(o.id, { copied: true }); copy.textContent = "Copied"; announce("Reply copied"); setTimeout(function () { copy.textContent = "Copy reply"; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); announce("Select the text and copy it"); });
      else { ta.select(); try { document.execCommand("copy"); done(); } catch (e) { announce("Select the text and copy it"); } }
    });
    dr.appendChild(copy);
    if (rv.draft != null && rv.draft !== o.draft) {
      var reset = el("button", "btn btn-quiet", "Restore the original"); reset.type = "button";
      reset.addEventListener("click", function () { setReview(o.id, { draft: null }); renderDetail(); });
      dr.appendChild(reset);
    }
    d.appendChild(dr);
    d.appendChild(el("p", "detail-foot", "RecoverAI never sends anything. Send this from your own phone or inbox."));

    /* outcome */
    d.appendChild(el("h3", "section-title", "What happened next?"));
    var seg = el("div", "outcome");
    [["contacted", "I followed up"], ["booked", "Booked"], ["lost", "Lost"], ["dismissed", "Dismiss"]].forEach(function (pair) {
      var b = el("button", "seg" + (rv.state === pair[0] ? " is-on" : ""), pair[1]); b.type = "button";
      b.setAttribute("aria-pressed", String(rv.state === pair[0]));
      b.addEventListener("click", function () {
        var patch = { state: pair[0] };
        if (pair[0] === "booked" && rv.amount == null && o.value && o.value.currency) { patch.amount = o.value.amount; patch.currency = o.value.currency; }
        setReview(o.id, patch); refresh(); announce("Marked " + pair[1].toLowerCase());
      });
      seg.appendChild(b);
    });
    d.appendChild(seg);

    if (rv.state === "booked") {
      var row = el("div", "outcome-extra");
      var lab = el("label", null, "Booked for ");
      var amt = el("input"); amt.type = "number"; amt.min = "0"; amt.step = "1"; amt.inputMode = "decimal";
      amt.value = rv.amount != null ? rv.amount : "";
      var cur = el("select");
      ["USD", "CAD", "GBP", "EUR", "AUD"].forEach(function (c) { var op = el("option", null, c); op.value = c; if ((rv.currency || "USD") === c) op.selected = true; cur.appendChild(op); });
      var commit = function () { var v = amt.value === "" ? null : Math.max(0, +amt.value); setReview(o.id, { amount: v, currency: cur.value }); renderSummary(); };
      amt.addEventListener("change", commit); cur.addEventListener("change", commit);
      lab.appendChild(amt); lab.appendChild(cur); row.appendChild(lab);
      row.appendChild(el("p", "detail-foot", "Enter what the customer actually booked. Leave it empty if you don’t know."));
      d.appendChild(row);
    }
    if (rv.state === "dismissed") {
      var row2 = el("div", "outcome-extra");
      var lab2 = el("label", null, "Why? ");
      var why = el("select");
      [["", "Choose a reason"], ["handled", "Already handled"], ["not_lead", "Not a real lead"], ["wrong", "Flagged by mistake"]].forEach(function (p) { var op = el("option", null, p[1]); op.value = p[0]; if ((rv.reason || "") === p[0]) op.selected = true; why.appendChild(op); });
      why.addEventListener("change", function () { setReview(o.id, { reason: why.value }); });
      lab2.appendChild(why); row2.appendChild(lab2); d.appendChild(row2);
    }
    if (rv.state && rv.state !== "open") {
      var undo = el("button", "btn btn-quiet", "Reopen"); undo.type = "button";
      undo.addEventListener("click", function () { setReview(o.id, { state: "open", amount: null, currency: null, reason: null }); refresh(); announce("Reopened"); });
      d.appendChild(undo);
    }
    appendEntryTools(d, o);
  }

  /* Edit, log a new message, or remove an inquiry the owner typed in. */
  function appendEntryTools(d, o) {
    var entry = state.source === "mine" && entryFor(o.id);
    if (!entry) return;
    d.appendChild(el("h3", "section-title", "New message in this thread?"));
    var log = el("div", "outcome outcome-2");
    [["them", "They wrote back today"], ["me", "I wrote back today"]].forEach(function (p) {
      var b = el("button", "seg", p[1]); b.type = "button";
      b.addEventListener("click", function () {
        var today = ML.localToday();
        var next = Object.assign({}, entry, { lastFrom: p[0], lastOn: today });
        if (ML.check(next, today).length) { announce("That date doesn’t fit this inquiry. Use Edit instead."); return; }
        Object.assign(entry, next); saveEntries();
        if (p[0] === "me") setReview(o.id, { state: "open" });
        reloadMine(o.id); announce("Updated");
      });
      log.appendChild(b);
    });
    d.appendChild(log);
    var tools = el("div", "entry-tools");
    var edit = el("button", "btn btn-quiet", "Edit details"); edit.type = "button";
    edit.addEventListener("click", function () { startAdd(entry); });
    var rm = el("button", "btn btn-quiet", "Remove from my list"); rm.type = "button";
    rm.addEventListener("click", function () {
      if (!window.confirm("Remove " + (entry.name || "this inquiry") + " from your list? This can’t be undone.")) return;
      state.entries = state.entries.filter(function (x) { return x !== entry; }); saveEntries();
      delete state.reviews[o.id]; saveReviews();
      state.selected = null; state.view = "followup"; reloadMine(null); renderTabs(); renderList();
      document.body.classList.remove("detail-open"); announce("Removed");
    });
    tools.appendChild(edit); tools.appendChild(rm);
    d.appendChild(tools);
  }

  function reloadMine(selectId) {
    state.csv = ML.toCSV(state.entries); state.selected = selectId;
    analyze();
    if (selectId) {
      var o = findOpp(selectId);
      if (o && !inView(o, state.view)) { state.view = ["followup", "review", "done", "other"].filter(function (v) { return inView(o, v); })[0] || state.view; renderTabs(); renderList(); }
    }
  }

  /* ---------- quick add ---------- */
  function startAdd(entry) {
    state.adding = true; state.editing = entry ? entry.id : null;
    if (!entry) state.selected = null;
    renderList(); renderDetail(); openSheet();
  }

  function field(labelText, input, hint) {
    var w = el("div", "qa-field");
    var lab = el("label", null, labelText); lab.htmlFor = input.id;
    if (hint) lab.appendChild(el("span", "opt", hint));
    w.appendChild(lab); w.appendChild(input);
    return w;
  }
  function input(id, type, value) { var i = el("input"); i.id = id; i.type = type; if (value != null) i.value = value; return i; }

  function renderAddForm() {
    var today = ML.localToday();
    var editing = state.editing ? state.entries.filter(function (x) { return x.id === state.editing; })[0] : null;
    /* a new entry starts from the last one's channel and date: owners type a batch in from one inbox at a time */
    var last = state.lastAdd || {};
    var askedDefault = last.askedOn && last.askedOn <= today ? last.askedOn : today;
    var e = editing || { name: "", channel: last.channel || "instagram", job: "", askedOn: askedDefault, price: "", priceOn: askedDefault, lastFrom: "them", lastOn: today };
    var lastTouched = !!editing;
    var addAgain = false;

    $("detail-empty").hidden = true;
    var d = $("detail-body"); d.hidden = false; d.textContent = "";
    var back = el("button", "back", "Back to the list"); back.type = "button";
    back.addEventListener("click", cancel);
    d.appendChild(back);

    var form = el("form", "qa"); form.noValidate = true;
    form.appendChild(el("h2", "qa-title", editing ? "Edit inquiry" : "Add an inquiry"));
    if (!editing && state.justAdded) form.appendChild(el("p", "qa-added", "Added " + state.justAdded + ". " + plural(state.entries.length, "inquiry", "inquiries") + " in your list."));
    state.justAdded = null;
    form.appendChild(el("p", "qa-lede", "Who asked, where, and any price you sent. Saved only in this browser."));
    if (!editing && !state.entries.length && iosSafariTab()) form.appendChild(el("p", "qa-tip", "On iPhone? Add RecoverAI to your Home Screen first (in Safari, tap Share, then Add to Home Screen) and start your list from the icon. A list started in Safari stays in Safari."));

    var name = input("qa-name", "text", e.name); name.autocomplete = "off"; name.maxLength = 80; name.required = true;
    form.appendChild(field("Customer name", name));

    var ch = el("select"); ch.id = "qa-channel";
    E.CHANNELS.forEach(function (c) { var op = el("option", null, E.CHANNEL_LABELS[c]); op.value = c; if (c === e.channel) op.selected = true; ch.appendChild(op); });
    var job = input("qa-job", "text", e.job); job.maxLength = 80; job.placeholder = "Interior detail, Tahoe";
    var asked = input("qa-asked", "date", e.askedOn); asked.max = today;

    var row1 = el("div", "qa-row");
    row1.appendChild(field("Where they asked", ch));
    row1.appendChild(field("Asked on", asked));
    form.appendChild(row1);
    form.appendChild(field("What they want", job, "optional"));

    var price = input("qa-price", "number", e.price); price.min = "0"; price.step = "1"; price.inputMode = "decimal"; price.placeholder = "0";
    var priceOn = input("qa-price-on", "date", e.priceOn || e.askedOn); priceOn.max = today;
    var row2 = el("div", "qa-row");
    var pf = field("Price you sent", price, "optional, USD");
    row2.appendChild(pf);
    var pof = field("Sent on", priceOn);
    row2.appendChild(pof);
    form.appendChild(row2);

    var who = el("fieldset", "qa-who");
    who.appendChild(el("legend", null, "Who sent the last message?"));
    var seg = el("div", "outcome outcome-2");
    var lastFrom = e.lastFrom;
    var whoBtns = {};
    [["them", "They did"], ["me", "I did"]].forEach(function (p) {
      var b = el("button", "seg", p[1]); b.type = "button";
      b.addEventListener("click", function () { lastFrom = p[0]; lastTouched = true; paintWho(); });
      whoBtns[p[0]] = b; seg.appendChild(b);
    });
    who.appendChild(seg);
    var lastOn = input("qa-last-on", "date", e.lastOn); lastOn.max = today;
    who.appendChild(field("On", lastOn));
    form.appendChild(who);

    function paintWho() {
      Object.keys(whoBtns).forEach(function (k) { whoBtns[k].classList.toggle("is-on", k === lastFrom); whoBtns[k].setAttribute("aria-pressed", String(k === lastFrom)); });
    }
    function syncPrice() {
      var has = price.value !== "";
      priceOn.disabled = !has; pof.classList.toggle("is-off", !has);
      if (!lastTouched) { lastFrom = has ? "me" : "them"; lastOn.value = has ? priceOn.value : asked.value; paintWho(); }
    }
    price.addEventListener("input", syncPrice);
    priceOn.addEventListener("change", syncPrice);
    asked.addEventListener("change", function () { if (price.value === "" || priceOn.value < asked.value) priceOn.value = asked.value; syncPrice(); });
    lastOn.addEventListener("change", function () { lastTouched = true; });
    paintWho(); syncPrice();

    var err = el("div", "qa-errors"); err.setAttribute("role", "alert");
    form.appendChild(err);

    var actions = el("div", "draft-actions");
    var save = el("button", "btn btn-primary", editing ? "Save changes" : "Add to my list"); save.type = "submit";
    var cancelBtn = el("button", "btn btn-quiet", "Cancel"); cancelBtn.type = "button";
    cancelBtn.addEventListener("click", cancel);
    actions.appendChild(save);
    if (!editing) {
      var again = el("button", "btn btn-quiet", "Add and start another"); again.type = "button";
      again.addEventListener("click", function () { addAgain = true; if (form.requestSubmit) form.requestSubmit(); else save.click(); });
      actions.appendChild(again);
    }
    if (state.entries.length || editing) actions.appendChild(cancelBtn);
    form.appendChild(actions);

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var keepGoing = addAgain && !editing; addAgain = false;
      var next = {
        id: editing ? editing.id : ML.newId(),
        name: name.value.trim(), channel: ch.value, job: job.value.trim(), askedOn: asked.value,
        price: price.value === "" ? null : +price.value, currency: "USD",
        priceOn: price.value === "" ? null : priceOn.value,
        lastFrom: lastFrom, lastOn: lastOn.value
      };
      var problems = ML.check(next, ML.localToday());
      err.textContent = "";
      if (problems.length) {
        var ul = el("ul"); problems.forEach(function (p) { ul.appendChild(el("li", null, p)); }); err.appendChild(ul);
        return;
      }
      if (editing) Object.assign(editing, next); else state.entries.push(next);
      var saved = saveEntries();
      if (saved) keepStorage();
      if (!editing) state.lastAdd = { channel: next.channel, askedOn: next.askedOn };
      if (keepGoing) {
        state.justAdded = next.name; state.adding = true; state.editing = null;
        reloadMine(null);
        announce(saved ? "Added " + next.name + ". Add the next one." : "Added, but this browser won’t keep it after you close the page");
        return;
      }
      state.adding = false; state.editing = null;
      reloadMine("q-" + next.id);
      announce(saved ? (editing ? "Saved" : "Added to your list") : "Added, but this browser won’t keep it after you close the page");
    });

    d.appendChild(form);
    setTimeout(function () { name.focus({ preventScroll: true }); }, 50);

    function cancel() {
      state.adding = false; state.editing = null;
      if (!state.entries.length) { document.body.classList.remove("detail-open"); renderDetail(); return; }
      renderDetail();
      if (!state.selected) document.body.classList.remove("detail-open");
    }
  }

  /* ---------- audit report: one printable page, built from what is loaded right now ---------- */
  function pct(n) { return Math.round(n * 100) + "%"; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  function openReport() {
    renderReport();
    $("app").hidden = true; $("report").hidden = false;
    document.body.classList.add("report-open"); document.body.classList.remove("detail-open");
    window.scrollTo(0, 0);
    $("report").focus({ preventScroll: true });
  }
  function closeReport() {
    $("report").hidden = true; $("app").hidden = false;
    document.body.classList.remove("report-open");
    $("open-report").focus({ preventScroll: true });
  }

  function renderReport() {
    var opps = state.result.opportunities;
    var a = E.audit(opps, state.reviews);
    var r = $("report"); r.textContent = "";
    var source = state.source === "sample" ? "Sample shop (not real customers)" : state.source === "mine" ? "Your list" : state.fileName;

    var bar = el("div", "report-actions no-print");
    var back = el("button", "btn btn-quiet", "Back to the list"); back.type = "button"; back.addEventListener("click", closeReport);
    var print = el("button", "btn btn-primary", "Print or save as PDF"); print.type = "button"; print.addEventListener("click", function () { window.print(); });
    bar.appendChild(back); bar.appendChild(print);
    r.appendChild(bar);

    var sheet = el("article", "report-sheet");
    var head = el("header", "report-head");
    head.appendChild(el("p", "report-kicker", "RecoverAI follow-up audit"));
    var h = el("h1", null, source); h.id = "report-title"; head.appendChild(h);
    head.appendChild(el("p", "report-meta", "As of " + E.fmtDate(E.parseDate(state.opts.asOf)) + ". Waiting on you after " + plural(state.opts.waitingDays, "day", "days") + "; went quiet after " + plural(state.opts.quietDays, "day", "days") + ". Rules " + E.RULES_VERSION + "."));
    sheet.appendChild(head);

    /* what it found */
    var s1 = el("section", "report-sec");
    s1.appendChild(el("h2", null, "What it found"));
    var dl = el("dl", "report-figs");
    function fig(label, value, note) {
      var d = el("div"); d.appendChild(el("dt", null, label)); d.appendChild(el("dd", "num", String(value)));
      if (note) d.appendChild(el("dd", "report-fig-note", note));
      dl.appendChild(d);
    }
    fig("Inquiries checked", a.checked);
    fig("To follow up", a.flagged, a.waiting + " waiting on you, " + a.quiet + " went quiet");
    fig("Need a check", a.review, "Dates or names to fix first");
    fig("Not flagged", a.notFlagged, "Booked, closed, too old or too recent");
    s1.appendChild(dl);
    if (a.flagged) s1.appendChild(el("p", null, "Of the " + plural(a.flagged, "inquiry", "inquiries") + " to follow up, " + a.byStage.chat_price + " had a price given in a message, " + a.byStage.formal_quote + " a formal quote and " + a.byStage.no_price + " no price yet."));
    var pot = money(a.potential, "");
    s1.appendChild(el("p", null, pot
      ? "Prices sent on inquiries still open: " + pot + "." + (a.potentialUnknown ? " " + plural(a.potentialUnknown, "more has", "more have") + " no price or no currency and " + (a.potentialUnknown === 1 ? "isn’t" : "aren’t") + " counted." : "")
      : a.flagged ? "None of the open inquiries has a stated price." : "Nothing to follow up."));
    sheet.appendChild(s1);

    /* the list */
    var list = opps.filter(flagged).sort(function (x, y) { return y.daysSinceLast - x.daysSinceLast || x.id.localeCompare(y.id); });
    if (list.length) {
      var s2 = el("section", "report-sec");
      s2.appendChild(el("h2", null, "Inquiries to follow up"));
      var t = el("table", "report-table");
      var thead = el("thead"), tr = el("tr");
      var COLS = ["Customer", "Job", "Where", "Quiet for", "Price", "Why it was flagged", "Marked"];
      COLS.forEach(function (c) { var th = el("th", null, c); th.scope = "col"; tr.appendChild(th); });
      thead.appendChild(tr); t.appendChild(thead);
      var tb = el("tbody");
      list.forEach(function (o) {
        var row = el("tr"), rv = review(o.id);
        var known = o.value && o.value.currency;
        var mark = rv.state === "dismissed" ? "Dismissed" + ({ handled: ", already handled", not_lead: ", not a real lead", wrong: ", flagged by mistake" }[rv.reason] || "")
          : rv.state === "booked" ? "Booked" + (rv.amount != null && rv.currency ? " " + E.fmtMoney(rv.amount, rv.currency) : "")
          : REVIEW_TEXT[rv.state] || "Open";
        [o.customer || "No name given", [o.service, o.vehicle].filter(Boolean).join(", ") || "Not given", E.CHANNEL_LABELS[o.channel] || o.channel || "Not given",
          plural(o.daysSinceLast, "day", "days"), known ? E.fmtMoney(o.value.amount, o.value.currency) : o.value ? o.value.amount + ", no currency" : "Unknown",
          o.reason, mark].forEach(function (v, i) { var td = el("td", i === 3 || i === 4 ? "num" : null, v); td.setAttribute("data-label", COLS[i]); row.appendChild(td); });
        tb.appendChild(row);
      });
      t.appendChild(tb);
      s2.appendChild(t);
      sheet.appendChild(s2);
    }

    /* what the owner made of it: the pilot measures */
    var s3 = el("section", "report-sec");
    s3.appendChild(el("h2", null, "What the owner marked"));
    if (!a.reviewed) {
      s3.appendChild(el("p", null, "Nothing marked yet. In the list, mark each inquiry followed up, booked or lost, or dismiss it with a reason. These figures fill in as you go."));
    } else {
      var dl3 = el("dl", "report-figs");
      var fig3 = function (label, value, note) {
        var d = el("div"); d.appendChild(el("dt", null, label)); d.appendChild(el("dd", "num", String(value)));
        if (note) d.appendChild(el("dd", "report-fig-note", note));
        dl3.appendChild(d);
      };
      fig3("Marked", a.reviewed, "Of " + a.flagged + " to follow up; " + a.open + " still open");
      fig3("Worth following up", pct(a.usefulRate), a.useful + " of " + a.reviewed + ": " + a.contacted + " followed up, " + a.booked + " booked, " + a.lost + " lost");
      fig3("Flagged wrongly", pct(a.wrongRate), a.wrong + " of " + a.reviewed + ": " + a.dismissed.wrong + " by mistake, " + a.dismissed.not_lead + " not a real lead");
      fig3("Replies copied", a.draftsCopied, a.draftsCopied ? a.draftsEdited + " edited first" : "None yet");
      s3.appendChild(dl3);
      var other = [];
      if (a.dismissed.handled) other.push(plural(a.dismissed.handled, "was", "were") + " dismissed as already handled");
      if (a.dismissed.none) other.push(plural(a.dismissed.none, "was", "were") + " dismissed with no reason given");
      if (other.length) s3.appendChild(el("p", null, "Not in either rate: " + other.join(", and ") + "."));
      var booked = money(a.bookedValue, "");
      s3.appendChild(el("p", null, a.booked
        ? "Booked after a follow-up: " + (booked || "no amount entered") + (booked && a.bookedNoAmount ? ", plus " + plural(a.bookedNoAmount, "booking", "bookings") + " with no amount entered" : "") + ". This is what the owner entered; a booking after a follow-up doesn’t prove the follow-up caused it."
        : "No bookings marked yet."));
    }
    sheet.appendChild(s3);

    /* figures to send back: counts and totals only, shown in full before they are copied */
    var s4 = el("section", "report-sec report-share no-print");
    s4.setAttribute("aria-labelledby", "share-title");
    var h4 = el("h2", null, "Send the figures, not the names"); h4.id = "share-title"; s4.appendChild(h4);
    s4.appendChild(el("p", null, "Trying RecoverAI with us? Copy this and paste it into your reply. It has counts and totals only: no customer names, jobs or messages. What you see below is all of it."));
    var shareText = E.auditSummary(a, { source: state.source === "sample" ? "sample data" : state.source === "mine" ? "inquiries typed in by hand" : "a file", asOf: state.opts.asOf });
    var pre = el("pre", "report-share-text", shareText); pre.id = "share-text"; pre.tabIndex = 0;
    pre.setAttribute("aria-label", "Figures to send");
    s4.appendChild(pre);
    var copyFig = el("button", "btn btn-primary", "Copy the figures"); copyFig.type = "button";
    copyFig.addEventListener("click", function () {
      var ok = function () { copyFig.textContent = "Copied"; announce("Figures copied"); setTimeout(function () { copyFig.textContent = "Copy the figures"; }, 1600); };
      var manual = function () { var rg = document.createRange(); rg.selectNodeContents(pre); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg); announce("Text selected. Copy it with your keyboard or the share menu"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(shareText).then(ok, manual);
      else manual();
    });
    var shareActions = el("div", "report-share-actions");
    shareActions.appendChild(copyFig);
    if (state.source === "mine") {
      var remNote = el("p", "report-share-note");
      var rem = el("button", "btn btn-quiet", "Remind me in a week"); rem.type = "button";
      rem.addEventListener("click", function () { downloadReminder(remNote); });
      shareActions.appendChild(rem);
      s4.appendChild(shareActions);
      s4.appendChild(remNote);
    } else s4.appendChild(shareActions);
    sheet.appendChild(s4);

    sheet.appendChild(el("p", "report-foot", "Made in this browser by the RecoverAI demo from " + (state.source === "sample" ? "sample data" : state.source === "mine" ? "inquiries typed in by hand" : "a file") + ". Nothing was uploaded or sent. Prices are what was quoted, not money received."));
    r.appendChild(sheet);
  }

  function timeOf(raw) {
    var m = /T(\d{2}):(\d{2})$/.exec(raw || "");
    if (!m) return "";
    var h = +m[1], ap = h >= 12 ? "p.m." : "a.m."; h = h % 12 || 12;
    return ", " + h + ":" + m[2] + " " + ap;
  }

  function refresh() { renderSummary(); renderTabs(); renderList(); renderDetail(); }

  /* ---------- keeping the list: home screen, stored data, a reminder ---------- */
  var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var standalone = navigator.standalone === true || !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  var installPrompt = null;
  function iosSafariTab() { return isIOS && !standalone; }

  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); installPrompt = e; renderKeep(); });
  window.addEventListener("appinstalled", function () { installPrompt = null; renderKeep(); });

  function renderKeep() {
    var mine = state.source === "mine";
    $("keep").hidden = !mine;
    $("keep-ios").hidden = !(mine && iosSafariTab());
    $("keep-install").hidden = !(mine && installPrompt && !standalone);
    $("keep-remind").disabled = !state.entries.length;
  }
  $("keep-install").addEventListener("click", function () {
    if (!installPrompt) return;
    var p = installPrompt; installPrompt = null;
    p.prompt();
    Promise.resolve(p.userChoice).then(renderKeep, renderKeep);
  });
  $("keep-remind").addEventListener("click", function () { downloadReminder($("keep-note")); });

  /* a calendar file for 9:00 a week from today that opens this list; it holds no customer data */
  function downloadReminder(noteEl) {
    var today = ML.localToday();
    var url = location.href.split(/[?#]/)[0] + "?start=mine";
    var blob = new Blob([ML.reminderICS(today, url)], { type: "text/calendar" });
    var a = el("a"); a.href = URL.createObjectURL(blob); a.download = "recoverai-reminder.ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    var msg = "Reminder for " + E.fmtDate(E.parseDate(ML.addDays(today, 7))) + " at 9:00 downloaded. If your calendar didn’t open, open the file.";
    if (noteEl) noteEl.textContent = msg;
    announce(msg);
  }

  /* ask the browser not to clear the list when space runs low (Chrome decides quietly; Firefox may ask) */
  function keepStorage() {
    if (!(navigator.storage && navigator.storage.persist && navigator.storage.persisted)) return;
    navigator.storage.persisted().then(function (p) { if (!p) return navigator.storage.persist(); }).catch(function () {});
  }

  /* offline copy for the home-screen app: network first, see sw.js */
  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
        var urls = [location.href.split("#")[0]].concat(performance.getEntriesByType("resource").map(function (r) { return r.name; }));
        if (reg.active) reg.active.postMessage({ cache: urls });
      }).catch(function () { /* offline copy is optional */ });
    });
  }

  loadEntries();
  /* the home-screen icon opens ?start=mine: straight into the owner's own list, even before it has entries */
  var startMine = /[?&]start=mine(&|$)/.test(location.search);
  if (state.entries.length || startMine) { loadMine(); if (startMine && state.adding) openSheet(); }
  else loadSample();
})();
