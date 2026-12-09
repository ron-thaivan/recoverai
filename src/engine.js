/*
 * RecoverAI opportunity engine.
 * Pure, deterministic functions: CSV parsing, validation, duplicate handling,
 * opportunity rules, templated drafts and summaries. No network, no DOM.
 * Imported text is data only: it is never evaluated, never used as an
 * instruction, and never copied into drafts.
 */
(function (root) {
  "use strict";

  var RULES_VERSION = "2026-12-07.1";

  var EVENTS = {
    inquiry: { side: "customer", label: "Asked about a service" },
    customer_reply: { side: "customer", label: "Customer replied" },
    owner_reply: { side: "owner", label: "You replied" },
    price_sent: { side: "owner", label: "You sent a price" },
    quote_sent: { side: "owner", label: "You sent a formal quote" },
    booked: { side: "closed", label: "Booked" },
    declined: { side: "closed", label: "Customer declined" },
    lost: { side: "closed", label: "Marked lost" }
  };

  var CHANNELS = ["call", "text", "instagram", "facebook", "google", "web_form", "email", "other"];
  var CHANNEL_LABELS = {
    call: "Phone call", text: "Text", instagram: "Instagram DM", facebook: "Facebook message",
    google: "Google message", web_form: "Website form", email: "Email", other: "Other"
  };

  var CHANNEL_PHRASES = {
    call: "phone", text: "text", instagram: "Instagram DM", facebook: "Facebook message",
    google: "Google message", web_form: "your website form", email: "email", other: "another channel"
  };

  var REQUIRED =["record_id", "opportunity_id", "event", "date"];
  var KNOWN = REQUIRED.concat(["channel", "customer", "service", "vehicle", "amount", "currency", "note", "do_not_contact"]);

  var DEFAULTS = { waitingDays: 1, quietDays: 3, maxAgeDays: 90, maxRows: 5000 };
  var MS_DAY = 86400000;

  /* ---------- CSV ---------- */

  function parseCSV(text) {
    if (typeof text !== "string") throw new TypeError("CSV input must be text");
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var rows = [], row = [], field = "", i = 0, inQuotes = false, line = 1, rowLine = 1;
    while (i < text.length) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        if (c === "\n") line++;
        field += c; i++; continue;
      }
      if (c === '"' && field === "") { inQuotes = true; i++; continue; }
      if (c === ",") { row.push(field); field = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") {
        row.push(field); rows.push({ line: rowLine, cells: row });
        row = []; field = ""; i++; line++; rowLine = line; continue;
      }
      field += c; i++;
    }
    if (inQuotes) throw new Error("The file ends inside a quoted value (line " + rowLine + "). Check for a missing closing quote.");
    if (field !== "" || row.length) { row.push(field); rows.push({ line: rowLine, cells: row }); }
    return rows.filter(function (r) { return !(r.cells.length === 1 && r.cells[0].trim() === ""); });
  }

  /* ---------- helpers ---------- */

  function clean(v) { return v == null ? "" : String(v).trim(); }

  function parseDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(v);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = m[4] ? +m[4] : 0, mi = m[5] ? +m[5] : 0;
    var t = Date.UTC(y, mo - 1, d, h, mi);
    var chk = new Date(t);
    if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d || h > 23 || mi > 59) return null;
    return t;
  }

  function parseBool(v) {
    var s = clean(v).toLowerCase();
    if (s === "" || s === "false" || s === "no" || s === "0" || s === "n") return { ok: true, value: false };
    if (s === "true" || s === "yes" || s === "1" || s === "y") return { ok: true, value: true };
    return { ok: false };
  }

  function daysBetween(a, b) { return Math.floor((b - a) / MS_DAY); }

  function rowSignature(r) {
    return KNOWN.map(function (k) { return k + "=" + (r[k] == null ? "" : r[k]); }).join("\u0001");
  }

  /* ---------- validation ---------- */

  function validate(parsed, opts) {
    opts = Object.assign({}, DEFAULTS, opts || {});
    var report = { rows: [], invalid: [], duplicates: [], conflicts: [], warnings: [], missingColumns: [], unknownColumns: [], tooManyRows: false };
    if (!parsed.length) { report.fatal = "The file is empty. Add a header row and at least one record."; return report; }

    var header = parsed[0].cells.map(function (h) { return clean(h).toLowerCase(); });
    report.missingColumns = REQUIRED.filter(function (c) { return header.indexOf(c) === -1; });
    report.unknownColumns = header.filter(function (h) { return h && KNOWN.indexOf(h) === -1; });
    if (report.missingColumns.length) {
      report.fatal = "Missing required column" + (report.missingColumns.length > 1 ? "s" : "") + ": " + report.missingColumns.join(", ") + ".";
      return report;
    }

    var body = parsed.slice(1);
    if (body.length > opts.maxRows) { report.tooManyRows = true; body = body.slice(0, opts.maxRows); }

    var seen = {};
    body.forEach(function (pr) {
      var r = { _line: pr.line };
      header.forEach(function (h, idx) { if (KNOWN.indexOf(h) !== -1) r[h] = clean(pr.cells[idx]); });
      var reasons = [];

      REQUIRED.forEach(function (c) { if (!r[c]) reasons.push(c + " is empty"); });
      if (r.event && !EVENTS[r.event.toLowerCase()]) reasons.push('event "' + r.event + '" is not one of: ' + Object.keys(EVENTS).join(", "));
      else if (r.event) r.event = r.event.toLowerCase();
      if (r.date) { r._t = parseDate(r.date); if (r._t === null) reasons.push('date "' + r.date + '" is not YYYY-MM-DD or YYYY-MM-DDTHH:MM'); }

      if (r.channel) {
        r.channel = r.channel.toLowerCase().replace(/\s+/g, "_");
        if (CHANNELS.indexOf(r.channel) === -1) { report.warnings.push({ line: pr.line, message: 'Channel "' + r.channel + '" is not recognized, shown as Other.' }); r.channel = "other"; }
      }

      if (r.amount) {
        var num = Number(r.amount.replace(/[$,\s]/g, ""));
        if (!isFinite(num) || num < 0) reasons.push('amount "' + r.amount + '" is not a non-negative number');
        else r._amount = num;
      }
      if (r.currency) {
        r.currency = r.currency.toUpperCase();
        if (!/^[A-Z]{3}$/.test(r.currency)) reasons.push('currency "' + r.currency + '" should be a 3-letter code like USD');
      } else if (r._amount != null) {
        report.warnings.push({ line: pr.line, message: "Amount has no currency. It is shown but left out of totals." });
      }

      var dnc = parseBool(r.do_not_contact);
      if (!dnc.ok) reasons.push('do_not_contact "' + r.do_not_contact + '" should be true or false');
      else r._dnc = dnc.value;

      if (reasons.length) { report.invalid.push({ line: pr.line, recordId: r.record_id || "", reasons: reasons }); return; }

      var sig = rowSignature(r);
      if (seen[r.record_id]) {
        if (seen[r.record_id].sig === sig) report.duplicates.push({ line: pr.line, recordId: r.record_id, firstLine: seen[r.record_id].line });
        else report.conflicts.push({ line: pr.line, recordId: r.record_id, firstLine: seen[r.record_id].line, message: "Same record_id as line " + seen[r.record_id].line + " but different values. The first one is kept." });
        return;
      }
      seen[r.record_id] = { sig: sig, line: pr.line };
      report.rows.push(r);
    });
    return report;
  }

  /* ---------- opportunities ---------- */

  function stageOf(events) {
    var has = function (e) { return events.some(function (x) { return x.event === e; }); };
    if (has("quote_sent")) return { key: "formal_quote", label: "Formal quote sent" };
    if (has("price_sent")) return { key: "chat_price", label: "Price given in a message" };
    return { key: "no_price", label: "No price given yet" };
  }

  function latestValue(events) {
    for (var i = events.length - 1; i >= 0; i--) {
      var e = events[i];
      if ((e.event === "price_sent" || e.event === "quote_sent") && e._amount != null) {
        return { amount: e._amount, currency: e.currency || null, recordId: e.record_id };
      }
    }
    return null;
  }

  function firstFilled(events, key) {
    for (var i = 0; i < events.length; i++) if (events[i][key]) return events[i][key];
    return "";
  }

  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  function buildOpportunities(rows, opts) {
    opts = Object.assign({}, DEFAULTS, opts || {});
    var asOf = typeof opts.asOf === "number" ? opts.asOf : parseDate(opts.asOf);
    if (asOf == null) throw new Error("An as-of date is required (YYYY-MM-DD).");
    asOf += MS_DAY - 1; // the whole as-of day counts as "now"

    var groups = {};
    rows.forEach(function (r) { (groups[r.opportunity_id] = groups[r.opportunity_id] || []).push(r); });

    return Object.keys(groups).sort().map(function (id) {
      var events = groups[id].slice().sort(function (a, b) { return a._t - b._t || (a._line - b._line); });
      var last = events[events.length - 1];
      var first = events[0];
      var customers = events.map(function (e) { return e.customer; }).filter(Boolean)
        .filter(function (v, i, a) { return a.indexOf(v) === i; });
      var opp = {
        id: id,
        events: events,
        evidence: events.map(function (e) { return e.record_id; }),
        customer: customers[0] || "",
        service: firstFilled(events, "service"),
        vehicle: firstFilled(events, "vehicle"),
        channel: first.channel || last.channel || "",
        firstAt: first._t,
        lastAt: last._t,
        lastEvent: last.event,
        stage: stageOf(events),
        value: latestValue(events),
        daysSinceLast: daysBetween(last._t, asOf),
        status: "recent",
        reason: "",
        flags: []
      };

      var future = events.filter(function (e) { return e._t > asOf; });
      var closed = events.filter(function (e) { return EVENTS[e.event].side === "closed"; });
      var dnc = events.some(function (e) { return e._dnc; });
      var bookedBeforeInquiry = closed.length && events.some(function (e) { return e.event === "inquiry" && e._t > closed[0]._t; });

      if (dnc) {
        opp.status = "excluded"; opp.reason = "Marked do not contact. RecoverAI won't suggest a follow-up.";
      } else if (future.length) {
        opp.status = "review"; opp.reason = plural(future.length, "event") + " dated after the as-of date. Check the dates before following up.";
        opp.flags.push("future_date");
      } else if (customers.length > 1) {
        opp.status = "review"; opp.reason = "Rows in this inquiry name different customers (" + customers.join(", ") + "). Check that they belong together.";
        opp.flags.push("customer_conflict");
      } else if (bookedBeforeInquiry) {
        opp.status = "review"; opp.reason = "A closing event is dated before an inquiry in the same thread. Check the dates.";
        opp.flags.push("date_order");
      } else if (closed.length) {
        var c = closed[closed.length - 1];
        opp.status = "excluded"; opp.reason = EVENTS[c.event].label + " on " + fmtDate(c._t) + ". Nothing to follow up.";
      } else if (opp.daysSinceLast > opts.maxAgeDays) {
        opp.status = "excluded"; opp.reason = "Last activity was " + plural(opp.daysSinceLast, "day") + " ago, past the " + opts.maxAgeDays + "-day limit.";
        opp.flags.push("too_old");
      } else if (EVENTS[last.event].side === "customer") {
        if (opp.daysSinceLast >= opts.waitingDays) {
          opp.status = "waiting";
          opp.reason = (last.event === "inquiry" ? "Asked" : "Replied") + " " + whenText(opp.daysSinceLast) + (last.channel ? " via " + (CHANNEL_PHRASES[last.channel] || "another channel") : "") + ". No reply from you since.";
        } else {
          opp.reason = "Customer wrote today. Still inside the " + plural(opts.waitingDays, "day") + " reply window.";
        }
      } else {
        if (opp.daysSinceLast >= opts.quietDays) {
          opp.status = "quiet";
          var what = last.event === "quote_sent" ? "You sent a formal quote" : last.event === "price_sent" ? "You sent a price" : "You replied";
          opp.reason = what + " " + whenText(opp.daysSinceLast) + ". No answer since.";
        } else {
          opp.reason = "You replied " + whenText(opp.daysSinceLast) + ". Too soon to follow up.";
        }
      }
      if (opp.value && !opp.value.currency) opp.flags.push("currency_missing");
      if (!opp.value) opp.flags.push("value_unknown");
      return opp;
    });
  }

  function whenText(days) {
    if (days <= 0) return "today";
    if (days === 1) return "yesterday";
    return days + " days ago";
  }

  function fmtDate(t) {
    var d = new Date(t);
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[d.getUTCMonth()] + " " + d.getUTCDate();
  }

  function fmtMoney(amount, currency) {
    if (currency) {
      try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount); }
      catch (e) { return amount + " " + currency; }
    }
    return String(amount) + " (currency not given)";
  }

  /* ---------- drafts ---------- */

  // Only short, structured labels are used. Free-text notes never reach a draft.
  function safeLabel(v, max) {
    var s = clean(v).replace(/[\r\n\t]+/g, " ").replace(/[<>{}\[\]`]/g, "");
    if (s.length > max) s = s.slice(0, max).trim();
    return s;
  }

  function draftFor(opp) {
    if (opp.status !== "waiting" && opp.status !== "quiet") return "";
    var name = safeLabel(opp.customer, 24).split(" ")[0] || "there";
    var service = safeLabel(opp.service, 40).toLowerCase();
    var vehicle = safeLabel(opp.vehicle, 30);
    var job = service ? "the " + service : "the detail";
    var forCar = vehicle ? " for your " + vehicle : "";
    var price = opp.value && opp.value.currency ? fmtMoney(opp.value.amount, opp.value.currency) : "";

    if (opp.status === "waiting" && opp.lastEvent === "customer_reply") {
      return "Hi " + name + ", sorry for the slow reply about " + job + forCar + ". " +
        "Is it still something you'd like done? If so, I'll confirm a time that works for you.";
    }
    if (opp.status === "waiting") {
      return "Hi " + name + ", thanks for reaching out about " + job + forCar + ", and sorry for the slow reply. " +
        "I'd be glad to help. What day works best for you, and is the vehicle at a home or work address?";
    }
    if (opp.stage.key === "no_price") {
      return "Hi " + name + ", following up on " + job + forCar + ". " +
        "Do you still want to get it on the calendar? If so, send me a day that works and I'll confirm the price.";
    }
    return "Hi " + name + ", just checking in on " + job + forCar + (price ? " (" + price + ")" : "") + ". " +
      "If you'd still like it done, reply with a day that works and I'll get you booked. No worries if plans changed.";
  }

  /* ---------- summary ---------- */

  function summarize(opps, reviews) {
    reviews = reviews || {};
    var s = { waiting: 0, quiet: 0, review: 0, excluded: 0, recent: 0, open: 0, contacted: 0, dismissed: 0, lost: 0, booked: 0,
      potential: {}, potentialUnknown: 0, bookedValue: {} };
    opps.forEach(function (o) {
      s[o.status]++;
      var rv = reviews[o.id] || {};
      var state = rv.state || "open";
      if (o.status === "waiting" || o.status === "quiet") {
        s[state] = (s[state] || 0) + 1;
        if (state === "open" || state === "contacted") {
          if (o.value && o.value.currency) s.potential[o.value.currency] = (s.potential[o.value.currency] || 0) + o.value.amount;
          else s.potentialUnknown++;
        }
      }
      if (state === "booked" && rv.amount != null && rv.currency) {
        s.bookedValue[rv.currency] = (s.bookedValue[rv.currency] || 0) + rv.amount;
      }
    });
    return s;
  }

  /* Pilot audit figures, as defined under "Pilot measurement" in the validation plan.
     Only inquiries flagged to follow up count. Useful: the owner followed up, booked or marked it lost.
     Wrong: dismissed as not a real lead, or flagged by mistake. "Already handled" and dismissals with
     no reason are counted but sit in neither rate. Rates are null until something has been reviewed. */
  var DISMISS_REASONS = ["handled", "not_lead", "wrong"];
  function audit(opps, reviews) {
    reviews = reviews || {};
    var a = { checked: opps.length, flagged: 0, waiting: 0, quiet: 0, review: 0, notFlagged: 0,
      byStage: { chat_price: 0, formal_quote: 0, no_price: 0 },
      open: 0, reviewed: 0, contacted: 0, booked: 0, lost: 0,
      dismissed: { handled: 0, not_lead: 0, wrong: 0, none: 0 },
      useful: 0, wrong: 0, usefulRate: null, wrongRate: null,
      draftsCopied: 0, draftsEdited: 0,
      potential: {}, potentialUnknown: 0, bookedValue: {}, bookedNoAmount: 0, from: null, to: null };
    opps.forEach(function (o) {
      if (o.status === "review") { a.review++; return; }
      /* dates covered: only rows the rules could read (a row needing a check may carry a bad date) */
      if (typeof o.firstAt === "number" && (a.from === null || o.firstAt < a.from)) a.from = o.firstAt;
      if (typeof o.lastAt === "number" && (a.to === null || o.lastAt > a.to)) a.to = o.lastAt;
      if (o.status !== "waiting" && o.status !== "quiet") { a.notFlagged++; return; }
      a.flagged++; a[o.status]++; a.byStage[o.stage.key]++;
      var rv = reviews[o.id] || {};
      var st = rv.state || "open";
      if (st === "open") a.open++;
      else {
        a.reviewed++;
        if (st === "dismissed") a.dismissed[DISMISS_REASONS.indexOf(rv.reason) !== -1 ? rv.reason : "none"]++;
        else if (st === "contacted" || st === "booked" || st === "lost") a[st]++;
      }
      if (st === "open" || st === "contacted") {
        if (o.value && o.value.currency) a.potential[o.value.currency] = (a.potential[o.value.currency] || 0) + o.value.amount;
        else a.potentialUnknown++;
      }
      if (rv.copied) { a.draftsCopied++; if (rv.draft != null && rv.draft !== o.draft) a.draftsEdited++; }
      if (st === "booked") {
        if (rv.amount != null && rv.currency) a.bookedValue[rv.currency] = (a.bookedValue[rv.currency] || 0) + rv.amount;
        else a.bookedNoAmount++;
      }
    });
    a.useful = a.contacted + a.booked + a.lost;
    a.wrong = a.dismissed.not_lead + a.dismissed.wrong;
    if (a.reviewed) { a.usefulRate = a.useful / a.reviewed; a.wrongRate = a.wrong / a.reviewed; }
    return a;
  }

  /* A plain-text copy of the audit figures that an owner can paste into a message.
     Counts, rates and totals only: no customer names, jobs, channels or per-inquiry prices. */
  function fmtDateYear(t) { return fmtDate(t) + ", " + new Date(t).getUTCFullYear(); }
  function moneyText(map) { return Object.keys(map).map(function (c) { return fmtMoney(map[c], c); }).join(" + "); }
  function ofText(n, d) { return n + " of " + d + " (" + Math.round(n / d * 100) + "%)"; }
  function auditSummary(a, info) {
    info = info || {};
    var asOf = info.asOf ? parseDate(info.asOf) : null;
    var L = ["RecoverAI audit figures (no customer names)"];
    L.push("From " + (info.source || "a list") + (asOf !== null ? ", checked " + fmtDateYear(asOf) : "") + ". Rules " + RULES_VERSION + ".");
    if (a.from !== null && a.to !== null) L.push("Inquiries dated " + (fmtDateYear(a.from) === fmtDateYear(a.to) ? fmtDateYear(a.from) : fmtDateYear(a.from) + " to " + fmtDateYear(a.to)) + ".");
    L.push("Checked: " + a.checked + ". To follow up: " + a.flagged + " (" + a.waiting + " waiting on the owner, " + a.quiet + " went quiet). Need a check: " + a.review + ". Not flagged: " + a.notFlagged + ".");
    L.push("Marked: " + a.reviewed + " of " + a.flagged + ".");
    if (a.reviewed) {
      L.push("Worth following up: " + ofText(a.useful, a.reviewed) + ". " + a.contacted + " followed up, " + a.booked + " booked, " + a.lost + " lost.");
      L.push("Flagged wrongly: " + ofText(a.wrong, a.reviewed) + ". " + a.dismissed.wrong + " by mistake, " + a.dismissed.not_lead + " not a real lead.");
      if (a.dismissed.handled || a.dismissed.none) L.push("Dismissed, in neither rate: " + a.dismissed.handled + " already handled, " + a.dismissed.none + " with no reason.");
    }
    L.push("Replies copied: " + a.draftsCopied + (a.draftsCopied ? " (" + a.draftsEdited + " edited first)" : "") + ".");
    var pot = moneyText(a.potential);
    L.push("Prices quoted on inquiries still open: " + (pot || "none stated") + (a.potentialUnknown ? " (" + a.potentialUnknown + " more with no price or currency)" : "") + ".");
    if (a.booked) {
      var bk = moneyText(a.bookedValue);
      L.push("Booked after a follow-up, as entered: " + (bk || "no amount entered") + (bk && a.bookedNoAmount ? ", plus " + a.bookedNoAmount + " with no amount" : "") + ". Not proof the follow-up caused it.");
    }
    return L.join("\n");
  }

  function run(csvText, opts) {
    var parsed = parseCSV(csvText);
    var report = validate(parsed, opts);
    var opps = report.fatal ? [] : buildOpportunities(report.rows, opts);
    opps.forEach(function (o) { o.draft = draftFor(o); });
    return { report: report, opportunities: opps };
  }

  var api = {
    RULES_VERSION: RULES_VERSION, EVENTS: EVENTS, CHANNELS: CHANNELS, CHANNEL_LABELS: CHANNEL_LABELS, DEFAULTS: DEFAULTS,
    parseCSV: parseCSV, parseDate: parseDate, validate: validate, buildOpportunities: buildOpportunities,
    draftFor: draftFor, summarize: summarize, audit: audit, auditSummary: auditSummary, run: run, fmtMoney: fmtMoney, fmtDate: fmtDate
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RecoverEngine = api;
})(typeof window !== "undefined" ? window : this);
