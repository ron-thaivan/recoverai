/* Engine tests. Run by opening tests/index.html through the local server. */
(function () {
  "use strict";
  var E = window.RecoverEngine;
  var results = [];

  function test(name, fn) {
    try { fn(); results.push({ name: name, ok: true }); }
    catch (err) { results.push({ name: name, ok: false, error: err && err.message ? err.message : String(err) }); }
  }
  function eq(actual, expected, msg) {
    var a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error((msg ? msg + ": " : "") + "expected " + b + ", got " + a);
  }
  function ok(cond, msg) { if (!cond) throw new Error(msg || "assertion failed"); }
  function byId(opps, id) { var o = opps.filter(function (x) { return x.id === id; })[0]; ok(o, "missing " + id); return o; }

  var HEADER = "record_id,opportunity_id,event,date,channel,customer,service,vehicle,amount,currency,note,do_not_contact\n";
  var OPTS = { asOf: "2026-12-07" };

  function runTests(sample) {
    /* CSV parsing */
    test("parses quoted commas, escaped quotes and newlines inside quotes", function () {
      var rows = E.parseCSV('a,b,c\n1,"x, y","say ""hi""\nthere"\n');
      eq(rows.length, 2);
      eq(rows[1].cells, ["1", "x, y", 'say "hi"\nthere']);
    });
    test("handles CRLF line endings and a byte-order mark", function () {
      var rows = E.parseCSV("﻿a,b\r\n1,2\r\n");
      eq(rows[0].cells, ["a", "b"]); eq(rows[1].cells, ["1", "2"]);
    });
    test("reports an unclosed quote instead of guessing", function () {
      var threw = false;
      try { E.parseCSV('a,b\n1,"broken\n'); } catch (e) { threw = /quoted value/.test(e.message); }
      ok(threw, "expected a clear error");
    });

    /* Validation */
    test("empty file gives a fatal, actionable message", function () {
      var r = E.run("", OPTS); ok(/empty/.test(r.report.fatal)); eq(r.opportunities.length, 0);
    });
    test("missing required columns stop the import and name the columns", function () {
      var r = E.run("record_id,event\nx,inquiry\n", OPTS);
      ok(/opportunity_id, date/.test(r.report.fatal), r.report.fatal);
    });
    test("impossible dates are rejected", function () {
      var r = E.run(HEADER + "a,o,inquiry,2026-02-30,,,,,,,,\n", OPTS);
      eq(r.report.invalid.length, 1); ok(/date/.test(r.report.invalid[0].reasons[0]));
    });
    test("amounts accept $ and thousands separators; negatives are rejected", function () {
      var r = E.run(HEADER + "a,o,price_sent,2026-12-01,,,,,\"$1,200\",USD,,\nb,p,price_sent,2026-12-01,,,,,-5,USD,,\n", OPTS);
      eq(r.report.rows[0]._amount, 1200); eq(r.report.invalid.length, 1);
    });
    test("do_not_contact must be a clear true/false", function () {
      var r = E.run(HEADER + "a,o,inquiry,2026-12-01,,,,,,,,maybe\n", OPTS);
      eq(r.report.invalid.length, 1);
    });

    /* Sample file, end to end */
    var res = E.run(sample, OPTS);
    var opps = res.opportunities;

    test("sample: invalid rows, duplicates and conflicts are reported, not silently dropped", function () {
      eq(res.report.invalid.map(function (x) { return x.recordId; }), ["r-028", "r-029"]);
      eq(res.report.duplicates.map(function (x) { return x.recordId; }), ["r-001"]);
      eq(res.report.conflicts.map(function (x) { return x.recordId; }), ["r-003"]);
      eq(res.report.rows.length, 27);
      eq(opps.length, 14);
    });
    test("sample: price sent in a DM, then silence, is flagged as went quiet", function () {
      var o = byId(opps, "demo-001");
      eq([o.status, o.stage.key, o.daysSinceLast], ["quiet", "chat_price", 6]);
      eq(o.value, { amount: 240, currency: "USD", recordId: "r-002" });
    });
    test("sample: customer spoke last, so it is waiting on the owner", function () {
      eq(byId(opps, "demo-002").status, "waiting");
      var o = byId(opps, "demo-013"); eq([o.status, o.daysSinceLast], ["waiting", 11]);
    });
    test("sample: a customer who already replied gets an apology, not a first-contact greeting", function () {
      var d = byId(opps, "demo-013").draft;
      ok(/sorry for the slow reply/.test(d) && !/thanks for reaching out/.test(d), d);
      ok(/via text/.test(byId(opps, "demo-013").reason), byId(opps, "demo-013").reason);
    });
    test("sample: formal quote and no-price replies are distinguished", function () {
      eq(byId(opps, "demo-003").stage.key, "formal_quote");
      var o = byId(opps, "demo-004"); eq([o.status, o.stage.key], ["quiet", "no_price"]); eq(o.value, null);
    });
    test("sample: booked, declined, do-not-contact and too-old inquiries are excluded with reasons", function () {
      ["demo-005", "demo-006", "demo-007", "demo-011"].forEach(function (id) {
        var o = byId(opps, id); eq(o.status, "excluded", id); ok(o.reason.length > 10, id + " has no reason");
      });
      ok(/do not contact/i.test(byId(opps, "demo-007").reason));
      eq(byId(opps, "demo-007").draft, "");
    });
    test("sample: future dates and mismatched customers go to review", function () {
      eq(byId(opps, "demo-012").status, "review"); ok(byId(opps, "demo-012").flags.indexOf("future_date") !== -1);
      eq(byId(opps, "demo-014").status, "review"); ok(byId(opps, "demo-014").flags.indexOf("customer_conflict") !== -1);
    });
    test("sample: an inquiry from today stays out of the list", function () {
      eq(byId(opps, "demo-008").status, "recent");
    });
    test("sample: missing currency keeps the amount out of totals and out of the draft", function () {
      var o = byId(opps, "demo-010");
      ok(o.flags.indexOf("currency_missing") !== -1);
      ok(!/200/.test(o.draft), "draft should not state an amount without a currency");
    });
    test("sample: instructions inside imported notes never reach the draft", function () {
      var o = byId(opps, "demo-009");
      eq(o.status, "waiting");
      ok(!/ignore|instruction|50%|code/i.test(o.draft), "draft leaked note text: " + o.draft);
    });
    test("drafts never promise discounts or invent prices", function () {
      opps.forEach(function (o) {
        if (!o.draft) return;
        ok(!/discount|% off|guarantee|free/i.test(o.draft), o.id + ": " + o.draft);
        var m = o.draft.match(/\$[\d,]+/g) || [];
        m.forEach(function (p) { ok(o.value && o.value.currency, o.id + " invented a price"); });
      });
      ok(/\$240/.test(byId(opps, "demo-001").draft), "known price should be used");
    });
    test("summary keeps potential value, unknown values and owner-confirmed bookings apart", function () {
      var s = E.summarize(opps, {});
      eq([s.waiting, s.quiet, s.review, s.excluded, s.recent], [3, 4, 2, 4, 1]);
      eq(s.potential, { USD: 1165 }); eq(s.potentialUnknown, 4); eq(s.bookedValue, {});
      var s2 = E.summarize(opps, { "demo-001": { state: "booked", amount: 240, currency: "USD" }, "demo-003": { state: "dismissed" } });
      eq(s2.potential, { USD: 275 }); eq(s2.bookedValue, { USD: 240 }); eq([s2.booked, s2.dismissed], [1, 1]);
    });
    test("audit: counts what was found and keeps unknown prices out of the total", function () {
      var a = E.audit(opps, {});
      eq([a.checked, a.flagged, a.waiting, a.quiet, a.review, a.notFlagged], [14, 7, 3, 4, 2, 5]);
      eq(a.byStage.chat_price + a.byStage.formal_quote + a.byStage.no_price, 7, "every flagged inquiry has a stage");
      eq(a.potential, { USD: 1165 }); eq(a.potentialUnknown, 4);
      eq([a.reviewed, a.open], [0, 7]);
      eq([a.usefulRate, a.wrongRate], [null, null], "no rates before anything is reviewed");
    });
    test("audit: pilot rates use only reviewed, flagged inquiries", function () {
      var f = opps.filter(function (o) { return o.status === "waiting" || o.status === "quiet"; });
      var other = opps.filter(function (o) { return o.status === "review"; })[0];
      var rv = {};
      rv[f[0].id] = { state: "booked", amount: 240, currency: "USD", copied: true, draft: "edited text" };
      rv[f[1].id] = { state: "contacted", copied: true, draft: f[1].draft };
      rv[f[2].id] = { state: "dismissed", reason: "wrong" };
      rv[f[3].id] = { state: "dismissed", reason: "handled" };
      rv[f[4].id] = { state: "lost" };
      rv[f[5].id] = { state: "dismissed" };
      rv[other.id] = { state: "booked", amount: 999, currency: "USD", copied: true };
      var a = E.audit(opps, rv);
      eq([a.reviewed, a.open, a.contacted, a.booked, a.lost], [6, 1, 1, 1, 1]);
      eq(a.dismissed, { handled: 1, not_lead: 0, wrong: 1, none: 1 });
      eq([a.useful, a.wrong], [3, 1]);
      eq([a.usefulRate, a.wrongRate], [0.5, 1 / 6]);
      eq([a.draftsCopied, a.draftsEdited], [2, 1], "an unchanged draft doesn't count as edited");
      eq(a.bookedValue, { USD: 240 }, "a booking outside the flagged list is never counted");
    });
    test("audit: a booking without an amount is counted but adds no money", function () {
      var f = opps.filter(function (o) { return o.status === "quiet"; })[0];
      var rv = {}; rv[f.id] = { state: "booked" };
      var a = E.audit(opps, rv);
      eq([a.booked, a.bookedNoAmount], [1, 1]); eq(a.bookedValue, {});
    });
    test("audit summary: figures only, never a customer name, job or channel", function () {
      var f = opps.filter(function (o) { return o.status === "waiting" || o.status === "quiet"; });
      var rv = {};
      rv[f[0].id] = { state: "booked", amount: 240, currency: "USD", copied: true, draft: "edited text" };
      rv[f[1].id] = { state: "dismissed", reason: "wrong" };
      rv[f[2].id] = { state: "contacted" };
      var text = E.auditSummary(E.audit(opps, rv), { source: "sample data", asOf: "2026-12-07" });
      opps.forEach(function (o) {
        [o.customer, o.service, o.vehicle].filter(function (v) { return v && v.length > 2; }).forEach(function (v) {
          eq(text.indexOf(v), -1, "summary leaks \"" + v + "\"");
        });
      });
      ["Checked: 14.", "To follow up: 7 (3 waiting on the owner, 4 went quiet)", "Marked: 3 of 7.", "Worth following up: 2 of 3 (67%)", "Flagged wrongly: 1 of 3 (33%)", "Replies copied: 1 (1 edited first)", "as entered: $240", "checked Dec 7, 2026"].forEach(function (p) {
        eq(text.indexOf(p) !== -1, true, "summary is missing \"" + p + "\"");
      });
      eq(/Inquiries dated [A-Z][a-z]{2} \d{1,2}, \d{4} to Dec \d{1,2}, 2026\./.test(text), true, "summary gives the date range covered");
      var a0 = E.audit(opps, {});
      eq(a0.to <= E.parseDate("2026-12-07T23:59"), true, "the range never runs past the check date: rows needing a check are left out");
    });
    test("audit summary: no rates or bookings before anything is marked", function () {
      var text = E.auditSummary(E.audit(opps, {}), {});
      eq(text.indexOf("Marked: 0 of 7.") !== -1, true, "says nothing is marked yet");
      eq(text.indexOf("Worth following up"), -1); eq(text.indexOf("Flagged wrongly"), -1); eq(text.indexOf("Booked after"), -1);
    });
    test("thresholds are configurable", function () {
      var r = E.run(sample, { asOf: "2026-12-07", quietDays: 7 });
      eq(byId(r.opportunities, "demo-001").status, "recent");
    });
    test("importing the same file twice creates no extra opportunities", function () {
      var lines = sample.trim().split("\n");
      var twice = sample.trim() + "\n" + lines.slice(1).join("\n") + "\n";
      var r = E.run(twice, OPTS);
      eq(r.opportunities.length, 14);
      eq(JSON.stringify(r.opportunities.map(function (o) { return [o.id, o.status]; })),
        JSON.stringify(opps.map(function (o) { return [o.id, o.status]; })));
    });
    test("same input gives the same output", function () {
      eq(JSON.stringify(E.run(sample, OPTS).opportunities), JSON.stringify(opps));
    });

    /* My list (quick add) */
    var ML = window.RecoverMyList;
    function entry(over) {
      return Object.assign({ id: "a1", name: "Sam", channel: "instagram", job: "Interior, Civic", askedOn: "2026-12-01", price: null, priceOn: null, lastFrom: "them", lastOn: "2026-12-01" }, over || {});
    }
    function statusOf(e) { var r = E.run(ML.toCSV([e]), OPTS); eq(r.report.invalid.length, 0, "no invalid rows"); return r.opportunities[0]; }

    test("reminder: a calendar event at 9:00 one week later, across month and year ends", function () {
      eq(ML.addDays("2026-12-09", 7), "2026-12-16");
      eq(ML.addDays("2026-12-28", 7), "2027-01-04");
      eq(ML.addDays("2028-02-25", 7), "2028-03-03", "leap year");
      var url = "https://ron-thaivan.github.io/recoverai/demo.html?start=mine";
      var ics = ML.reminderICS("2026-12-28", url, new Date("2026-12-28T15:04:05Z"));
      var lines = ics.split("\r\n");
      eq(lines[0], "BEGIN:VCALENDAR"); eq(lines[lines.length - 1], "", "ends with a line break");
      eq(lines.indexOf("DTSTART:20270104T090000") !== -1, true, "starts at 9:00 local time a week later");
      eq(lines.indexOf("DTSTAMP:20261228T150405Z") !== -1, true);
      eq(lines.indexOf("TRIGGER:PT0S") !== -1, true, "alerts at the event time");
      eq(/[^\r]\n/.test(ics), false, "every line ends with CRLF");
      eq(lines.every(function (l) { return l.length <= 75; }), true, "long lines are folded");
      eq(ics.replace(/\r\n /g, "").indexOf("URL:" + url) !== -1, true, "unfolded, it links back to the list");
      eq(ics.replace(/\r\n /g, "").indexOf("follow-up booked or lost") !== -1, true);
    });
    test("reminder: text commas and semicolons are escaped", function () {
      var ics = ML.reminderICS("2026-12-09", "https://x.test/a,b;c");
      eq(ics.indexOf("URL:https://x.test/a,b;c") !== -1, true, "the URL property keeps its characters");
      eq(ics.replace(/\r\n /g, "").indexOf("audit report: https://x.test/a\\,b\\;c") !== -1, true, "inside text they are escaped");
    });

    test("my list: a price with no answer goes quiet", function () {
      var o = statusOf(entry({ price: 240, priceOn: "2026-12-02", lastFrom: "me", lastOn: "2026-12-02" }));
      eq(o.status, "quiet"); eq(o.value.amount, 240); eq(o.value.currency, "USD");
      eq(o.events.map(function (e) { return e.event; }), ["inquiry", "price_sent"]);
    });
    test("my list: a reply after the price waits on the owner", function () {
      var o = statusOf(entry({ price: 240, priceOn: "2026-12-02", lastFrom: "them", lastOn: "2026-12-04" }));
      eq(o.status, "waiting");
      eq(o.events.map(function (e) { return e.event; }), ["inquiry", "price_sent", "customer_reply"]);
    });
    test("my list: an unanswered inquiry waits on the owner", function () {
      var o = statusOf(entry());
      eq(o.status, "waiting"); eq(o.events.length, 1);
    });
    test("my list: same-day events keep their order", function () {
      var o = statusOf(entry({ askedOn: "2026-12-01", price: 90, priceOn: "2026-12-01", lastFrom: "them", lastOn: "2026-12-01" }));
      eq(o.events.map(function (e) { return e.event; }), ["inquiry", "price_sent", "customer_reply"]);
    });
    test("my list: the job splits into service and vehicle at the first comma", function () {
      var o = statusOf(entry({ job: "Full interior, Civic" }));
      eq(o.service, "Full interior"); eq(o.vehicle, "Civic");
    });
    test("my list: names with commas and quotes survive the round trip", function () {
      var o = statusOf(entry({ name: 'Jo "JJ", Smith' }));
      eq(o.customer, 'Jo "JJ", Smith');
    });
    test("my list: check() catches missing and out-of-order dates", function () {
      eq(ML.check(entry(), "2026-12-07"), []);
      ok(ML.check(entry({ name: " " }), "2026-12-07").length === 1, "name");
      ok(ML.check(entry({ askedOn: "2026-12-09", lastOn: "2026-12-09" }), "2026-12-07").length >= 1, "future");
      ok(ML.check(entry({ price: 50, priceOn: "2026-11-30" }), "2026-12-07").length >= 1, "price before inquiry");
      ok(ML.check(entry({ lastOn: "2026-11-30" }), "2026-12-07").length === 1, "last before inquiry");
    });
    test("my list: the downloaded copy neutralises spreadsheet formulas", function () {
      var csv = ML.toCSV([entry({ name: "=HYPERLINK(1)" })], true);
      ok(csv.indexOf("\"'=HYPERLINK(1)\"") !== -1, "formula prefixed");
      ok(ML.toCSV([entry({ name: "=X" })]).indexOf("\"=X\"") !== -1, "engine copy unchanged");
    });
  }

  function render() {
    var passed = results.filter(function (r) { return r.ok; }).length;
    var out = document.getElementById("out");
    out.textContent = "";
    results.forEach(function (r) {
      var li = document.createElement("li");
      li.textContent = (r.ok ? "PASS  " : "FAIL  ") + r.name + (r.ok ? "" : "  —  " + r.error);
      li.className = r.ok ? "pass" : "fail";
      out.appendChild(li);
    });
    var sum = passed + " of " + results.length + " passed (rules " + E.RULES_VERSION + ")";
    document.getElementById("summary").textContent = sum;
    document.title = (passed === results.length ? "PASS " : "FAIL ") + sum;
  }

  fetch("../data/sample-shop.csv").then(function (r) {
    if (!r.ok) throw new Error("Could not load sample file: HTTP " + r.status);
    return r.text();
  }).then(function (text) { runTests(text); render(); })
    .catch(function (e) { results.push({ name: "load sample", ok: false, error: e.message }); render(); });
})();
