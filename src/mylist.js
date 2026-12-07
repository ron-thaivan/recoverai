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

  var api = { HEADER: HEADER, localToday: localToday, newId: newId, check: check, toRows: toRows, toCSV: toCSV };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RecoverMyList = api;
})(typeof window !== "undefined" ? window : this);
