/* RecoverAI demo UI. All data stays in the browser. Imported text is only ever set with textContent. */
(function () {
  "use strict";
  var E = window.RecoverEngine;
  var SAMPLE_URL = "data/sample-shop.csv";
  var SAMPLE_AS_OF = "2026-12-07";
  var MAX_FILE_BYTES = 2 * 1024 * 1024;

  var state = {
    csv: "", source: "sample", fileName: "",
    opts: { asOf: SAMPLE_AS_OF, waitingDays: E.DEFAULTS.waitingDays, quietDays: E.DEFAULTS.quietDays },
    result: null, reviews: {}, view: "followup", sort: "age", selected: null
  };

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function announce(msg) { var l = $("live"); l.textContent = ""; setTimeout(function () { l.textContent = msg; }, 30); }

  /* ---------- review state, saved per dataset in this browser ---------- */
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function storeKey() { return "recoverai-demo-v1:" + hash(state.csv); }
  function loadReviews() { try { state.reviews = JSON.parse(localStorage.getItem(storeKey()) || "{}") || {}; } catch (e) { state.reviews = {}; } }
  function saveReviews() { try { localStorage.setItem(storeKey(), JSON.stringify(state.reviews)); } catch (e) { /* private mode: keep in memory */ } }
  function review(id) { return state.reviews[id] || { state: "open" }; }
  function setReview(id, patch) { state.reviews[id] = Object.assign({}, review(id), patch); saveReviews(); }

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
  $("file-input").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) { showFatal("That file is " + Math.round(f.size / 1024) + " KB. The demo takes files up to 2 MB."); return; }
    var reader = new FileReader();
    reader.onload = function () {
      state.csv = String(reader.result); state.source = "file"; state.fileName = f.name;
      state.opts.asOf = new Date().toISOString().slice(0, 10); $("as-of").value = state.opts.asOf;
      state.selected = null; loadReviews(); analyze();
    };
    reader.onerror = function () { showFatal("The file couldn’t be read. Check that it is a .csv file and try again."); };
    reader.readAsText(f);
  });

  function loadSample() {
    fetch(SAMPLE_URL).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (text) {
        state.csv = text; state.source = "sample"; state.fileName = "";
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
    $("dataset-label").textContent = state.source === "sample" ? "Sample shop. These are not real customers." : "Your file: " + state.fileName + ". Only in this browser.";
    $("reset-sample").hidden = state.source === "sample";
    if (state.selected && !findOpp(state.selected)) state.selected = null;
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
    $("m-unknown").textContent = s.potentialUnknown ? s.potentialUnknown + " more with no price given, or no currency. Not counted." : "Every open follow-up has a stated price.";
    $("m-booked").textContent = money(s.bookedValue, "None marked yet");
    $("m-booked").classList.toggle("is-empty", !Object.keys(s.bookedValue).length);

    var rep = state.result.report;
    var skipped = rep.invalid.length + rep.duplicates.length + rep.conflicts.length;
    $("import-summary").textContent = "Import: " + rep.rows.length + " rows used" + (skipped ? ", " + skipped + " set aside" : "") + (rep.warnings.length ? ", " + rep.warnings.length + " note" + (rep.warnings.length > 1 ? "s" : "") : "");
    var body = $("import-body"); body.textContent = "";
    function block(title, items, fmt) {
      if (!items.length) return;
      body.appendChild(el("h3", null, title));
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

  function renderTabs() {
    var opps = state.result.opportunities;
    ["followup", "review", "done", "other"].forEach(function (v) {
      $("c-" + v).textContent = opps.filter(function (o) { return inView(o, v); }).length;
    });
    document.querySelectorAll(".tab").forEach(function (t) { t.setAttribute("aria-selected", String(t.dataset.view === state.view)); });
  }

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
        followup: "Nothing left to follow up. Change the settings above or load another file to look again.",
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
    state.selected = id;
    renderList(); renderDetail();
    document.body.classList.add("detail-open");
    $("detail").focus({ preventScroll: window.innerWidth > 1000 });
  }

  function renderDetail() {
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
      var bits = [E.fmtDate(e._t) + timeOf(e.date)];
      if (e.channel) bits.push(E.CHANNEL_LABELS[e.channel] || e.channel);
      if (e._amount != null) bits.push(E.fmtMoney(e._amount, e.currency));
      line.appendChild(el("span", null, bits.join(", ")));
      li.appendChild(line);
      if (e.note) li.appendChild(el("p", "tl-note", "“" + e.note + "”"));
      li.appendChild(el("p", "tl-ref", "Record " + e.record_id + ", line " + e._line));
      ol.appendChild(li);
    });
    d.appendChild(ol);

    if (o.status !== "waiting" && o.status !== "quiet") {
      d.appendChild(el("p", "detail-foot", o.status === "review" ? "Fix the dates or names in your file, then load it again." : "RecoverAI won’t suggest a follow-up for this one."));
      return;
    }

    /* draft */
    d.appendChild(el("h3", "section-title", "Reply you could send"));
    var ta = el("textarea", "draft"); ta.rows = 5; ta.value = rv.draft != null ? rv.draft : o.draft;
    ta.setAttribute("aria-label", "Reply draft");
    ta.addEventListener("input", function () { setReview(o.id, { draft: ta.value }); });
    d.appendChild(ta);
    var dr = el("div", "draft-actions");
    var copy = el("button", "btn btn-primary", "Copy reply"); copy.type = "button";
    copy.addEventListener("click", function () {
      var done = function () { copy.textContent = "Copied"; announce("Reply copied"); setTimeout(function () { copy.textContent = "Copy reply"; }, 1600); };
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
  }

  function timeOf(raw) {
    var m = /T(\d{2}):(\d{2})$/.exec(raw || "");
    if (!m) return "";
    var h = +m[1], ap = h >= 12 ? "p.m." : "a.m."; h = h % 12 || 12;
    return ", " + h + ":" + m[2] + " " + ap;
  }

  function refresh() { renderSummary(); renderTabs(); renderList(); renderDetail(); }

  loadSample();
})();
