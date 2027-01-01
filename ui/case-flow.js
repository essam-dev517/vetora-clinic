/* built from src/case-flow/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/case-flow/index.js
  (function() {
    try {
      let rd2 = function(k, d) {
        try {
          var v = JSON.parse(localStorage.getItem(k) || "null");
          return v == null ? d : v;
        } catch (e) {
          return d;
        }
      }, clients2 = function() {
        var a = rd2("vetora_clients_v5", []);
        return Array.isArray(a) ? a : [];
      }, homeVisits2 = function() {
        var a = rd2("vetora_home_visits_v1", []);
        return Array.isArray(a) ? a : [];
      }, today2 = function() {
        var d = /* @__PURE__ */ new Date();
        return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      }, hhmm2 = function() {
        var d = /* @__PURE__ */ new Date();
        return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
      }, who2 = function() {
        try {
          var w = window.__vetoraStaff && window.__vetoraStaff.who();
          return String(w && w.name || "");
        } catch (e) {
          return "";
        }
      }, money2 = function(n) {
        return Number(n || 0).toLocaleString("ar-EG");
      }, el2 = function(tag, css, txt) {
        var e = document.createElement(tag);
        if (css) e.style.cssText = css;
        if (txt != null) e.textContent = txt;
        return e;
      }, clinicVisits2 = function(c) {
        return (c && c.visits || []).slice().sort(function(a, b) {
          return String(b.date || "").localeCompare(String(a.date || ""));
        });
      }, homeFor2 = function(c) {
        return homeVisits2().filter(function(h) {
          return String(h.clientId) === String(c.id);
        });
      }, saveHome2 = function(row) {
        var list = homeVisits2();
        list.unshift(row);
        var stored = false;
        try {
          localStorage.setItem("vetora_home_visits_v1", JSON.stringify(list));
          stored = true;
        } catch (e) {
        }
        if (typeof window.__vetoraSetHomeVisits === "function") {
          try {
            window.__vetoraSetHomeVisits(function() {
              return list;
            });
          } catch (e) {
          }
        }
        return stored;
      }, newHomeForm2 = function(box, c, after) {
        box.innerHTML = "";
        var wrap = el2("div", "border:1px solid #1E498A;border-radius:12px;padding:10px;margin-top:8px;display:grid;gap:6px");
        var t = el2("div", "font:800 12px system-ui;color:#CFE3FF", "زيارة منزلية جديدة — " + String(c.name || ""));
        wrap.appendChild(t);
        var inp = function(ph, type, val) {
          var i = el2("input", "padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui");
          i.placeholder = ph;
          i.type = type || "text";
          if (val != null) i.value = val;
          return i;
        };
        var date = inp("التاريخ", "date", today2());
        var kind = el2("select", "padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui");
        ["كشف منزلي", "إجراء منزلي"].forEach(function(k) {
          var o = el2("option", "", k);
          o.value = k;
          kind.appendChild(o);
        });
        var pet = el2("select", "padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui");
        var op0 = el2("option", "", "— الحيوان —");
        op0.value = "";
        pet.appendChild(op0);
        (c.pets || []).forEach(function(p) {
          var o = el2("option", "", String(p.name || "") + (p.place === "home" ? " — زيارة منزلية" : ""));
          o.value = String(p.id || "");
          pet.appendChild(o);
        });
        var fee = inp("القيمة (ج.م)", "number", "");
        var discVal = inp("خصم (اختياري)", "number", "");
        discVal.id = "vt-case-disc-val";
        var discType = el2("select", "padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui");
        discType.id = "vt-case-disc-type";
        [["amount", "خصم مبلغ (ج.م)"], ["percentage", "خصم نسبة (%)"]].forEach(function(k) {
          var o = el2("option", "", k[1]);
          o.value = k[0];
          discType.appendChild(o);
        });
        var discLine = el2("div", "font:800 11px system-ui;color:#94B8E8;min-height:14px", "");
        discLine.id = "vt-case-disc-line";
        var __caseCents = function() {
          var cents = Math.round((Number(fee.value) || 0) * 100);
          var raw = String(discVal.value || "").trim();
          if (!raw) return { cents: 0, net: cents };
          var num = Number(raw);
          if (!isFinite(num) || num <= 0) return { cents: 0, net: cents };
          var c2 = discType.value === "percentage" ? Math.round(cents * Math.min(100, num) / 100) : Math.round(num * 100);
          c2 = Math.max(0, Math.min(cents, c2));
          return { cents: c2, net: cents - c2 };
        };
        var __casePaint = function() {
          var r = __caseCents();
          discLine.textContent = r.cents > 0 ? "قبل الخصم " + money2(r.net / 100 + r.cents / 100) + " · خصم " + money2(r.cents / 100) + " · الصافي " + money2(r.net / 100) + " ج.م" : "";
        };
        try {
          fee.oninput = __casePaint;
          discVal.oninput = __casePaint;
          discType.onchange = __casePaint;
        } catch (e) {
        }
        var method = el2("select", "padding:7px 9px;border-radius:8px;border:1px solid #1E498A;background:#041129;color:#fff;font:700 12px system-ui");
        ["كاش", "فيزا", "إنستاباي"].forEach(function(m) {
          var o = el2("option", "", m);
          o.value = m;
          method.appendChild(o);
        });
        var note = inp("ملاحظة", "text", "");
        var addr = inp("العنوان", "text", "");
        var err = el2("div", "color:#fb7185;font:800 11px system-ui;min-height:14px", "");
        var save = el2("button", "padding:8px;border-radius:9px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer", "سجّل الزيارة");
        var cancel = el2("button", "padding:8px;border-radius:9px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui;cursor:pointer", "إلغاء");
        [t, date, pet, kind, fee, discVal, discType, discLine, method, addr, note, err, save, cancel].forEach(function(x) {
          wrap.appendChild(x);
        });
        box.appendChild(wrap);
        cancel.onclick = function() {
          after && after();
        };
        save.onclick = function() {
          var f = Number(fee.value) || 0;
          if (!(f > 0)) {
            err.textContent = "اكتب قيمة الزيارة";
            return;
          }
          var __dc = __caseCents();
          var petName = "";
          (c.pets || []).forEach(function(p) {
            if (String(p.id) === String(pet.value)) petName = String(p.name || "");
          });
          var row = {
            id: "hv-" + Date.now(),
            date: String(date.value || today2()),
            clientId: String(c.id || ""),
            clientName: String(c.name || ""),
            petId: String(pet.value || ""),
            petName,
            address: String(addr.value || "").trim(),
            doctor: "",
            kind: String(kind.value || "كشف منزلي"),
            fee: __dc.net / 100,
            ...__dc.cents > 0 ? { discount: __dc.cents / 100, discountType: discType.value === "percentage" ? "percentage" : "amount", discountValue: Number(discVal.value), totalBeforeDiscount: f } : {},
            method: String(method.value || "كاش"),
            note: String(note.value || "").trim(),
            saleIds: [],
            status: "paid",
            paidAt: (/* @__PURE__ */ new Date()).toISOString(),
            by: who2(),
            place: "home",
            fromCaseFlow: true
          };
          if (!saveHome2(row)) {
            err.textContent = "مش قدرت أحفظ — جرّب تاني";
            return;
          }
          try {
            window.dispatchEvent(new CustomEvent("vetora-case-saved", { detail: { kind: "home", id: row.id } }));
          } catch (e) {
          }
          after && after();
        };
      }, recordRow2 = function(opts) {
        var r = el2("div", "border:1px solid #1E498A;border-radius:10px;padding:8px;margin-top:6px;background:#030D21");
        var head = el2("div", "display:flex;justify-content:space-between;gap:8px;font:800 12px system-ui;color:#fff");
        head.appendChild(el2("span", "", opts.title));
        head.appendChild(el2("span", "color:#7CC7FF", opts.meta || ""));
        r.appendChild(head);
        if (opts.sub) r.appendChild(el2("div", "font:700 11px system-ui;color:#94B8E8;margin-top:2px", opts.sub));
        var mount3 = el2("div");
        mount3.setAttribute("data-vt-visit", String(opts.id));
        if (opts.kind === "home") mount3.setAttribute("data-vt-kind", "home");
        r.appendChild(mount3);
        return r;
      }, render2 = function() {
        var host = document.getElementById(PANEL);
        if (!host) return;
        var c = clients2().filter(function(x) {
          return String(x.id) === String(state.clientId);
        })[0];
        host.innerHTML = "";
        var card = el2("div", "background:#061838;border:1px solid rgba(0,163,255,.35);border-radius:16px;padding:14px;margin-top:12px");
        var head = el2("div", "display:flex;align-items:center;justify-content:space-between;gap:8px");
        head.appendChild(el2("div", "font:900 14px system-ui;color:#fff", "تسجيل حالة (عيادة / زيارة منزلية)"));
        var tgl = el2("button", "padding:6px 12px;border-radius:10px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 11px system-ui;cursor:pointer", flowOpen ? "إخفاء" : "فتح");
        tgl.setAttribute("data-testid", "case-flow-toggle");
        tgl.onclick = function() {
          flowOpen = !flowOpen;
          render2();
        };
        head.appendChild(tgl);
        card.appendChild(head);
        if (!flowOpen) {
          host.appendChild(card);
          return;
        }
        card.appendChild(el2("div", "font:700 11px system-ui;color:#94B8E8;margin:4px 0 8px", "اختار العميل الأول، وبعدها نوع الحالة: عيادة ولا زيارة منزلية."));
        var sel = el2("select", "width:100%;padding:9px;border-radius:10px;border:1px solid #1E498A;background:#041129;color:#fff;font:800 12px system-ui");
        var o0 = el2("option", "", "— اختار عميل —");
        o0.value = "";
        sel.appendChild(o0);
        clients2().forEach(function(x) {
          var o = el2("option", "", String(x.name || "") + (x.phone ? " — " + String(x.phone) : ""));
          o.value = String(x.id);
          sel.appendChild(o);
        });
        sel.value = state.clientId;
        sel.onchange = function() {
          state.clientId = sel.value;
          state.kind = "";
          render2();
        };
        card.appendChild(sel);
        if (c) {
          var kinds = el2("div", "display:flex;gap:8px;margin-top:8px");
          [["clinic", "عيادة"], ["home", "زيارة منزلية"]].forEach(function(k) {
            var b = el2("button", "flex:1;padding:9px;border-radius:10px;border:1px solid " + (state.kind === k[0] ? "#0077FF" : "#1E498A") + ";background:" + (state.kind === k[0] ? "rgba(0,119,255,.25)" : "#0A224A") + ";color:#fff;font:800 12px system-ui;cursor:pointer", k[1]);
            b.setAttribute("data-case-kind", k[0]);
            b.onclick = function() {
              state.kind = k[0];
              render2();
            };
            kinds.appendChild(b);
          });
          card.appendChild(kinds);
          if (state.kind === "clinic") {
            var list = clinicVisits2(c);
            card.appendChild(el2("div", "font:800 12px system-ui;color:#CFE3FF;margin-top:10px", "زيارات العيادة (" + list.length + ")"));
            if (!list.length) card.appendChild(el2("div", "font:700 11px system-ui;color:#94B8E8;margin-top:4px", "مفيش زيارات عيادة لهذا العميل — سجّلها من كارت الحيوان زي المعتاد."));
            list.forEach(function(v) {
              card.appendChild(recordRow2({ id: v.id, kind: "clinic", title: String(v.visitType || "زيارة"), meta: String(v.date || ""), sub: String(v.diagnosis || "") }));
            });
          }
          if (state.kind === "home") {
            var hv = homeFor2(c);
            card.appendChild(el2("div", "font:800 12px system-ui;color:#CFE3FF;margin-top:10px", "الزيارات المنزلية (" + hv.length + ")"));
            hv.forEach(function(h) {
              var row = recordRow2({ id: h.id, kind: "home", title: String(h.kind || "زيارة منزلية") + " — " + money2(h.fee) + " ج.م", meta: String(h.date || ""), sub: String(h.petName || "") + (h.method ? " • " + h.method : "") + (h.status === "cancelled" ? " • ملغاة" : "") });
              if (h.status !== "cancelled") {
                var acts = el2("div", "display:flex;gap:6px;margin-top:6px");
                var sell = el2("button", "padding:6px 10px;border-radius:8px;border:1px solid #0077FF;background:rgba(0,119,255,.2);color:#66B8FF;font:800 11px system-ui;cursor:pointer", "بيعة للزيارة");
                sell.setAttribute("data-case-sell", String(h.id));
                sell.onclick = function() {
                  try {
                    window.__vetoraSetHvLink({ visitId: h.id, clientId: String(h.clientId || ""), clientName: String(h.clientName || "") });
                  } catch (e) {
                  }
                  try {
                    window.__vetoraGo("pos");
                  } catch (e) {
                  }
                };
                var cancel = el2("button", "padding:6px 10px;border-radius:8px;border:1px solid #7f1d1d;background:rgba(127,29,29,.3);color:#FCA5A5;font:800 11px system-ui;cursor:pointer", "إلغاء");
                cancel.setAttribute("data-case-cancel", String(h.id));
                cancel.onclick = function() {
                  if ((h.saleIds || []).length) {
                    try {
                      window.alert("الزيارة عليها فواتير — اعمل مرتجع للفاتورة الأول من شاشة المبيعات");
                    } catch (e) {
                    }
                    ;
                    return;
                  }
                  var list2 = homeVisits2().map(function(x) {
                    return String(x.id) === String(h.id) ? Object.assign({}, x, { status: "cancelled", cancelledAt: (/* @__PURE__ */ new Date()).toISOString() }) : x;
                  });
                  try {
                    localStorage.setItem("vetora_home_visits_v1", JSON.stringify(list2));
                  } catch (e) {
                  }
                  if (typeof window.__vetoraSetHomeVisits === "function") {
                    try {
                      window.__vetoraSetHomeVisits(function() {
                        return list2;
                      });
                    } catch (e) {
                    }
                  }
                  render2();
                };
                acts.appendChild(sell);
                acts.appendChild(cancel);
                row.appendChild(acts);
              }
              card.appendChild(row);
            });
            var addBtn = el2("button", "margin-top:8px;padding:9px;border-radius:10px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer", "زيارة جديدة");
            addBtn.setAttribute("data-case-new", "home");
            var box = el2("div");
            addBtn.onclick = function() {
              newHomeForm2(box, c, function() {
                render2();
              });
            };
            card.appendChild(addBtn);
            card.appendChild(box);
          }
        }
        host.appendChild(card);
      }, mount2 = function() {
        var screen = document.getElementById("vt-client-link-mount");
        if (!screen || !screen.parentElement) return;
        if (document.getElementById(PANEL)) return;
        var host = el2("div");
        host.id = PANEL;
        screen.parentElement.appendChild(host);
        render2();
      }, watch2 = function() {
        if (obs) return;
        try {
          obs = new MutationObserver(function() {
            mount2();
          });
          obs.observe(document.body, { childList: true, subtree: true });
        } catch (e) {
        }
        mount2();
      };
      var rd = rd2, clients = clients2, homeVisits = homeVisits2, today = today2, hhmm = hhmm2, who = who2, money = money2, el = el2, clinicVisits = clinicVisits2, homeFor = homeFor2, saveHome = saveHome2, newHomeForm = newHomeForm2, recordRow = recordRow2, render = render2, mount = mount2, watch = watch2;
      var PANEL = "vt-case-flow";
      var state = { clientId: "", kind: "" };
      var flowOpen = false;
      var obs = null;
      window.__vetoraCaseFlow = { render: render2, state, mount: mount2, watch: watch2, saveHome: saveHome2 };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch2);
      else watch2();
    } catch (e) {
    }
  })();
})();
