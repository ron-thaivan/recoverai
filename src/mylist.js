/* "My list": inquiries an owner types in by hand, turned into the same event rows the
   rules engine reads from a CSV file. Nothing here touches the network. */
(function (root) {
  "use strict";

  var HEADER = ["record_id", "opportunity_id", "event", "date", "channel", "customer", "service", "vehicle", "amount", "currency", "note", "do_not_contact"];
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function localToday(now) {
    var d = now || new Date();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function hasPrice(e) { return e.price != null && e.price !== "" && isFinite(+e.price); }

  /* Problems with one entry, in plain words. Empty array means it can be saved. */
  function check(e, today) {
    var errs = [];
    today = today || localToday();
    if (!e.name || !String(e.name).trim()) errs.push("Add the customer's name.");
    if (!DATE_RE.test(e.askedOn || "")) errs.push("Add the date they asked.");
    else if (e.askedOn > today) errs.push("The date they asked can't be in the future.");
    if (hasPrice(e)) {
      if (+e.price < 0) errs.push("The price can't be negative.");
      if (!DATE_RE.test(e.priceOn || "")) errs.push("Add the date you sent the price.");
      else if (e.priceOn > today) errs.push("The price date can't be in the future.");
      else if (DATE_RE.test(e.askedOn || "") && e.priceOn < e.askedOn) errs.push("The price date is before the date they asked.");
    }
    if (e.lastFrom !== "me" && e.lastFrom !== "them") errs.push("Choose who sent the last message.");
    if (!DATE_RE.test(e.lastOn || "")) errs.push("Add the date of the last message.");
    else {
      var floor = hasPrice(e) && DATE_RE.test(e.priceOn || "") ? e.priceOn : e.askedOn;
      if (e.lastOn > today) errs.push("The last message date can't be in the future.");
      else if (DATE_RE.test(floor || "") && e.lastOn < floor) errs.push("The last message is dated before the " + (floor === e.askedOn ? "inquiry" : "price") + ".");
    }
    return errs;
  }

  /* One entry -> event rows. Same-day events get fixed times so they sort in order. */
  function toRows(e) {
    var opp = "q-" + e.id, rows = [], n = 0;
    // "Interior detail, Tahoe" -> service "Interior detail", vehicle "Tahoe" (the draft reads "for your Tahoe").
    var job = String(e.job || "").trim(), cut = job.indexOf(",");
    var base = { channel: e.channel || "other", customer: String(e.name || "").trim(),
      service: cut === -1 ? job : job.slice(0, cut).trim(), vehicle: cut === -1 ? "" : job.slice(cut + 1).trim() };
    function add(event, date, time, extra) {
      n += 1;
      rows.push(Object.assign({ record_id: opp + "-" + n, opportunity_id: opp, event: event, date: date + "T" + time, amount: "", currency: "", note: "", do_not_contact: "false" }, base, extra || {}));
    }
    add("inquiry", e.askedOn, "09:00");
    var priced = hasPrice(e);
    if (priced) add("price_sent", e.priceOn, "10:00", { amount: String(+e.price), currency: e.currency || "USD" });
    if (e.lastFrom === "them") {
      if (priced || e.lastOn !== e.askedOn) add("customer_reply", e.lastOn, "12:00");
    } else if (e.lastFrom === "me") {
      if (!(priced && e.lastOn === e.priceOn)) add("owner_reply", e.lastOn, "12:00");
    }
    return rows;
  }

  function cell(v, guard) {
    var s = v == null ? "" : String(v);
    if (guard && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheet apps from running it as a formula
    return '"' + s.replace(/"/g, '""') + '"';
  }

  /* CSV text for the engine. guard=true for the downloadable copy. */
  function toCSV(entries, guard) {
    var lines = [HEADER.join(",")];
    (entries || []).forEach(function (e) {
      toRows(e).forEach(function (r) {
        lines.push(HEADER.map(function (h) { return cell(r[h], guard && (h === "customer" || h === "service")); }).join(","));
      });
    });
    return lines.join("\n") + "\n";
  }

  /* A calendar file (.ics) for a reminder 7 days after "today", at 9:00 in the owner's own time zone
     (a floating time, so it doesn't shift when they travel). It holds no customer data. */
  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function icsText(v) { return String(v).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function icsFold(line) {
    var out = [];
    while (line.length > 74) { out.push(line.slice(0, 74)); line = " " + line.slice(74); }
    out.push(line);
    return out.join("\r\n");
  }
  function reminderICS(today, url, now) {
    var day = addDays(today, 7).replace(/-/g, "");
    var stamp = (now || new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    var title = "RecoverAI: mark what happened";
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RecoverAI//Demo//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VEVENT", "UID:" + day + "-" + newId() + "@recoverai", "DTSTAMP:" + stamp,
      "DTSTART:" + day + "T090000", "DTEND:" + day + "T091500",
      "SUMMARY:" + icsText(title),
      "DESCRIPTION:" + icsText("Open your RecoverAI list and mark each follow-up booked or lost. Then send the figures from the audit report: " + url),
      "URL:" + url,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(title), "TRIGGER:PT0S", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"];
    return lines.map(icsFold).join("\r\n") + "\r\n";
  }

  var api = { HEADER: HEADER, localToday: localToday, newId: newId, check: check, toRows: toRows, toCSV: toCSV, addDays: addDays, reminderICS: reminderICS };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RecoverMyList = api;
})(typeof window !== "undefined" ? window : this);
