/* built from src/due-reminders/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/due-reminders/index.js
  (function() {
    var CL = "vetora_clients_v5";
    function rd() {
      try {
        var a = JSON.parse(localStorage.getItem(CL) || "[]");
        return Array.isArray(a) ? a : [];
      } catch (e) {
        return [];
      }
    }
    function iso(d) {
      var p = function(n) {
        return ("0" + n).slice(-2);
      };
      return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
    }
    function today() {
      return iso(/* @__PURE__ */ new Date());
    }
    function parse(s) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
      return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    }
    function addDays(s, n) {
      var d = parse(s);
      if (!d) return "";
      d.setDate(d.getDate() + n);
      return iso(d);
    }
    function diffDays(s) {
      var d = parse(s);
      if (!d) return 99999;
      var t = parse(today());
      return Math.round((d - t) / 864e5);
    }
    function statusOf(n) {
      if (n < 0) return "overdue";
      if (n === 0) return "today";
      if (n <= 7) return "week";
      if (n <= 30) return "month";
      return "later";
    }
    function items() {
      var out = [], t = today();
      rd().forEach(function(c) {
        if (!c || typeof c !== "object") return;
        var pets = Array.isArray(c.pets) ? c.pets : [];
        var visits = Array.isArray(c.visits) ? c.visits : [];
        pets.forEach(function(p) {
          if (!p || !p.name) return;
          var vac = "";
          visits.forEach(function(v) {
            if (!v || String(v.petName || "") !== String(p.name)) return;
            var d = String(v.nextVaccineDate || "").trim();
            if (d && d > vac) vac = d;
          });
          if (vac) out.push({ kind: "vaccine", label: "تطعيم", pet: String(p.name), type: String(p.type || ""), client: String(c.name || ""), phone: String(c.phone || ""), clientId: String(c.id || ""), due: vac, days: diffDays(vac), status: statusOf(diffDays(vac)) });
          (Array.isArray(p.dosePlan) ? p.dosePlan : []).forEach(function(d) {
            if (!d || !d.startDate) return;
            var end = addDays(d.startDate, Math.max(1, Number(d.days) || 1) - 1);
            var n = diffDays(end);
            out.push({ kind: "dose", label: "جرعة " + (d.drug || ""), pet: String(p.name), type: String(p.type || ""), client: String(c.name || ""), phone: String(c.phone || ""), clientId: String(c.id || ""), due: end, days: n, status: statusOf(n), perDay: Math.max(1, Number(d.perDay) || 1), start: d.startDate });
          });
        });
      });
      out.sort(function(a, b) {
        return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
      });
      return out;
    }
    var FILTERS = [["all", "الكل"], ["overdue", "متأخر"], ["today", "النهارده"], ["week", "خلال أسبوع"], ["month", "خلال شهر"]];
    var filter = "all";
    function match(it, f) {
      if (f === "all") return true;
      if (f === "overdue") return it.days < 0;
      if (f === "today") return it.days === 0;
      if (f === "week") return it.days >= 0 && it.days <= 7;
      if (f === "month") return it.days >= 0 && it.days <= 30;
      return true;
    }
    function esc(t) {
      return String(t == null ? "" : t).replace(/[&<>"]/g, function(m) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m];
      });
    }
    function when(it) {
      if (it.days < 0) return "متأخر " + Math.abs(it.days) + " يوم";
      if (it.days === 0) return "النهارده";
      if (it.days === 1) return "بكرة";
      return "بعد " + it.days + " يوم";
    }
    function colour(it) {
      if (it.days < 0) return { bg: "rgba(244,63,94,.14)", fg: "#FDA4AF", bd: "rgba(244,63,94,.45)" };
      if (it.days === 0) return { bg: "rgba(251,191,36,.14)", fg: "#FCD34D", bd: "rgba(251,191,36,.45)" };
      if (it.days <= 7) return { bg: "rgba(0,163,255,.12)", fg: "#66B8FF", bd: "rgba(0,163,255,.4)" };
      return { bg: "rgba(148,184,232,.1)", fg: "#94B8E8", bd: "rgba(148,184,232,.3)" };
    }
    function render(mount) {
      var all = items(), shown = all.filter(function(it) {
        return match(it, filter);
      });
      var counts = { all: all.length, overdue: all.filter(function(i2) {
        return i2.days < 0;
      }).length, today: all.filter(function(i2) {
        return i2.days === 0;
      }).length, week: all.filter(function(i2) {
        return i2.days >= 0 && i2.days <= 7;
      }).length, month: all.filter(function(i2) {
        return i2.days >= 0 && i2.days <= 30;
      }).length };
      var h = '<div style="border:1px solid rgba(0,163,255,.28);background:#04122c;border-radius:14px;padding:12px;margin-bottom:12px" dir="rtl">';
      h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">';
      h += '<div style="font:900 13px system-ui;color:#fff">المستحق: تطعيمات وجرعات</div>';
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
      FILTERS.forEach(function(f) {
        var on = f[0] === filter;
        h += '<button type="button" data-vtdue="' + f[0] + '" style="cursor:pointer;border:1px solid ' + (on ? "#00A3FF" : "rgba(30,73,138,.7)") + ";background:" + (on ? "#00A3FF" : "#030D21") + ";color:" + (on ? "#fff" : "#94B8E8") + ';border-radius:9px;padding:5px 9px;font:800 11px system-ui">' + esc(f[1]) + " (" + (counts[f[0]] || 0) + ")</button>";
      });
      h += "</div></div>";
      if (!shown.length) {
        h += '<div style="margin-top:10px;border:1px dashed rgba(30,73,138,.6);border-radius:10px;padding:14px;text-align:center;font:800 11px system-ui;color:#94B8E8">مفيش حاجة مستحقة في الفلتر ده</div>';
      } else {
        h += '<div style="margin-top:10px;display:flex;flex-direction:column;gap:6px">';
        shown.slice(0, 40).forEach(function(it) {
          var c = colour(it);
          h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:' + c.bg + ";border:1px solid " + c.bd + ';border-radius:10px;padding:7px 10px">';
          h += '<div style="min-width:0"><div style="font:900 12px system-ui;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(it.pet) + ' <span style="font-weight:800;color:#94B8E8">• ' + esc(it.client) + (it.phone ? " • " + esc(it.phone) : "") + "</span></div>";
          h += '<div style="font:800 10px system-ui;color:#94B8E8;margin-top:2px">' + esc(it.label) + (it.kind === "dose" ? " كل " + it.perDay + " ساعة" : "") + "</div></div>";
          h += '<div style="text-align:left;white-space:nowrap"><div style="font:900 11px system-ui;color:' + c.fg + '">' + esc(when(it)) + '</div><div style="font:800 10px system-ui;color:#94B8E8">' + esc(it.due) + "</div></div>";
          h += "</div>";
        });
        h += "</div>";
      }
      h += "</div>";
      mount.innerHTML = h;
      var bs = mount.querySelectorAll("[data-vtdue]");
      for (var i = 0; i < bs.length; i++) {
        bs[i].onclick = function() {
          filter = this.getAttribute("data-vtdue");
          render(mount);
        };
      }
    }
    function sig() {
      return filter + "|" + JSON.stringify(items().map(function(i) {
        return [i.pet, i.kind, i.label, i.due];
      }));
    }
    var last = "";
    function tick() {
      var m = document.getElementById("vt-due-mount");
      if (!m) return;
      var now = sig();
      if (now === last) return;
      last = now;
      try {
        render(m);
      } catch (e) {
      }
    }
    window.__vtDue = { items, counts: function() {
      var a = items();
      return { all: a.length, overdue: a.filter(function(i) {
        return i.days < 0;
      }).length, today: a.filter(function(i) {
        return i.days === 0;
      }).length, week: a.filter(function(i) {
        return i.days >= 0 && i.days <= 7;
      }).length, month: a.filter(function(i) {
        return i.days >= 0 && i.days <= 30;
      }).length };
    }, setFilter: function(f) {
      filter = f;
      last = "";
      tick();
    }, getFilter: function() {
      return filter;
    } };
    setInterval(tick, 1200);
    setTimeout(tick, 2500);
  })();
})();
