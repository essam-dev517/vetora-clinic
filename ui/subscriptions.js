/* دفاتر عصام: العيادات المشتركة، دافعة لحد إمتى، ومين قرب يخلص.
   مش بيانات عيادة: القائمة دي بتاعة صاحب البرنامج، بتتخزن في صفّه هو (main) ومابتتنزلش لصف العيادة. */
(function () {
  /* سلّم الطبقات: الأزرار والشرايط العايمة تحت 100010 · أي شاشة/مودال كامل الشاشة 200000+ · التوستات 300000 فوق الكل. أي طبقة جديدة تتاخد من السلّم ده، مش رقم من الدماغ. */

  "use strict";
  var KEY = "vetora_subscriptions_v1";
  function read() { try { var v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : [] } catch (e) { return [] } }
  function write(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); return true } catch (e) { return false } }
  function day() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) }
  function left(s) {
    if (!s || !s.paidUntil) return null;
    var t = Date.parse(String(s.paidUntil) + "T00:00:00"), n = Date.parse(day() + "T00:00:00");
    if (!isFinite(t) || !isFinite(n)) return null;
    return Math.round((t - n) / 86400000);
  }
  function push() {
    try {
      var off = window.__vetoraOffline;
      if (off && off.setDirty) off.setDirty();
      if (off && off.syncNow) off.syncNow("subscriptions");
    } catch (e) {}
  }
  function save(a) { var ok = write(a); if (ok) push(); return ok; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] }) }

  function summary(list) {
    var act = 0, near = 0;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].status || "active") === "active") act++;
      var d = left(list[i]);
      if (d !== null && d <= 7) near++;
    }
    return { total: list.length, active: act, near: near };
  }

  var ov = null;
  function close() { if (ov) { try { ov.remove() } catch (e) {} ov = null } }
  function open() {
    close();
    ov = document.createElement("div");
    ov.id = "vt-subs";
    ov.setAttribute("dir", "rtl");
    ov.style.cssText = "position:fixed;inset:0;z-index:200010;background:#020814;overflow:auto;font-family:system-ui,-apple-system,sans-serif;color:#fff;padding:16px 14px 90px";
    /* شريط «وضع المالك مقفول» ثابت فوق — الشاشة تبدأ تحته */
    /* تحت شريط وضع المالك ومؤشر الرفع، ومش فوقهم */
    ov.style.paddingTop = document.getElementById("vm-owner-bar") ? "124px" : "52px";
    document.body.appendChild(ov);
    render();
  }
  function render() {
    if (!ov) return;
    var list = read(), s = summary(list);
    var rows = list.map(function (c) {
      var d = left(c), stopped = String(c.status || "active") !== "active";
      var tail = "";
      if (d !== null) tail = d < 0 ? ("فات " + Math.abs(d) + " يوم") : (d === 0 ? "آخر يوم النهاردة" : ("باقي " + d + " يوم"));
      var color = stopped ? "#94B8E8" : d === null ? "#94B8E8" : d < 0 ? "#fb7185" : d <= 7 ? "#fbbf24" : "#34d399";
      var bd = stopped ? "rgba(148,184,232,.3)" : d !== null && d <= 7 ? "rgba(251,191,36,.5)" : "rgba(0,163,255,.35)";
      return '<div style="border:1px solid ' + bd + ';border-radius:14px;padding:12px 13px;margin-bottom:10px;background:#061838">' +
        '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
        '<b style="font-size:15px">' + esc(c.name || "بدون اسم") + "</b>" +
        (c.code ? '<span style="font-size:10px;color:#7CC7FF;border:1px solid rgba(0,163,255,.4);border-radius:7px;padding:2px 6px">' + esc(c.code) + "</span>" : "") +
        '<span style="font-size:10px;font-weight:800;color:' + (stopped ? "#94B8E8" : "#34d399") + ';border:1px solid ' + (stopped ? "rgba(148,184,232,.35)" : "rgba(52,211,153,.45)") + ';border-radius:7px;padding:2px 6px">' + (stopped ? "موقوفة" : "شغالة") + "</span>" +
        '<span style="margin-inline-start:auto;font-size:11px;font-weight:800;color:' + color + '">' + (c.paidUntil ? "مدفوع لحد " + esc(c.paidUntil) + (tail ? " · " + tail : "") : "مفيش تاريخ دفع") + "</span>" +
        "</div>" +
        (c.note ? '<div style="font-size:11px;color:#94B8E8;margin-top:6px;line-height:1.7">' + esc(c.note) + "</div>" : "") +
        '<div style="display:flex;gap:8px;margin-top:10px">' +
        '<button data-edit="' + esc(c.id) + '" style="flex:1;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:9px;padding:7px;font:800 11px system-ui;cursor:pointer">تعديل</button>' +
        '<button data-del="' + esc(c.id) + '" style="flex:1;background:rgba(244,63,94,.15);color:#fda4af;border:1px solid rgba(244,63,94,.45);border-radius:9px;padding:7px;font:800 11px system-ui;cursor:pointer">حذف</button>' +
        "</div></div>";
    }).join("");
    ov.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">' +
      '<b style="font-size:18px">العيادات والاشتراكات</b>' +
      '<button id="vt-subs-x" style="margin-inline-start:auto;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 12px system-ui;cursor:pointer">رجوع</button>' +
      "</div>" +
      '<div style="display:flex;gap:8px;margin-bottom:14px">' +
      '<div style="flex:1;background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:900">' + s.total + '</div><div style="font-size:10px;color:#94B8E8">عيادة</div></div>' +
      '<div style="flex:1;background:#061838;border:1px solid rgba(52,211,153,.4);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:900;color:#34d399">' + s.active + '</div><div style="font-size:10px;color:#94B8E8">شغالة</div></div>' +
      '<div style="flex:1;background:#061838;border:1px solid rgba(251,191,36,.45);border-radius:12px;padding:10px;text-align:center"><div style="font-size:20px;font-weight:900;color:#fbbf24">' + s.near + '</div><div style="font-size:10px;color:#94B8E8">قربت تخلص</div></div>' +
      "</div>" +
      '<button id="vt-subs-add" style="width:100%;background:#0077FF;color:#fff;border:0;border-radius:12px;padding:12px;font:800 14px system-ui;cursor:pointer;margin-bottom:14px">+ عيادة</button>' +
      (rows || '<div style="text-align:center;color:#5b7ba6;font-size:12px;padding:18px">لسه مفيش عيادات — اضغط «+ عيادة»</div>');
    ov.querySelector("#vt-subs-x").onclick = close;
    ov.querySelector("#vt-subs-add").onclick = function () { form(null) };
    Array.prototype.forEach.call(ov.querySelectorAll("[data-edit]"), function (b) {
      b.onclick = function () { form(b.getAttribute("data-edit")) };
    });
    Array.prototype.forEach.call(ov.querySelectorAll("[data-del]"), function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-del"), list2 = read();
        var hit = list2.filter(function (x) { return String(x.id) === String(id) })[0];
        if (!hit) return;
        if (!window.confirm("تحذف «" + (hit.name || "") + "» من الدفتر؟ البيانات بتاعة العيادة نفسها مش هتتلمس.")) return;
        save(list2.filter(function (x) { return String(x.id) !== String(id) }));
        render();
      };
    });
  }
  function form(id) {
    var list = read();
    var cur = id ? list.filter(function (x) { return String(x.id) === String(id) })[0] : null;
    var v = cur || { name: "", code: "", status: "active", paidUntil: "", note: "" };
    var w = document.createElement("div");
    w.id = "vt-subs-form";
    w.setAttribute("dir", "rtl");
    w.style.cssText = "position:fixed;inset:0;z-index:200020;background:rgba(2,8,20,.92);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif";
    var L = "display:block;font-size:11px;color:#94B8E8;margin:10px 0 5px;font-weight:800";
    var I = "width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:14px;text-align:right;outline:none";
    w.innerHTML = '<div style="max-width:420px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:16px;padding:18px">' +
      '<b style="font-size:16px">' + (cur ? "تعديل عيادة" : "عيادة جديدة") + "</b>" +
      '<label style="' + L + '">اسم العيادة</label><input id="vt-s-name" style="' + I + '" value="' + esc(v.name) + '">' +
      '<label style="' + L + '">كود المساحة (اختياري)</label><input id="vt-s-code" style="' + I + '" value="' + esc(v.code) + '" placeholder="vtr-...">' +
      '<label style="' + L + '">الحالة</label><select id="vt-s-status" style="' + I + '"><option value="active"' + (String(v.status) === "stopped" ? "" : " selected") + '>شغالة</option><option value="stopped"' + (String(v.status) === "stopped" ? " selected" : "") + '>موقوفة</option></select>' +
      '<label style="' + L + '">مدفوع لحد</label><input id="vt-s-paid" type="date" style="' + I + '" value="' + esc(v.paidUntil) + '">' +
      '<label style="' + L + '">ملاحظة</label><input id="vt-s-note" style="' + I + '" value="' + esc(v.note) + '">' +
      '<div style="display:flex;gap:8px;margin-top:16px">' +
      '<button id="vt-s-save" style="flex:1;background:#0077FF;color:#fff;border:0;border-radius:11px;padding:11px;font:800 13px system-ui;cursor:pointer">حفظ</button>' +
      '<button id="vt-s-cancel" style="flex:1;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:11px;padding:11px;font:800 13px system-ui;cursor:pointer">إلغاء</button>' +
      "</div></div>";
    document.body.appendChild(w);
    w.querySelector("#vt-s-cancel").onclick = function () { try { w.remove() } catch (e) {} };
    w.querySelector("#vt-s-save").onclick = function () {
      var nm = String(w.querySelector("#vt-s-name").value || "").trim();
      if (!nm) { try { window.alert("اكتب اسم العيادة") } catch (e) {} return }
      var rec = {
        id: cur ? cur.id : "sub-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        name: nm,
        code: String(w.querySelector("#vt-s-code").value || "").trim(),
        status: w.querySelector("#vt-s-status").value === "stopped" ? "stopped" : "active",
        paidUntil: String(w.querySelector("#vt-s-paid").value || "").trim(),
        note: String(w.querySelector("#vt-s-note").value || "").trim(),
        at: new Date().toISOString(),
      };
      var next = cur ? list.map(function (x) { return String(x.id) === String(rec.id) ? rec : x }) : list.concat([rec]);
      save(next);
      try { w.remove() } catch (e) {}
      render();
    };
    try { w.querySelector("#vt-s-name").focus() } catch (e) {}
  }

  /* الزر بيظهر في وضع المالك بس — الدفتر ده مش شاشة عيادة */
  function baseTop() {
    var base = 8;
    try { base = (typeof window.__vetoraTopOffset === "function") ? window.__vetoraTopOffset() : (document.getElementById("vm-owner-bar") ? 84 : 8) } catch (e) { base = 8 }
    return base;
  }
  function chrome() {
    var on = false;
    try { on = !!(window.__vetoraMode && window.__vetoraMode.isOwner && window.__vetoraMode.isOwner()) } catch (e) { on = false }
    var b = document.getElementById("vt-subs-btn");
    if (on && !b) {
      b = document.createElement("button");
      b.id = "vt-subs-btn";
      b.setAttribute("dir", "rtl");
      b.textContent = "العيادات والاشتراكات";
      b.style.cssText = "position:fixed;top:" + (baseTop() + 34) + "px;left:14px;z-index:99996;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 11px system-ui;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)";
      b.onclick = open;
      try { document.body.appendChild(b) } catch (e) {}
    }
    /* الشريط بيتحرك لما يظهر شريط أعلى جديد: الزر بيتبع نفس القياس بدل ما يقعد فوقه */
    if (on && b) { try { b.style.top = (baseTop() + 34) + "px" } catch (e) {} }
    if (!on && b) { try { b.remove() } catch (e) {} }
    if (!on && ov) close();
  }
  window.__vetoraSubs = {
    open: open, close: close, list: read,
    add: function (o) { var a = read(); a.push(Object.assign({ id: "sub-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6) }, o || {})); return save(a) },
    clear: function () { return save([]) },
    daysLeft: left,
  };
  try { window.addEventListener("vetora-mode-changed", chrome) } catch (e) {}
  try { window.addEventListener("vetora-top-changed", chrome) } catch (e) {}
  try { window.addEventListener("load", function () { setTimeout(chrome, 600) }) } catch (e) {}
  try { if (document.readyState !== "loading") setTimeout(chrome, 800) } catch (e) {}
})();
