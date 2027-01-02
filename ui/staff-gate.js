/* built from src/staff-gate/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/staff-gate/index.js
  (function() {
    try {
      let rd2 = function(k, d) {
        try {
          var v = JSON.parse(localStorage.getItem(k) || "null");
          return v == null ? d : v;
        } catch (e) {
          return d;
        }
      }, wr2 = function(k, v) {
        try {
          localStorage.setItem(k, JSON.stringify(v));
          return true;
        } catch (e) {
          return false;
        }
      }, day2 = function() {
        var d = /* @__PURE__ */ new Date();
        return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      }, hhmm2 = function() {
        var d = /* @__PURE__ */ new Date();
        return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
      }, pinRec2 = function() {
        return rd2("vetora_admin_pin_v6", null);
      }, toast2 = function(m) {
        try {
          var t = document.createElement("div");
          t.setAttribute("dir", "rtl");
          t.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#7f1d1d;color:#fff;padding:12px 18px;border-radius:12px;font:700 13px system-ui;z-index:100001;max-width:90vw;text-align:center";
          t.textContent = m;
          try {
            if (window.__vetoraBottom) window.__vetoraBottom.raise(t);
          } catch (e) {
          }
          document.body.appendChild(t);
          setTimeout(function() {
            try {
              t.remove();
            } catch (e) {
            }
          }, 3200);
        } catch (e) {
        }
      }, blocked2 = function() {
        return !!(document.getElementById("vt-login") || document.getElementById("vt-wscode") || document.getElementById("vt-firstrun"));
      }, reload2 = function() {
        try {
          location.reload();
        } catch (e) {
        }
      }, close2 = function() {
        if (ov) {
          try {
            ov.remove();
          } catch (e) {
          }
          ;
          ov = null;
        }
      }, show2 = function(html, mount) {
        close2();
        ov = document.createElement("div");
        ov.id = "vm-gate";
        ov.setAttribute("dir", "rtl");
        ov.style.cssText = "position:fixed;inset:0;z-index:200030;background:#020814;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;padding:20px";
        ov.innerHTML = '<div style="max-width:440px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:24px;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)">' + html + "</div>";
        document.body.appendChild(ov);
        try {
          mount && mount();
        } catch (e) {
        }
        try {
          rearmAudit2();
        } catch (e) {
        }
      }, stopTab2 = function() {
        try {
          document.addEventListener("keydown", function(e) {
            if (e.key === "Tab" && ov) {
              e.preventDefault();
            }
          }, true);
        } catch (e) {
        }
      }, attIn2 = function(st) {
        if (!st || String(st.id) === "owner") return;
        var a = rd2("vetora_attendance_v1", []);
        a = Array.isArray(a) ? a : [];
        var open = null;
        for (var i = 0; i < a.length; i++) {
          if (a[i] && String(a[i].staffId) === String(st.id) && !a[i].outAt) {
            open = a[i];
            break;
          }
        }
        if (open) return;
        a.unshift({ id: "att-" + Date.now(), staffId: String(st.id || ""), staffName: String(st.name || ""), day: day2(), inAt: hhmm2(), inMs: Date.now(), outAt: "", outMs: 0, hours: null, closedBy: "" });
        wr2("vetora_attendance_v1", a);
      }, codeGate2 = function() {
        var names = (function() {
          try {
            return S.roster().map(function(x) {
              return x.name;
            }).join(" • ");
          } catch (e) {
            return "";
          }
        })();
        show2(
          '<div style="font-size:22px;font-weight:900;text-align:center">Vet<span style="color:#00A3FF">ora</span></div><h3 style="margin:14px 0 6px;font-size:17px;font-weight:900;text-align:center">مين اللي شغال دلوقتي؟</h3><p style="margin:0 0 14px;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">اكتب الكود بتاعك (٤ أرقام) — أو كلمة مرور الإدارة. مفيش بيع ولا مرتجع ولا حركة مخزن ولا عميل قبل كده.</p><input id="vm-code" inputmode="numeric" maxlength="16" placeholder="••••" autocomplete="off" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:24px;font-weight:900;letter-spacing:.6em;text-align:center;outline:none"><div id="vm-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div><button id="vm-go" style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer">دخول</button><div style="font-size:11px;color:#5b7ba6;margin-top:12px;line-height:1.8;text-align:center">الشغالين هنا: ' + (names || "مفيش حد ليه كود — المالك يظبط الأكواد من «الأطباء والجرومرز»") + "</div>",
          function() {
            var inp = document.getElementById("vm-code"), err = document.getElementById("vm-err"), go = document.getElementById("vm-go");
            function fail(m) {
              err.textContent = m;
            }
            function run() {
              var c = String(inp.value || "").replace(/[^0-9]/g, "").slice(0, 16);
              if (!c) {
                fail("اكتب الكود");
                return;
              }
              var st = null;
              if (c.length === 4) {
                try {
                  st = S.byCode(c);
                } catch (e) {
                  st = null;
                }
              }
              if (st) {
                try {
                  window.__vetoraRestoreHold = Date.now() + 12e4;
                } catch (e) {
                }
                try {
                  if (window.__vetoraRoles) window.__vetoraRoles.set(st.access || "employee");
                } catch (e) {
                }
                S.setSigned({ id: st.id, name: st.name, at: (/* @__PURE__ */ new Date()).toISOString() });
                attIn2(st);
                reload2();
                return;
              }
              var rec = pinRec2();
              if (!rec) {
                fail("الكود مش صح، أو الشخص ده مش شغال هنا");
                return;
              }
              go.disabled = true;
              P.verify(rec, c).then(function(ok) {
                go.disabled = false;
                if (!ok) {
                  fail("الكود مش صح، أو الشخص ده مش شغال هنا");
                  return;
                }
                try {
                  window.__vetoraRestoreHold = Date.now() + 12e4;
                } catch (e) {
                }
                var __own = String(window.__vetoraOwnerName || "").trim();
                if (!__own) {
                  try {
                    var __cp2 = JSON.parse(localStorage.getItem("vetora_clinic_profile_v5") || "null");
                    __own = __cp2 && String(__cp2.ownerName || "").trim();
                  } catch (e) {
                  }
                }
                try {
                  if (window.__vetoraRoles) window.__vetoraRoles.set("owner");
                } catch (e) {
                }
                S.setSigned({ id: "owner", name: __own || "المالك", at: (/* @__PURE__ */ new Date()).toISOString() });
                reload2();
              }, function() {
                go.disabled = false;
                fail("مش قادر أتحقق من كلمة المرور");
              });
            }
            go.onclick = run;
            inp.addEventListener("keydown", function(e) {
              if (e.key === "Enter") run();
            });
            inp.addEventListener("input", function() {
              inp.value = String(inp.value || "").replace(/[^0-9]/g, "").slice(0, 16);
              err.textContent = "";
            });
            try {
              inp.focus();
            } catch (e) {
            }
          }
        );
        stopTab2();
      }, verLabel2 = function() {
        var el = document.getElementById("vm-ver");
        if (!el) return;
        el.textContent = "نسخة " + APP_VER;
        try {
          if (window.caches && caches.keys) {
            caches.keys().then(function(ks) {
              try {
                el.textContent = "نسخة " + APP_VER + (ks && ks.length ? " · كاش: " + ks.join(", ") : " · مفيش كاش");
              } catch (e) {
              }
            }, function() {
            });
          }
        } catch (e) {
        }
      }, probeLines2 = function(off) {
        var out = "";
        try {
          var q = off.salesProbe ? off.salesProbe() : null;
          if (!q) return "";
          out += "<div style='color:#9ec5ff'>المفتاح: " + q.key + " · خام " + (q.rawLen ? Math.round(q.rawLen / 1024) + " كيلو (" + q.rawLen + " حرف)" : "مفيش") + "</div>";
          out += "<div style='color:#7fa6d6'>فك JSON: " + (q.parseOk ? "نجح" : "فشل — " + (q.parseErr || "")) + " · النوع: " + q.type + (q.arrLen != null ? " · عدد: " + q.arrLen : "") + (q.doubleEncoded ? " · نص جواه: " + q.innerType + (q.innerLen != null ? " " + q.innerLen : "") : "") + "</div>";
          if (q.firstKeys) out += "<div style='color:#7fa6d6'>أول سجل: " + (Array.isArray(q.firstKeys) ? q.firstKeys.join(",") : String(q.firstKeys)) + "</div>";
          if (q.payload) out += "<div style='color:#7fa6d6'>اللي بيتبعت: " + (q.payload.type || "?") + (q.payload.len != null ? " " + q.payload.len : "") + " · حجمه " + Math.round((q.pushBytes || 0) / 1024) + " كيلو</div>";
          var ks = (q.allKeys || []).slice(0, 4).map(function(x) {
            return String(x.k).replace("vetora_", "") + " " + x.kb + "ك";
          }).join(" · ");
          if (ks) out += "<div style='color:#7fa6d6'>مفاتيح المبيعات: " + ks + "</div>";
          if (!q.ok) out += "<div style='color:#fbbf24'>الشكل مش مفهوم — الضغط موقوف، مفيش أي لمس للفواتير</div>";
        } catch (e) {
        }
        return out;
      }, deepLines2 = function(off) {
        var out = "";
        try {
          var d = off.salesDeep ? off.salesDeep() : null;
          if (!d || !d.rawLen) return "";
          out += "<div style='color:#9ec5ff'>حفر: النوع " + d.type + (d.innerLen != null ? " · جوه النص: " + d.innerLen : "") + " · السجل الأول " + Math.round((d.recordRaw || 0) / 1024) + "ك · مجموع حقوله " + Math.round((d.recordFieldSum || 0) / 1024) + "ك</div>";
          (d.records || []).slice(0, 2).forEach(function(r, i) {
            var f = (r.fields || []).slice(0, 6).map(function(x) {
              return x.k + " " + Math.round(x.b / 1024) + "ك";
            }).join(" · ");
            out += "<div style='color:#7fa6d6'>سجل " + (i + 1) + ": " + f + "</div>";
            if (r.biggest) out += "<div style='color:#fbbf24'>أكبر حقل: " + r.biggest.path + " — " + r.biggest.type + " · " + Math.round(r.biggest.bytes / 1024) + " كيلو" + (r.biggest.preview ? " · بدايته: " + String(r.biggest.preview).slice(0, 24) : "") + "</div>";
          });
          (d.otherKeys || []).slice(0, 3).forEach(function(x) {
            out += "<div style='color:#fbbf24'>مفتاح تاني فيه فواتير: " + String(x.k).replace("vetora_", "") + " · " + x.count + " · " + x.kb + "ك</div>";
          });
        } catch (e) {
        }
        return out;
      }, moneyAuditLines2 = function(off) {
        var out = "";
        try {
          var a = off.shiftMoneyAuditState ? off.shiftMoneyAuditState() : null;
          if (!a || a.state === "idle") return "";
          if (a.state !== "ok") {
            out += "<div style='color:#fbbf24'>تدقيق الفلوس: " + (a.state === "no-safety-copy" ? "مفيش نسخة أمان في IndexedDB" : a.state) + "</div>";
            return out;
          }
          out += "<div style='color:#9ec5ff'>تدقيق الفلوس: " + a.original + " سجل أصلي · " + a.present + " موجود · " + a.missing.length + " ناقص · " + a.diffs.length + " فرق</div>";
          (a.missing || []).slice(0, 6).forEach(function(m) {
            out += "<div style='color:#fb7185'>ناقص: " + (m.id || "?") + " · " + (m.date || "?") + " · فتح " + (m.openingCash == null ? "?" : m.openingCash) + " · فعلي " + (m.actualCash == null ? "?" : m.actualCash) + " · متوقع " + (m.expectedCash == null ? "?" : m.expectedCash) + "</div>";
          });
          (a.diffs || []).slice(0, 6).forEach(function(x) {
            out += "<div style='color:#fbbf24'>فرق: " + (x.id || "?") + " · " + x.field + " كان " + x.was + " بقى " + x.now + "</div>";
          });
          out += "<div style='color:#9ec5ff'>فريد في الأصل: " + a.original + " · موجود دلوقتي: " + a.present + " · مكرر في الحالي: " + (a.duplicatedNow || 0) + "</div>";
          out += "<div style='color:#9ec5ff'>الإجمالي: قبل " + ((a.totalBefore || 0) / 100).toLocaleString("en-US") + " · بعد " + ((a.totalAfter || 0) / 100).toLocaleString("en-US") + "</div>";
          (a.chainExplained || []).slice(0, 5).forEach(function(x) {
            out += "<div style='color:#86efac'>سلسلة مشروحة: قفلت " + x.fromCash + " · سحب " + x.withdrawn + " · فتح " + x.toOpening + " (" + (x.fromDate || "?") + " → " + (x.toDate || "?") + ")</div>";
          });
          if (a.chainBreaks && a.chainBreaks.length) {
            a.chainBreaks.slice(0, 5).forEach(function(x) {
              out += "<div style='color:#fbbf24'>كسر في السلسلة: " + (x.fromId || "?") + " فعلي " + x.fromCash + " ≠ " + (x.toId || "?") + " فتح " + x.toOpening + "</div>";
            });
          } else out += "<div style='color:#86efac'>سلسلة الرصيد: متصلة (" + (a.chainChecked || 0) + " وصلة)</div>";
          out += "<div style='color:#7fa6d6'>الأصل " + Math.round((a.safetyBytes || 0) / 1024) + " كيلو · الحالي " + Math.round((a.currentBytes || 0) / 1024) + " كيلو</div>";
          if (a.prev) {
            var pv = a.prev;
            out += "<div style='color:#c4b5fd'>النسخة السابقة: " + pv.original + " سجل · ناقص " + pv.missing.length + " · فرق " + pv.diffs.length + " · إجمالي قبل " + ((pv.totalBefore || 0) / 100).toLocaleString("en-US") + " · بعد " + ((pv.totalAfter || 0) / 100).toLocaleString("en-US") + "</div>";
            (pv.missing || []).slice(0, 4).forEach(function(m) {
              out += "<div style='color:#fb7185'>سابق ناقص: " + (m.id || "?") + " · " + (m.date || "?") + " · فتح " + (m.openingCash == null ? "?" : m.openingCash) + " · فعلي " + (m.actualCash == null ? "?" : m.actualCash) + "</div>";
            });
            (pv.diffs || []).slice(0, 4).forEach(function(x) {
              out += "<div style='color:#fbbf24'>سابق فرق: " + (x.id || "?") + " · " + x.field + " كان " + x.was + " بقى " + x.now + "</div>";
            });
          }
        } catch (e) {
        }
        return out;
      }, shiftLines2 = function(off) {
        var out = "";
        try {
          var d = off.shiftDrill ? off.shiftDrill() : null;
          if (!d || !d.rawLen) return "";
          out += "<div style='color:#9ec5ff'>الوردية: النوع " + d.type + " · خام " + Math.round(d.rawLen / 1024) + " كيلو (" + d.rawLen + " حرف)</div>";
          var t = (d.top || []).slice(0, 5).map(function(x) {
            return x.k + " " + Math.round(x.b / 1024) + "ك";
          }).join(" · ");
          if (t) out += "<div style='color:#7fa6d6'>حقولها: " + t + "</div>";
          if (d.biggest) out += "<div style='color:#fbbf24'>أكبر حقل: " + d.biggest.path + " — " + d.biggest.type + " · " + Math.round(d.biggest.bytes / 1024) + " كيلو</div>";
          var h = d.history;
          if (h) {
            out += "<div style='color:#9ec5ff'>history: " + h.count + " سجل · مفتاح id في " + h.idLike + " · فريد " + h.unique + " · مكرر " + h.duplicates + "</div>";
            out += "<div style='color:#7fa6d6'>حجمه " + h.kbAll + "ك · بعد إزالة المكرر " + h.kbUniq + "ك (توفير " + h.savedKB + "ك)</div>";
            out += "<div style='color:#7fa6d6'>جواه مصفوفات " + h.nestedArrays + " · كائنات " + h.nestedObjects + " · أكبر سجل " + h.biggestEntryKB + "ك" + (h.biggestEntryField ? " · أكبر حقل جواه " + h.biggestEntryField.k + " " + h.biggestEntryField.kb + "ك" : "") + "</div>";
            if (h.biggestEntryDeep) out += "<div style='color:#fbbf24'>جوه أكبر سجل: " + h.biggestEntryDeep.path + " — " + h.biggestEntryDeep.type + " · " + Math.round(h.biggestEntryDeep.bytes / 1024) + " كيلو</div>";
            out += "<div style='color:#7fa6d6'>أول: " + (h.first && (h.first.id || h.first.date) || "?") + " · آخر: " + (h.last && (h.last.id || h.last.date) || "?") + "</div>";
          }
          var rp = off.shiftRepairState ? off.shiftRepairState() : null;
          if (rp && rp.state === "done") out += "<div style='color:#86efac'>تصليح الوردية: " + rp.before + " سجل → " + rp.after + " فريد · " + rp.beforeKB + " كيلو → " + rp.afterKB + " كيلو · نسخة أمان: متطابقة</div>";
          else if (rp && rp.state === "restored") out += "<div style='color:#fb7185'>تصليح الوردية فشل — الاسترجاع: تم (" + rp.beforeKB + " كيلو زي ما هو)</div>";
          else if (rp && rp.state === "no-safe-copy") out += "<div style='color:#fbbf24'>تصليح الوردية موقوف: مفيش نسخة أمان متحققة</div>";
          else if (rp && rp.state === "aborted-money") out += "<div style='color:#fb7185'>تصليح الوردية موقوف: حقل فلوس اختلف (" + (rp.at && (rp.at.id || rp.at.date) || "?") + ")</div>";
          else if (rp && rp.state === "flat") out += "<div style='color:#7fa6d6'>الوردية مسطحة أصلًا (" + rp.records + " سجل)</div>";
          var s2 = off.shiftSafetyState ? off.shiftSafetyState() : null;
          if (s2 && s2.state === "ok") out += "<div style='color:#86efac'>نسخة أمان: متطابقة (" + s2.kb + " كيلو)</div>";
          else if (s2 && s2.state !== "idle") out += "<div style='color:#fb7185'>نسخة أمان: " + (s2.state || "?") + (s2.why ? " — " + s2.why : "") + (s2.got != null ? " — متقرأ " + s2.got : "") + "</div>";
        } catch (e) {
        }
        return out;
      }, salvageLines2 = function(off) {
        var out = "";
        try {
          var q = off.salesSalvage ? off.salesSalvage() : null;
          if (!q || !q.rawLen) return "";
          if (q.parseOk) {
            out += "<div style='color:#86efac'>إنقاذ: القيمة بتتفك عادي (" + q.type + (q.arrLen != null ? " · " + q.arrLen : "") + (q.innerType ? " · جوه النص: " + q.innerType + (q.innerLen != null ? " " + q.innerLen : "") : "") + ")</div>";
            return out;
          }
          out += "<div style='color:#fbbf24'>إنقاذ: القيمة مش JSON سليم (" + (q.parseErr || "") + ") · خام " + Math.round(q.rawLen / 1024) + " كيلو</div>";
          out += "<div style='color:#7fa6d6'>سجلات كاملة اتلقطت: " + q.recovered + " · أول: " + (q.firstId || "?") + " " + (q.firstDate || "") + " · آخر: " + (q.lastId || "?") + " " + (q.lastDate || "") + "</div>";
          out += "<div style='color:#7fa6d6'>بايتات بعد آخر سجل: " + Math.round((q.tailBytes || 0) / 1024) + " كيلو · أول '[' عند " + q.firstAt + " · المسح " + (q.scanMs || 0) + " مللي</div>";
        } catch (e) {
        }
        return out;
      }, salesLines2 = function(off) {
        var out = "";
        try {
          var a = off.salesAudit ? off.salesAudit() : null;
          if (!a) return "";
          out += "<div style='color:#9ec5ff'>فواتير: " + a.invoices + " · " + a.KB + " كيلو · " + a.avgBytes + " بايت/فاتورة · " + a.lines + " سطر</div>";
          var t = (a.top || []).slice(0, 4).map(function(x) {
            return x.f + " " + x.kb + "ك";
          }).join(" · ");
          if (t) out += "<div style='color:#7fa6d6'>أكبر الحقول: " + t + "</div>";
          out += "<div style='color:#7fa6d6'>مشتق في السطور: " + (a.derivableKB || 0) + " كيلو · ids مكررة: " + a.duplicateIds + " · شكل اختبار: " + a.testLike + "</div>";
          if (a.shape === "c2") out += "<div style='color:#86efac'>الفواتير مضغوطة (c2)" + (a.mig && a.mig.afterKB ? " — " + a.mig.beforeKB + " → " + a.mig.afterKB + " كيلو" : "") + "</div>";
          else if (a.mig) out += "<div style='color:#fbbf24'>الضغط: " + (a.mig.state || "?") + (a.mig.cloudWhy ? " — سحابة: " + a.mig.cloudWhy : "") + (a.mig.localWhy ? " — جهاز: " + a.mig.localWhy : "") + "</div>";
          if (a.pendingCloud) out += "<div style='color:#fbbf24'>نسخة سحابية مؤجلة — بتتعاد كل إقلاع</div>";
          if (a.mig && a.mig.downloadRequested) out += "<div style='color:#7fa6d6'>ملف أمان قبل الضغط: اتطلب</div>";
          try {
            var w = off.salesWindow ? off.salesWindow(90) : null;
            if (w && w.invoices) out += "<div style='color:#7fa6d6'>نافذة ٩٠ يوم: " + w.keep + " فاتورة تفضل (" + w.keepKB + "ك) · " + w.move + " للتنقل (" + w.moveKB + "ك)</div>";
          } catch (e) {
          }
        } catch (e) {
        }
        return out;
      }, stLines2 = function(off) {
        var out = "";
        try {
          var r = off.storage ? off.storage() : null;
          if (!r) return "";
          var top = (r.top || []).slice(0, 5).map(function(x) {
            return String(x.k).replace("vetora_", "") + " " + x.kb + "ك";
          }).join(" · ");
          out += "<div style='color:#9ec5ff'>تخزين " + r.totalKB + " كيلو · بيتبعت: " + Math.round((r.payloadBytes || 0) / 1024) + " كيلو</div>";
          out += "<div style='color:#7fa6d6'>أكبر المفاتيح: " + (top || "—") + "</div>";
          out += "<div style='color:#7fa6d6'>نسخ محفوظة: " + (r.backups ? r.backups.count : "?") + " · منها بجسم: " + (r.backups ? r.backups.withBody : "?") + " (" + (r.backups ? r.backups.bodyKB : "?") + " كيلو)</div>";
          if (r.quotaHits) out += "<div style='color:#fbbf24'>امتلاء التخزين: اتحاول " + r.quotaHits + " مرة</div>";
          if (r.lastPrune) out += "<div style='color:#86efac'>آخر تفضية: قبل " + r.lastPrune.beforeKB + " → بعد " + r.lastPrune.afterKB + " كيلو · نسخ اتقصّت " + r.lastPrune.backupsPruned + " · سجل " + r.lastPrune.auditTrimmed + (r.lastPrune.backupsKeptWithBody ? " · نسخ بجسم اتسابت " + r.lastPrune.backupsKeptWithBody : "") + "</div>";
        } catch (e) {
        }
        return out;
      }, auditStateNow2 = function() {
        try {
          var off = window.__vetoraOffline || {};
          return off.shiftMoneyAuditState ? off.shiftMoneyAuditState() : null;
        } catch (e) {
          return null;
        }
      }, paintAuditResult2 = function() {
        try {
          var off = window.__vetoraOffline || {};
          var st = auditStateNow2();
          if (!st || st.state === "idle") return false;
          var html = moneyAuditLines2(off);
          if (!html) return false;
          __auditSeen = st;
          var box = document.getElementById("vm-vitals");
          if (box) {
            if (box.innerText && box.innerText.indexOf("تدقيق الفلوس") >= 0) {
              __auditPainted = true;
            } else if (!box.getAttribute("data-audit")) {
              box.setAttribute("data-audit", "1");
              var d = document.createElement("div");
              d.style.cssText = "margin-top:6px;padding-top:6px;border-top:1px solid rgba(30,73,138,.6)";
              d.innerHTML = html;
              box.appendChild(d);
              __auditPainted = true;
            }
          }
          var panel = document.getElementById("vm-money");
          if (panel) {
            panel.innerHTML = html;
            __auditPainted = true;
          }
          return __auditPainted;
        } catch (e) {
          return false;
        }
      }, watchAudit2 = function() {
        var gen = __auditGen;
        (function step() {
          try {
            if (gen !== __auditGen) return;
            if (paintAuditResult2()) return;
            if (__auditTries++ > 60) return;
            setTimeout(step, 500);
          } catch (e) {
          }
        })();
      }, rearmAudit2 = function() {
        try {
          __auditGen++;
          __auditPainted = false;
          __auditTries = 0;
          var b = document.getElementById("vm-vitals");
          if (b) b.removeAttribute("data-audit");
          watchAudit2();
        } catch (e) {
        }
      }, __stNow2 = function() {
        try {
          return window.performance && performance.now ? performance.now() : Date.now();
        } catch (e) {
          return Date.now();
        }
      }, __stFetch2 = function(url, opt, ms) {
        return new Promise(function(res, rej) {
          var done = false, ctrl = null, t = null;
          try {
            if (window.AbortController) {
              ctrl = new AbortController();
              opt = Object.assign({}, opt || {}, { signal: ctrl.signal });
            }
          } catch (e) {
          }
          t = setTimeout(function() {
            if (done) return;
            done = true;
            try {
              if (ctrl) ctrl.abort();
            } catch (e) {
            }
            ;
            var er = new Error("مهلة " + ms + " مللي");
            er.name = "TimeoutError";
            rej(er);
          }, ms);
          Promise.resolve().then(function() {
            return fetch(url, opt);
          }).then(function(r) {
            if (done) return;
            done = true;
            clearTimeout(t);
            res(r);
          }, function(e) {
            if (done) return;
            done = true;
            clearTimeout(t);
            rej(e);
          });
        });
      }, syncTestLines2 = function(off) {
        setTimeout(function() {
          try {
            __stRun(off);
          } catch (e) {
          }
        }, 80);
        if (__stHtml && Date.now() - __stAt < 3e4) return '<div id="vm-synctest" style="margin-top:6px;padding:6px;border:1px dashed rgba(30,73,138,.6);border-radius:8px;text-align:right;direction:rtl">' + __stHtml + "</div>";
        return '<div id="vm-synctest" style="margin-top:6px;padding:6px;border:1px dashed rgba(30,73,138,.6);border-radius:8px;color:#9ec5ff;text-align:right;direction:rtl">اختبار المزامنة الذاتي بيشتغل دلوقتي…</div>';
      }, vitals2 = function() {
        var box = document.getElementById("vm-vitals");
        if (!box) return;
        var rd3 = function(k, d) {
          try {
            var v = JSON.parse(localStorage.getItem(k) || "null");
            return v == null ? d : v;
          } catch (e) {
            return d;
          }
        };
        var fmt = function(s) {
          if (!s) return "مفيش";
          return (s.isOpen ? "مفتوحة" : "مقفولة") + " · " + String(s.date || "?") + " · كاش " + (s.openingCash == null ? "?" : s.openingCash);
        };
        var paint = function(row) {
          try {
            var dev = rd3("vetora_shift_v5", null), cl = row && row.payload && row.payload.shift, mg = window.__vetoraShiftMerge || null;
            var off = window.__vetoraOffline || {}, st = "", er = "";
            try {
              st = String(off.state && off.state() || "?");
            } catch (e) {
            }
            try {
              er = String(off.lastError && off.lastError() || "");
            } catch (e) {
            }
            var used = "", wrOk = "";
            try {
              var n = 0;
              for (var i = 0; i < localStorage.length; i++) {
                var k2 = localStorage.key(i);
                n += String(k2).length + String(localStorage.getItem(k2) || "").length;
              }
              used = Math.round(n / 1024) + " كيلو";
            } catch (e) {
              used = "?";
            }
            try {
              wrOk = window.__vetoraShiftWriteOk === false ? "فشلت" : window.__vetoraShiftWriteOk === true ? "نجحت" : "—";
            } catch (e) {
            }
            var urlTxt = "?", urlBad = false, savedTxt = "لأ", tokTxt = "لأ";
            try {
              var eff = off.cloud ? off.cloud() : { url: "?" }, def = off.defaults ? off.defaults() : { url: "" };
              urlTxt = String(eff && eff.url || "?");
              urlBad = !!(def && def.url && urlTxt !== String(def.url).replace(/\/+$/, ""));
              var raw = null;
              try {
                raw = JSON.parse(localStorage.getItem("vetora_cloud_cfg_v5") || "null");
              } catch (e) {
              }
              savedTxt = raw && raw.url ? "أيوه — " + String(raw.url) : "لأ";
              var ss = null;
              try {
                ss = JSON.parse(localStorage.getItem("vetora_auth_session_v1") || "null");
              } catch (e) {
              }
              tokTxt = ss && (ss.access_token || ss.refresh_token) ? "أيوه" : "لأ";
            } catch (e) {
            }
            try {
              var rz = document.getElementById("vm-creset");
              if (rz) rz.style.display = urlBad ? "block" : "none";
            } catch (e) {
            }
            box.innerHTML = "<div" + (urlBad ? ' style="color:#fb7185"' : "") + ">الرابط: " + urlTxt + "</div><div>إعداد محفوظ: " + savedTxt + " · جلسة: " + tokTxt + "</div><div>جهازك: " + fmt(dev) + "</div><div>السحابة: " + fmt(cl) + "</div><div>الصف: " + (row ? "version " + String(row.version == null ? "?" : row.version) + " · " + String(row.updated_at || "?") : "مفيش صف") + "</div><div>الدمج: " + (mg ? String(mg.why || "?") : "ما اشتغلش") + "</div><div>المزامنة دلوقتي: " + st + "</div><div>آخر نتيجة حقيقية: " + (er ? String(er).slice(0, 110) : "مفيش فشل مسجّل") + "</div>" + (function() {
              try {
                var ni = off && off.netInfo ? off.netInfo() : null;
                if (ni && ni.waitMs > 200) return "<div style='color:#94B8E8'>إعادة محاولة بعد " + Math.ceil(ni.waitMs / 1e3) + " ثانية</div>";
              } catch (e) {
              }
              return "";
            })() + "<div>التخزين: " + used + " · كتابة الوردية: " + wrOk + "</div>" + stLines2(off) + salesLines2(off) + probeLines2(off) + deepLines2(off) + salvageLines2(off) + shiftLines2(off) + moneyAuditLines2(off);
          } catch (e) {
          }
        };
        paint(null);
        try {
          var off2 = window.__vetoraOffline;
          if (off2 && off2.readRemote) {
            off2.readRemote().then(function(r) {
              paint(r);
            }, function() {
              paint(null);
            });
          }
        } catch (e) {
        }
      }, cashGate2 = function(stale) {
        var who = null;
        try {
          who = S.who();
        } catch (e) {
          who = null;
        }
        var title = stale ? "تقفيل وردية " + stale.date : "رصيد بداية اليوم";
        var sub = stale ? "الوردية اللي فتحت من يوم " + stale.date + " لسه مفتوحة. اكتب الكاش اللي عدّه عشان تتقفل، وبعدها نفتح يوم جديد." : "اكتب الكاش اللي في الدرج دلوقتي. مفيش بيع قبل ما الوردية تفتح.";
        show2(
          '<h3 style="margin:4px 0 6px;font-size:17px;font-weight:900;text-align:center">' + title + '</h3><p style="margin:0 0 14px;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">' + sub + '</p><div style="font-size:12px;color:#7CC7FF;text-align:center;margin-bottom:10px">الشغال: ' + (who && who.name || "—") + '</div><input id="vm-cash" type="number" min="0" step="0.01" placeholder="الكاش في الدرج" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:20px;font-weight:900;text-align:center;outline:none">' + (stale ? '<div style="margin-top:10px;font-size:11px;color:#94B8E8;text-align:right">سحب نقدية من الدرج (اختياري)</div><input id="vm-wd" type="number" min="0" step="0.01" placeholder="المبلغ اللي خرج من الدرج" style="width:100%;box-sizing:border-box;padding:11px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:16px;font-weight:800;text-align:center;outline:none;margin-top:4px"><input id="vm-wdnote" type="text" maxlength="60" placeholder="ملاحظة (اختياري)" style="width:100%;box-sizing:border-box;padding:9px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:12px;font-weight:700;text-align:right;outline:none;margin-top:6px">' : "") + '<div id="vm-cerr" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div><button id="vm-cgo" style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer">' + (stale ? "اقفل وافتح يوم جديد" : "فتح الوردية") + '</button><button id="vm-cout" style="width:100%;margin-top:8px;padding:10px;border-radius:12px;border:1px solid #1E498A;background:#0A224A;color:#94B8E8;font-weight:800;font-size:12px;cursor:pointer">تسجيل خروج</button><button id="vm-cdiag" style="width:100%;margin-top:8px;padding:8px;border-radius:12px;border:1px dashed #1E498A;background:transparent;color:#7CC7FF;font-weight:800;font-size:11px;cursor:pointer">تشخيص</button><button id="vm-cforce" style="width:100%;margin-top:8px;padding:8px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font-weight:800;font-size:11px;cursor:pointer">تحديث البرنامج</button>' + (stale ? '<button id="vm-ctest" style="width:100%;margin-top:8px;padding:8px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#7CC7FF;font-weight:800;font-size:11px;cursor:pointer">اختبار الاتصال بالسحابة</button><button id="vm-cprune" style="width:100%;margin-top:8px;padding:8px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#7CC7FF;font-weight:800;font-size:11px;cursor:pointer">تفضية المساحة الزايدة</button><button id="vm-creset" style="width:100%;margin-top:8px;padding:8px;border-radius:12px;border:1px dashed #7f1d1d;background:transparent;color:#fb7185;font-weight:800;font-size:11px;cursor:pointer;display:none">إرجاع رابط السحابة الافتراضي</button><div id="vm-cnet" style="margin-top:8px;padding:8px;border-radius:10px;background:rgba(10,34,74,.6);border:1px solid rgba(30,73,138,.6);font:700 10px/1.7 ui-monospace,monospace;color:#7CC7FF;text-align:right;direction:rtl;display:none"></div><div id="vm-vitals" style="margin-top:10px;padding:8px;border-radius:10px;background:rgba(10,34,74,.6);border:1px solid rgba(30,73,138,.6);font:700 10px/1.8 ui-monospace,monospace;color:#7fa6d6;text-align:right;direction:rtl"></div>' : "") + '<div id="vm-ver" style="margin-top:8px;font:700 10px/1.6 system-ui;color:#5b7ba6;text-align:center">نسخة ' + APP_VER + "</div>",
          function() {
            var inp = document.getElementById("vm-cash"), err = document.getElementById("vm-cerr"), go = document.getElementById("vm-cgo"), out = document.getElementById("vm-cout");
            out.onclick = function() {
              try {
                S.setSigned(null);
              } catch (e) {
              }
              ;
              reload2();
            };
            var dg = document.getElementById("vm-cdiag");
            if (dg) dg.onclick = function() {
              try {
                (window.__vetoraShiftDiag || diagPanel2)();
              } catch (e) {
              }
            };
            var cf = document.getElementById("vm-cforce");
            if (cf) cf.onclick = function() {
              cf.disabled = true;
              cf.textContent = "بيحدّث…";
              var go2 = function() {
                try {
                  location.replace(location.pathname + "?v=" + Date.now());
                } catch (e) {
                  try {
                    location.reload();
                  } catch (e2) {
                  }
                }
              };
              var jobs = [];
              try {
                if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
                  jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs) {
                    return Promise.all(rs.map(function(r) {
                      return r.unregister().catch(function() {
                      });
                    }));
                  }).catch(function() {
                  }));
                }
              } catch (e) {
              }
              try {
                if (window.caches && caches.keys) {
                  jobs.push(caches.keys().then(function(ks) {
                    return Promise.all(ks.map(function(k) {
                      return caches.delete(k).catch(function() {
                      });
                    }));
                  }).catch(function() {
                  }));
                }
              } catch (e) {
              }
              Promise.all(jobs).then(go2, go2);
            };
            var ctest = document.getElementById("vm-ctest");
            if (ctest) ctest.onclick = function() {
              var box = document.getElementById("vm-cnet");
              var put = function(t) {
                try {
                  if (!box) return;
                  box.style.display = "block";
                  var d = document.createElement("div");
                  d.textContent = t;
                  box.insertBefore(d, box.firstChild);
                } catch (e) {
                }
              };
              var off5 = window.__vetoraOffline || {}, cfg = { url: "?", key: "" };
              try {
                cfg = off5.cloud ? off5.cloud() : cfg;
              } catch (e) {
              }
              var base = String(cfg.url || "").replace(/\/+$/, ""), hdr = { "apikey": String(cfg.key || "") };
              var show3 = function(tag, u) {
                var rf = null;
                try {
                  rf = off5 && off5.rawFetch || null;
                } catch (e) {
                  rf = null;
                }
                if (!rf) {
                  put(tag + ": مفيش دالة اتصال مباشرة — حدّث البرنامج");
                  return;
                }
                var done = false, ctrl = null, to = null, t0 = Date.now();
                var finish = function(t) {
                  if (done) return;
                  done = true;
                  try {
                    clearTimeout(to);
                  } catch (e) {
                  }
                  ;
                  put(tag + ": " + t);
                };
                try {
                  if (window.AbortController) {
                    ctrl = new AbortController();
                  }
                } catch (e) {
                }
                to = setTimeout(function() {
                  try {
                    if (ctrl) ctrl.abort();
                  } catch (e) {
                  }
                  ;
                  finish("مهلة ١٠ ثانية: السحابة ما ردّتش");
                }, 1e4);
                var opt = { headers: hdr, cache: "no-store" };
                if (ctrl) opt.signal = ctrl.signal;
                Promise.resolve().then(function() {
                  return rf(u, opt);
                }).then(function(r) {
                  finish("HTTP " + r.status + " · " + (Date.now() - t0) + " مللي");
                }, function(e) {
                  var nm = String(e && e.name || "Error"), ms = String(e && e.message || e);
                  if (nm === "AbortError") finish("مهلة ١٠ ثانية: السحابة ما ردّتش");
                  else finish("فشل الاتصال (" + nm + ")" + (ms ? " — " + ms.slice(0, 80) : ""));
                });
              };
              put("اختبار الاتصال…");
              show3("health", base + "/auth/v1/health");
              show3("state", base + "/rest/v1/vetora_state?select=*&limit=1");
            };
            var cpr = document.getElementById("vm-cprune");
            if (cpr) cpr.onclick = function() {
              cpr.disabled = true;
              cpr.textContent = "بيفضّي…";
              var r = {};
              try {
                r = window.__vetoraOffline && window.__vetoraOffline.prune ? window.__vetoraOffline.prune() : {};
              } catch (e) {
              }
              cpr.disabled = false;
              cpr.textContent = "تفضية المساحة الزايدة";
              try {
                vitals2();
              } catch (e) {
              }
              try {
                var box = document.getElementById("vm-vitals");
                if (box && r && r.beforeKB != null) {
                  var d = document.createElement("div");
                  d.style.color = "#86efac";
                  d.textContent = "اتفضّى: " + r.freedKB + " كيلو (نسخ " + r.backupsPruned + ")";
                  box.insertBefore(d, box.firstChild);
                }
              } catch (e) {
              }
            };
            var creset = document.getElementById("vm-creset");
            if (creset) creset.onclick = function() {
              try {
                localStorage.removeItem("vetora_cloud_cfg_v5");
              } catch (e) {
              }
              try {
                location.replace(location.pathname + "?v=" + Date.now());
              } catch (e) {
                try {
                  location.reload();
                } catch (e2) {
                }
              }
            };
            verLabel2();
            if (stale) vitals2();
            try {
              watchAudit2();
            } catch (e) {
            }
            function run() {
              var __ro = false;
              try {
                __ro = !!window.__vetoraReadonly;
              } catch (e) {
              }
              if (__ro) {
                err.textContent = "الجهاز ده للعرض بس — التقفيل وفتح يوم جديد بيتعملوا من جهاز العيادة";
                return;
              }
              var v = Number(inp.value);
              if (!isFinite(v) || v < 0) {
                err.textContent = "اكتب رقم صحيح";
                return;
              }
              if (!stale && v === 0 && !window.__vmZeroOk) {
                err.innerHTML = 'الدرج فاضي فعلاً؟ <button id="vm-zero-ok" style="margin-right:6px;padding:6px 10px;border-radius:9px;border:0;background:#0077FF;color:#fff;font:800 12px system-ui;cursor:pointer">أيوه، افتح الوردية</button>';
                var zb = document.getElementById("vm-zero-ok");
                if (zb) zb.onclick = function() {
                  window.__vmZeroOk = true;
                  try {
                    run();
                  } catch (e) {
                  }
                };
                return;
              }
              window.__vmZeroOk = false;
              var sh = rd2("vetora_shift_v5", {}) || {};
              var hist = Array.isArray(sh.history) ? sh.history.slice() : [];
              hist = hist.map(function(e) {
                if (e && typeof e === "object" && e.history !== void 0) {
                  var c = {};
                  for (var kk in e) {
                    if (Object.prototype.hasOwnProperty.call(e, kk) && kk !== "history") c[kk] = e[kk];
                  }
                  return c;
                }
                return e;
              });
              if (stale) {
                var closed = {};
                for (var k in stale) {
                  if (Object.prototype.hasOwnProperty.call(stale, k)) closed[k] = stale[k];
                }
                try {
                  delete closed.history;
                } catch (e) {
                }
                var __SW = window.__vetoraShiftWin || null;
                var __gTs = function(r) {
                  if (!r) return NaN;
                  if (r.ts != null && isFinite(Number(r.ts))) return Number(r.ts);
                  var m = /(\d{13})/.exec(String(r.id || ""));
                  return m ? Number(m[1]) : NaN;
                };
                var __gPays = function(x) {
                  if (!x) return [];
                  if (Array.isArray(x.payments) && x.payments.length) return x.payments.map(function(q) {
                    return { m: String(q && q.method || "كاش"), a: Number(q && q.amount || 0) };
                  }).filter(function(q) {
                    return q.a > 0;
                  });
                  var mm = String(x.paymentMethod || "كاش"), aa = Number(x.paid || 0);
                  return aa > 0 ? [{ m: mm, a: aa }] : [];
                };
                var __gWin = function(r) {
                  if (__SW) return __SW.inWin(r, stale, day2());
                  var ms = __gTs(r), from = Number(stale.openedAtMs || 0) || __gTs({ date: stale.date });
                  if (isFinite(ms)) return from > 0 ? ms >= from : true;
                  return String(r && r.date || "") >= String(stale.date || "");
                };
                var __gRd = function(k2) {
                  try {
                    var v2 = JSON.parse(localStorage.getItem(k2) || "[]");
                    return Array.isArray(v2) ? v2 : [];
                  } catch (e) {
                    return [];
                  }
                };
                var __cs = 0, __vs = 0, __is = 0, __de = 0, __sc = 0;
                __gRd("vetora_sales_v5").forEach(function(x) {
                  if (!x || x.status === "مرتجع" || !__gWin(x)) return;
                  __gPays(x).forEach(function(q) {
                    if (q.m === "كاش") __cs += q.a;
                    else if (q.m === "فيزا") __vs += q.a;
                    else if (q.m === "إنستاباي") __is += q.a;
                  });
                });
                __gRd("vetora_expenses_v5").forEach(function(x) {
                  if (x && x.source === "درج الكاش" && __gWin(x)) __de += Number(x.amount || 0);
                });
                __gRd("vetora_payables_v5").forEach(function(x) {
                  (x && x.payments || []).forEach(function(q) {
                    if (q && q.source === "درج الكاش" && __gWin(q)) __sc += Number(q.amount || 0);
                  });
                });
                var __rf = __SW ? __SW.refunds(stale, day2()) : null;
                var __refundCash = Number(stale.refundsCash || 0);
                var __refundShown = __rf ? Number(__rf.cash || 0) : __refundCash;
                var __ref = __rf ? [] : __gRd("vetora_movements_v1").filter(function(m) {
                  return m && m.type === "refund" && __gWin(m);
                });
                var __exp = Number((Number(stale.openingCash || 0) + __cs + Number(stale.debtCollectionsCash || 0) - __de - __sc - __refundCash).toFixed(2));
                closed.isOpen = false;
                closed.closedAt = hhmm2();
                closed.closedAtMs = Date.now();
                closed.actualCash = v;
                closed.closedBy = "gate";
                var __wdEl = document.getElementById("vm-wd"), __wdNEl = document.getElementById("vm-wdnote");
                var __wd = __wdEl ? Number(__wdEl.value) : NaN;
                if (isFinite(__wd) && __wd > 0) {
                  closed.cashWithdrawn = Number(__wd.toFixed(2));
                  var __wn = __wdNEl ? String(__wdNEl.value || "").trim() : "";
                  if (__wn) closed.cashWithdrawnNote = __wn.slice(0, 60);
                }
                closed.expectedCash = __exp;
                closed.diff = Number((Number(v) - __exp).toFixed(2));
                closed.cashSales = Number(__cs.toFixed(2));
                closed.visaTotal = Number(__vs.toFixed(2));
                closed.instapayTotal = Number(__is.toFixed(2));
                closed.expensesTotal = Number(__de.toFixed(2));
                closed.supplierCash = Number(__sc.toFixed(2));
                closed.debtCollections = Number(Number(stale.debtCollectionsCash || 0).toFixed(2));
                closed.refunds = __refundShown;
                closed.refundCount = __rf ? Number(__rf.count || 0) : __ref.length;
                closed.refundTotal = __rf ? Number(__rf.total || 0) : Number(__ref.reduce(function(n, m) {
                  return n + Number(m.amount || 0);
                }, 0).toFixed(2));
                closed.refundList = __rf ? __rf.list : __ref.map(function(m) {
                  return { num: String(m.refLabel || m.refId || ""), amount: Number(m.amount || 0), method: String(m.method || ""), time: String(m.time || "") };
                });
                hist.unshift(closed);
              }
              var nm = who && who.name || "";
              var nxt = { isOpen: true, date: day2(), openedAt: hhmm2(), openedAtMs: Date.now(), openingCash: v, openingCashDiff: 0, openingCashReason: "", debtCollectionsCash: 0, refundsCash: 0, staffName: nm, staffId: who && who.id || "", history: hist };
              try {
                window.__vetoraRestoreHold = Date.now() + 12e4;
              } catch (e) {
              }
              var __wrote = wr2("vetora_shift_v5", nxt);
              try {
                window.__vetoraShiftWriteOk = __wrote;
              } catch (e) {
              }
              if (!__wrote) {
                try {
                  window.__vetoraRestoreHold = 0;
                } catch (e) {
                }
                say("مش قادر أحفظ التقفيل على الجهاز — التخزين مليان أو مقفول. فضّي مساحة وجرّب تاني (البيانات القديمة زي ما هي).", true);
                return;
              }
              try {
                var __mkAud = function(t, tg, d, sev) {
                  return { id: "aud-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6), date: day2(), time: hhmm2(), ts: Date.now(), actionType: t, target: tg, details: d, severity: sev, by: nm };
                };
                var __newAud = [];
                if (stale && hist[0]) {
                  var __cl = hist[0];
                  __newAud.push(__mkAud("تقفيل وردية (بداية يوم جديد)", "درج الكاش", "المتوقع: " + String(__cl.expectedCash) + " | الفعلي: " + String(__cl.actualCash) + " | الفرق: " + (Number(__cl.diff) >= 0 ? "+" : "") + String(__cl.diff), Number(__cl.diff) < 0 ? "danger" : "warning"));
                }
                __newAud.push(__mkAud("فتح وردية (بداية اليوم)", "درج الكاش", "تم فتح اليوم برصيد افتتاحي " + String(v) + " — الموظف: " + nm, "info"));
                var __oldAud = [];
                try {
                  __oldAud = JSON.parse(localStorage.getItem("vetora_audit_log_v5") || "[]") || [];
                } catch (e) {
                  __oldAud = [];
                }
                wr2("vetora_audit_log_v5", __newAud.concat(__oldAud).slice(0, 2e3));
              } catch (e) {
              }
              var off = null;
              try {
                off = window.__vetoraOffline;
              } catch (e) {
                off = null;
              }
              var say = function(msg, bad) {
                try {
                  var n = document.getElementById("vm-cnote");
                  if (!n) {
                    n = document.createElement("div");
                    n.id = "vm-cnote";
                    n.setAttribute("data-testid", "shift-sync-note");
                    n.style.cssText = "font-size:12px;font-weight:800;text-align:center;margin-top:10px;line-height:1.7";
                    var host = document.getElementById("vm-cerr");
                    if (host && host.parentNode) host.parentNode.appendChild(n);
                  }
                  n.style.color = bad ? "#fbbf24" : "#34d399";
                  n.textContent = msg;
                } catch (e) {
                }
              };
              if (off && off.syncNow) {
                try {
                  off.setDirty && off.setDirty();
                } catch (e) {
                }
                try {
                  var __done = function() {
                    var st = "";
                    try {
                      st = String(off.state && off.state() || "");
                    } catch (e) {
                    }
                    var er = "";
                    try {
                      er = String(off.lastError && off.lastError() || "");
                    } catch (e) {
                    }
                    if (st === "live") {
                      say("اتقفلت وفتحت يوم جديد — واتزامنت مع السحابة", false);
                      setTimeout(reload2, 900);
                    } else {
                      say("اتقفلت وفتحت يوم جديد — محفوظ على الجهاز. المزامنة " + (st === "pending" ? "لسه ما وصلتش" : "فشلت") + (er ? ": " + er : ""), true);
                      setTimeout(reload2, 2400);
                    }
                  };
                  off.syncNow("gate-open-shift").then(__done, function() {
                    __done();
                  });
                  return;
                } catch (e) {
                }
              }
              reload2();
            }
            go.onclick = run;
            inp.addEventListener("keydown", function(e) {
              if (e.key === "Enter") run();
            });
            try {
              inp.focus();
            } catch (e) {
            }
          }
        );
        stopTab2();
      }, openOwner2 = function() {
        var b = document.getElementById("vm-owner-bar");
        if (b) {
          try {
            b.remove();
          } catch (e) {
          }
        }
        var h = document.getElementById("vm-side-hint");
        if (h) {
          try {
            h.remove();
          } catch (e) {
          }
        }
        M.unlock();
      }, pinDialog2 = function() {
        var rec = pinRec2();
        if (!rec) {
          toast2("مفيش كلمة مرور إدارة متظبطة على الجهاز ده — ظبطها من الإعدادات");
          return;
        }
        var old = document.getElementById("vm-pin");
        if (old) {
          try {
            old.remove();
          } catch (e) {
          }
        }
        var d = document.createElement("div");
        d.id = "vm-pin";
        d.setAttribute("dir", "rtl");
        d.style.cssText = "position:fixed;inset:0;z-index:200040;background:rgba(2,8,20,.86);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,-apple-system,sans-serif";
        d.innerHTML = '<div style="max-width:400px;width:100%;background:#061838;border:1px solid rgba(0,163,255,.4);border-radius:18px;padding:22px;color:#fff;box-shadow:0 0 50px rgba(0,119,255,.25)"><h3 style="margin:0 0 6px;font-size:16px;font-weight:900;text-align:center">وضع المالك</h3><p style="margin:0 0 12px;font-size:12px;color:#94B8E8;line-height:1.8;text-align:center">اكتب كلمة مرور الإدارة عشان تفتح المخزن والمبيعات والفلوس والموظفين والمراجعة.</p><input id="vm-pin-in" type="password" autocomplete="current-password" placeholder="كلمة مرور الإدارة" style="width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:1px solid #1E498A;background:#041129;color:#fff;font-size:15px;text-align:center;outline:none"><div id="vm-pin-err" style="color:#fb7185;font-size:12px;min-height:18px;margin-top:8px;text-align:center"></div><button id="vm-pin-go" style="width:100%;padding:13px;border-radius:12px;border:0;background:#0077FF;color:#fff;font-weight:800;font-size:15px;cursor:pointer">تأكيد ودخول</button><button id="vm-pin-cancel" style="width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font-weight:700;font-size:13px;cursor:pointer">إلغاء</button></div>';
        document.body.appendChild(d);
        var inp = document.getElementById("vm-pin-in"), err = document.getElementById("vm-pin-err"), go = document.getElementById("vm-pin-go");
        function shut() {
          try {
            d.remove();
          } catch (e) {
          }
        }
        function run() {
          var v = String(inp.value || "");
          if (!v) {
            err.textContent = "اكتب كلمة المرور";
            return;
          }
          go.disabled = true;
          go.textContent = "بيدخل…";
          P.verify(rec, v).then(function(ok) {
            go.disabled = false;
            go.textContent = "تأكيد ودخول";
            if (!ok) {
              err.textContent = "كلمة المرور غلط";
              try {
                inp.select();
              } catch (e) {
              }
              ;
              return;
            }
            shut();
            openOwner2();
          }, function() {
            go.disabled = false;
            go.textContent = "تأكيد ودخول";
            err.textContent = "مش قادر أتحقق من كلمة المرور";
          });
        }
        go.onclick = run;
        inp.addEventListener("keydown", function(e) {
          if (e.key === "Enter") run();
        });
        document.getElementById("vm-pin-cancel").onclick = shut;
        try {
          inp.focus();
        } catch (e) {
        }
      }, unlockPrompt2 = function() {
        pinDialog2();
      }, chrome2 = function() {
        var old = document.getElementById("vm-owner");
        if (old) {
          try {
            old.remove();
          } catch (e) {
          }
        }
        var old2 = document.getElementById("vm-chip");
        if (old2) {
          try {
            old2.remove();
          } catch (e) {
          }
        }
        var bottom = "14px";
        if (M.isOwner()) {
          var b = document.createElement("div");
          b.id = "vm-chip";
          b.setAttribute("dir", "rtl");
          b.style.cssText = "position:fixed;bottom:" + bottom + ";left:14px;z-index:99997;display:flex;gap:8px;align-items:center;background:#3b1d00;color:#fbbf24;border:1px solid #b45309;border-radius:12px;padding:7px 10px;font:800 11px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.4)";
          var left = document.createElement("span");
          left.id = "vm-left";
          var ex = document.createElement("button");
          ex.textContent = "خروج من وضع المالك";
          ex.style.cssText = "background:#fbbf24;color:#3b1d00;border:0;border-radius:8px;font:800 11px system-ui;padding:5px 9px;cursor:pointer";
          ex.onclick = function() {
            M.lock("exit");
          };
          b.appendChild(left);
          b.appendChild(ex);
          document.body.appendChild(b);
          try {
            if (window.__vetoraBottom) window.__vetoraBottom.add(b, 5);
          } catch (e) {
          }
          tick2();
        } else {
          var o = document.createElement("button");
          o.id = "vm-owner";
          o.setAttribute("dir", "rtl");
          o.textContent = "وضع المالك";
          o.style.cssText = "position:fixed;bottom:" + bottom + ";left:14px;z-index:99997;background:#0b2447;color:#7CC7FF;border:1px solid #1E498A;border-radius:10px;padding:7px 11px;font:800 11px system-ui;cursor:pointer;opacity:.95";
          o.onclick = unlockPrompt2;
          document.body.appendChild(o);
          try {
            if (window.__vetoraBottom) window.__vetoraBottom.add(o, 5);
          } catch (e) {
          }
          var barOld = document.getElementById("vm-owner-bar");
          if (barOld) {
            try {
              barOld.remove();
            } catch (e) {
            }
          }
          var bar = document.createElement("div");
          bar.id = "vm-owner-bar";
          bar.setAttribute("dir", "rtl");
          bar.style.cssText = "position:fixed;left:10px;right:10px;top:8px;z-index:99996;display:flex;gap:10px;align-items:center;justify-content:center;background:rgba(11,36,71,.97);border:1px solid #1E498A;border-radius:12px;padding:7px 10px;font:800 11px/1.6 system-ui;color:#7CC7FF;box-shadow:0 8px 24px rgba(0,0,0,.35)";
          var txt = document.createElement("span");
          txt.textContent = "وضع المالك مقفول — شاشات المخزن والمبيعات والفلوس والموظفين والمراجعة موجودة بس مقفولة";
          txt.style.cssText = "flex:1;text-align:center";
          var btn = document.createElement("button");
          btn.textContent = "افتح بكلمة المرور";
          btn.style.cssText = "flex:0 0 auto;background:#0077FF;color:#fff;border:0;border-radius:9px;padding:6px 11px;font:800 11px system-ui;cursor:pointer";
          btn.onclick = unlockPrompt2;
          bar.appendChild(txt);
          bar.appendChild(btn);
          document.body.appendChild(bar);
          try {
            if (window.__vmHintTimer) {
              try {
                clearInterval(window.__vmHintTimer);
              } catch (e) {
              }
              ;
              window.__vmHintTimer = null;
            }
            window.__vmHintTimer = setInterval(function() {
              try {
                if (M.isOwner()) {
                  var h0 = document.getElementById("vm-side-hint");
                  if (h0) {
                    try {
                      h0.remove();
                    } catch (e) {
                    }
                  }
                  if (window.__vmHintTimer) {
                    clearInterval(window.__vmHintTimer);
                    window.__vmHintTimer = null;
                  }
                  return;
                }
                if (document.getElementById("vm-side-hint")) return;
                var nav = document.querySelector("aside") || document.querySelector("nav");
                if (!nav) return;
                var hint = document.createElement("div");
                hint.id = "vm-side-hint";
                hint.setAttribute("dir", "rtl");
                hint.style.cssText = "margin:10px 4px 4px;padding:8px 10px;border:1px dashed #1E498A;border-radius:10px;color:#7CC7FF;font:800 11px/1.7 system-ui;background:rgba(11,36,71,.6);cursor:pointer;text-align:center";
                hint.textContent = "فيه شاشات مقفولة (المخزن، المبيعات، الفلوس، الموظفين، المراجعة) — اضغط لفتح وضع المالك";
                hint.onclick = unlockPrompt2;
                nav.appendChild(hint);
              } catch (e) {
              }
            }, 1200);
          } catch (e) {
          }
        }
      }, tick2 = function() {
        var l = document.getElementById("vm-left");
        if (!l || !M.isOwner()) return;
        var ms = M.idleMs(), mins = Math.floor(ms / 6e4);
        var ar = String(mins).replace(/[0-9]/g, function(d) {
          return "٠١٢٣٤٥٦٧٨٩".charAt(Number(d));
        });
        l.textContent = "وضع المالك — بيتقفل بعد " + ar + " دقايق سكون";
        setTimeout(tick2, 15e3);
      }, selfHeal2 = function() {
        try {
          if (!(window.caches && caches.keys)) return;
          caches.keys().then(function(ks) {
            var want = "vetora-shell-" + APP_VER, have = (ks || []).filter(function(k) {
              return String(k).indexOf("vetora-shell-") === 0;
            });
            if (!have.length || have.indexOf(want) >= 0) return;
            var last = 0;
            try {
              last = Number(sessionStorage.getItem("vm_selfheal_at") || 0);
            } catch (e) {
            }
            if (Date.now() - last < 5 * 60 * 1e3) return;
            try {
              sessionStorage.setItem("vm_selfheal_at", String(Date.now()));
            } catch (e) {
            }
            var jobs = [];
            try {
              jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs) {
                return Promise.all(rs.map(function(r) {
                  return r.unregister().catch(function() {
                  });
                }));
              }).catch(function() {
              }));
            } catch (e) {
            }
            try {
              jobs.push(caches.keys().then(function(k2) {
                return Promise.all(k2.map(function(k) {
                  return caches.delete(k).catch(function() {
                  });
                }));
              }).catch(function() {
              }));
            } catch (e) {
            }
            Promise.all(jobs).then(function() {
              try {
                location.replace(location.pathname + "?v=" + Date.now());
              } catch (e) {
                try {
                  location.reload();
                } catch (e2) {
                }
              }
            });
          }, function() {
          });
        } catch (e) {
        }
      }, boot2 = function() {
        try {
          selfHeal2();
        } catch (e) {
        }
        if (blocked2()) {
          setTimeout(boot2, 1500);
          return;
        }
        var who = null;
        try {
          who = S.who();
        } catch (e) {
          who = null;
        }
        if (!who) {
          codeGate2();
          chrome2();
          return;
        }
        var sh = rd2("vetora_shift_v5", {}) || {};
        if (sh.isOpen && sh.date !== day2()) {
          cashGate2(sh);
          chrome2();
          return;
        }
        if (!(sh.isOpen && sh.date === day2())) {
          cashGate2(null);
          chrome2();
          return;
        }
        close2();
        chrome2();
      }, diagPanel2 = function() {
        var old = document.getElementById("vt-diag");
        if (old) {
          try {
            old.remove();
          } catch (e) {
          }
          return;
        }
        var box = document.createElement("div");
        box.id = "vt-diag";
        box.setAttribute("dir", "rtl");
        box.style.cssText = "position:fixed;inset:8px;z-index:200050;background:rgba(2,8,20,.97);color:#fff;border:1px solid rgba(0,163,255,.5);border-radius:14px;padding:12px;overflow:auto;font:700 12px/1.7 ui-monospace,monospace";
        var head = document.createElement("div");
        head.style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font:900 13px system-ui";
        head.innerHTML = "<span>تشخيص الوردية (قراءة بس)</span>";
        var x = document.createElement("button");
        x.textContent = "إغلاق";
        x.style.cssText = "padding:6px 12px;border-radius:8px;border:1px solid #1E498A;background:transparent;color:#94B8E8;font:800 12px system-ui";
        x.onclick = function() {
          try {
            box.remove();
          } catch (e) {
          }
        };
        head.appendChild(x);
        box.appendChild(head);
        var body = document.createElement("div");
        box.appendChild(body);
        var money = document.createElement("div");
        money.id = "vm-money";
        money.style.cssText = "margin-top:8px;padding-top:8px;border-top:1px solid rgba(30,73,138,.6)";
        try {
          var mst = window.__vetoraOffline && window.__vetoraOffline.shiftMoneyAuditState ? window.__vetoraOffline.shiftMoneyAuditState() : null;
          if (mst && mst.state !== "idle") {
            money.innerHTML = moneyAuditLines2(window.__vetoraOffline || {});
          } else {
            money.innerHTML = "<div style='color:#fbbf24'>التدقيق لسه شغال…</div>";
            try {
              watchAudit2();
            } catch (e) {
            }
          }
        } catch (e) {
        }
        box.appendChild(money);
        var stBox = document.createElement("div");
        stBox.id = "vm-synctest";
        stBox.style.cssText = "margin-top:8px;padding-top:8px;border-top:1px solid rgba(30,73,138,.6);text-align:right;direction:rtl;color:#9ec5ff";
        stBox.innerHTML = "اختبار المزامنة الذاتي بيشتغل دلوقتي…";
        box.appendChild(stBox);
        setTimeout(function() {
          try {
            __stRun(window.__vetoraOffline || {});
          } catch (e) {
          }
        }, 120);
        setTimeout(function() {
          try {
            var m = document.getElementById("vm-money");
            if (m && String(m.innerText || "").indexOf("لسه شغال") >= 0) {
              m.innerHTML = "<div style='color:#fb7185'>التدقيق ما وصلش — اقفل اللوحة وافتحها تاني</div>";
            }
          } catch (e) {
          }
        }, 3e4);
        document.body.appendChild(box);
        var rd3 = function(k, d) {
          try {
            var v = JSON.parse(localStorage.getItem(k) || "null");
            return v == null ? d : v;
          } catch (e) {
            return d;
          }
        };
        var pick = function(s) {
          return s ? { isOpen: s.isOpen, date: s.date, openingCash: s.openingCash, openedAtMs: s.openedAtMs } : null;
        };
        var line = function(t, v) {
          return "<div><b>" + t + ":</b> " + String(v) + "</div>";
        };
        var paint = function(row, err) {
          var off = window.__vetoraOffline || {};
          var dev = pick(rd3("vetora_shift_v5", null));
          var cloud = pick(row && row.payload && row.payload.shift);
          var mg = window.__vetoraShiftMerge || null;
          var st = "";
          try {
            st = String(off.state && off.state() || "?");
          } catch (e) {
          }
          var le = "";
          try {
            le = String(off.lastError && off.lastError() || "");
          } catch (e) {
          }
          var cd = null;
          try {
            cd = off.isClinicDevice ? off.isClinicDevice() : null;
          } catch (e) {
          }
          body.innerHTML = line("الجهاز", dev ? JSON.stringify(dev) : "مفيش") + line("السحابة", cloud ? JSON.stringify(cloud) : "مفيش") + line("الصف", row ? "updated_at=" + String(row.updated_at || "?") + " · version=" + String(row.version == null ? "?" : row.version) : "مفيش صف") + line("الدمج", mg ? mg.why + " @ " + new Date(mg.at).toLocaleTimeString("ar-EG") : "ما اشتغلش") + line("المزامنة دلوقتي", st) + line("آخر نتيجة حقيقية", le ? String(le).slice(0, 120) : "مفيش فشل مسجّل") + (function() {
            try {
              var ni = window.__vetoraOffline && window.__vetoraOffline.netInfo ? window.__vetoraOffline.netInfo() : null;
              if (ni && ni.waitMs > 200) return line("إعادة محاولة بعد", Math.ceil(ni.waitMs / 1e3) + " ثانية");
            } catch (e) {
            }
            return "";
          })() + line("جهاز العيادة", cd === null ? "?" : cd ? "أيوه" : "لأ") + (err ? line("خطأ القراءة", err) : "");
        };
        paint(null, "");
        var tick3 = function() {
          if (!document.getElementById("vt-diag")) return;
          try {
            var off = window.__vetoraOffline;
            if (off && off.readRemote) {
              off.readRemote().then(function(r) {
                paint(r, "");
              }, function(e) {
                paint(null, String(e && e.message || e));
              });
            } else paint(null, "مفيش طبقة مزامنة");
          } catch (e) {
          }
          setTimeout(tick3, 2e3);
        };
        setTimeout(tick3, 300);
      };
      var rd = rd2, wr = wr2, day = day2, hhmm = hhmm2, pinRec = pinRec2, toast = toast2, blocked = blocked2, reload = reload2, close = close2, show = show2, stopTab = stopTab2, attIn = attIn2, codeGate = codeGate2, verLabel = verLabel2, probeLines = probeLines2, deepLines = deepLines2, moneyAuditLines = moneyAuditLines2, shiftLines = shiftLines2, salvageLines = salvageLines2, salesLines = salesLines2, stLines = stLines2, auditStateNow = auditStateNow2, paintAuditResult = paintAuditResult2, watchAudit = watchAudit2, rearmAudit = rearmAudit2, __stNow = __stNow2, __stFetch = __stFetch2, syncTestLines = syncTestLines2, vitals = vitals2, cashGate = cashGate2, openOwner = openOwner2, pinDialog = pinDialog2, unlockPrompt = unlockPrompt2, chrome = chrome2, tick = tick2, selfHeal = selfHeal2, boot = boot2, diagPanel = diagPanel2;
      var S = window.__vetoraStaff, M = window.__vetoraMode, P = window.VetoraPin;
      var APP_VER = "v198";
      if (!S || !M || !P) return;
      var ov = null;
      var __auditPainted = false, __auditTries = 0, __auditGen = 0, __auditSeen = null;
      try {
        window.addEventListener("vetora-money-audit", function() {
          try {
            vitals2();
          } catch (e) {
          }
          try {
            paintAuditResult2();
          } catch (e) {
          }
        });
      } catch (e) {
      }
      var __stBusy = false, __stHtml = null, __stAt = 0;
      async function __stOne(url, hdr, ms) {
        var t0 = __stNow2();
        try {
          var r = await __stFetch2(url, { method: "GET", headers: hdr, cache: "no-store" }, ms || 5e3);
          return { ok: !!r.ok, status: r.status, ms: Math.round(__stNow2() - t0) };
        } catch (e) {
          return { ok: false, status: null, ms: Math.round(__stNow2() - t0), name: String(e && e.name || "Error"), message: String(e && e.message || e) };
        }
      }
      async function __stRun(off) {
        if (__stBusy) return;
        var box = document.getElementById("vm-synctest");
        if (!box) return;
        if (__stHtml && Date.now() - __stAt < 3e4) {
          box.innerHTML = __stHtml;
          return;
        }
        __stBusy = true;
        var lines = [];
        try {
          var cfg = {}, key = "", base = "";
          try {
            cfg = off && off.cloud ? off.cloud() : {};
            base = String(cfg && cfg.url || "").replace(/\/+$/, "");
            key = String(cfg && cfg.key || "");
          } catch (e) {
          }
          var pr = null, gateShown = false;
          try {
            pr = off && off.syncProbe ? await off.syncProbe({ timeoutMs: 8e3 }) : null;
          } catch (e) {
            pr = { session: "?", ms: 0, headerNames: [], name: "Error", message: String(e && e.message || e) };
          }
          if (!pr) {
            lines.push('<div style="color:#fb7185">اختبار المزامنة: النسخة دي مفيهاش مسبار المزامنة — البرنامج محتاج تحديث</div>');
          } else if (pr.session === "missing") {
            lines.push('<div style="color:#fbbf24">مفيش جلسة دخول — الاختبار ما اتبعتش</div>');
          } else if (pr.session === "expired") {
            lines.push('<div style="color:#fb7185">الجلسة خلصت — الاختبار ما اتبعتش</div>');
            lines.push('<div style="color:#fbbf24">الخطأ: ' + String(pr.message || "").slice(0, 140) + "</div>");
          } else if (pr.session === "not-owner") {
            lines.push('<div style="color:#fbbf24">الجهاز مش مالك — المزامنة مش هتقرا بيانات العيادة من الجهاز ده (ده رد التطبيق نفسه، مش عطل شبكة)</div>');
          } else if (pr.ok) {
            lines.push('<div style="color:#86efac">اختبار المزامنة: نجح · status ' + pr.status + " · " + pr.ms + " مللي</div>");
          } else if (pr.status) {
            lines.push('<div style="color:#fb7185">اختبار المزامنة: السيرفر رد بـ ' + pr.status + " بعد " + pr.ms + " مللي (الطلب وصل فعلًا)</div>");
          } else if (pr.name === "BackoffError") {
            var gw = Math.max(0, Number(pr.gate && pr.gate.waitMs || 0));
            var gs = gw > 0 ? Math.max(1, Math.ceil(gw / 1e3)) : Math.max(1, Math.round(Number(String(pr.message || "").replace(/[^0-9.]/g, "")) || 1));
            gateShown = true;
            lines.push('<div style="color:#fbbf24">البوابة مستنية ' + gs + " ث — الاختبار ما اتبعتش</div>");
          } else if (pr.name === "TimeoutError") {
            lines.push('<div style="color:#fb7185">اختبار المزامنة: مفيش رد بعد ' + pr.ms + " مللي — الطلب خرج وما رجعش</div>");
          } else if (Number(pr.ms) < 50) {
            lines.push('<div style="color:#fb7185">اختبار المزامنة: فشل قبل ما يوصل السيرفر (' + pr.ms + " مللي) — المتصفح أو إضافة أمنية منعته، أو الاتصال اترفض فورًا</div>");
            lines.push('<div style="color:#fbbf24">الخطأ: ' + (pr.name || "Error") + " — " + String(pr.message || "").slice(0, 140) + "</div>");
          } else {
            lines.push('<div style="color:#fb7185">اختبار المزامنة: فشل بعد ' + pr.ms + " مللي — " + (pr.name || "Error") + "</div>");
            lines.push('<div style="color:#fbbf24">الخطأ: ' + String(pr.message || "").slice(0, 140) + "</div>");
          }
          if (pr) {
            var st = pr.session === "ok" ? "موجودة" + (pr.refreshed ? " (اتجددت)" : "") : pr.session === "missing" ? "مفيش" : pr.session === "expired" ? "خلصت" : pr.session === "not-owner" ? "مش مستخدمة (الجهاز مش مالك)" : "؟";
            lines.push('<div style="color:#9ec5ff">الجلسة: ' + st + "</div>");
            if (pr.headerNames && pr.headerNames.length) lines.push('<div style="color:#7fa6d6">الهيدرز اللي بيبعتها: ' + pr.headerNames.join(" · ") + "</div>");
            if (!gateShown && pr.gate && Number(pr.gate.waitMs) > 0) lines.push('<div style="color:#fbbf24">بوابة الشبكة: مستنية ' + Math.ceil(Number(pr.gate.waitMs) / 1e3) + " ث · محاولات فاشلة " + Number(pr.gate.fails || 0) + "</div>");
          }
          var online = typeof navigator !== "undefined" && typeof navigator.onLine === "boolean" ? navigator.onLine : null;
          var corsOk = false, corsErr = "";
          try {
            await __stFetch2(base + "/rest/v1/?apikey=" + encodeURIComponent(key), { method: "GET", mode: "no-cors", cache: "no-store" }, 5e3);
            corsOk = true;
          } catch (e) {
            corsErr = String(e && e.name || e);
          }
          lines.push('<div style="color:#9ec5ff">اتصال المتصفح: ' + (online === null ? "مش معروف" : online ? "متصل" : "مفصول") + " · طلب no-cors لنفس الهوست: " + (corsOk ? "وصل" : "فشل (" + corsErr + ")") + "</div>");
          if (!corsOk) lines.push('<div style="color:#fbbf24">يعني المنع قبل ما الطلب يخرج من الجهاز</div>');
          var N = await __stOne("https://www.google.com/generate_204", {}, 5e3);
          lines.push('<div style="' + (N.ok ? "color:#86efac" : "color:#fb7185") + '">هوست محايد (google generate_204): ' + (N.ok ? "نجح · " + N.ms + " مللي" : "فشل · " + N.ms + " مللي · " + N.name) + "</div>");
        } catch (e) {
          lines.push('<div style="color:#fbbf24">اختبار المزامنة نفسه وقع: ' + String(e && e.message || e).slice(0, 100) + "</div>");
        }
        __stBusy = false;
        __stHtml = lines.join("") + '<div style="color:#5b7ba6">قراءة فقط · اتشغّل لأن اللوحة مفتوحة · ' + (/* @__PURE__ */ new Date()).toLocaleTimeString("ar-EG") + "</div>";
        __stAt = Date.now();
        var b2 = document.getElementById("vm-synctest");
        if (b2) b2.innerHTML = __stHtml;
      }
      try {
        selfHeal2();
      } catch (e) {
      }
      try {
        if (String(location.search || "").indexOf("diag=1") >= 0) setTimeout(diagPanel2, 1500);
      } catch (e) {
      }
      try {
        window.addEventListener("vetora-mode-changed", function() {
          try {
            chrome2();
          } catch (e) {
          }
        });
      } catch (e) {
      }
      try {
        window.addEventListener("vetora-staff-changed", function() {
          try {
            setTimeout(function() {
              try {
                var __at = Number(window.__vetoraIdleLockAt || 0);
                if (__at && Date.now() - __at < 2e3) {
                  window.__vetoraIdleLockAt = 0;
                  return;
                }
                boot2();
              } catch (e) {
              }
            }, 400);
          } catch (e) {
          }
        });
      } catch (e) {
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot2);
      else boot2();
    } catch (e) {
    }
  })();
})();
