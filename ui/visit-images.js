/* built from src/visit-images/index.js by scripts/build.mjs - edit the source, not this file */
(() => {
  // src/visit-images/index.js
  (function() {
    try {
      let rd2 = function(k, d) {
        try {
          var v = JSON.parse(localStorage.getItem(k) || "null");
          return v == null ? d : v;
        } catch (e) {
          return d;
        }
      }, cfg2 = function() {
        var c = rd2("vetora_cloud_cfg_v5", {}) || {};
        return { url: String(c.url || "").replace(/\/+$/, ""), key: String(c.anonKey || "") };
      }, clinic2 = function() {
        var w = rd2("vetora_workspace_code", "");
        if (typeof w === "string") {
          try {
            var p = JSON.parse(w);
            if (typeof p === "string") return p;
          } catch (e) {
            return w;
          }
        }
        return String(w || "");
      }, token2 = function() {
        var s = rd2("vetora_auth_session_v1", null);
        return s && s.access_token ? String(s.access_token) : "";
      }, who2 = function() {
        try {
          var w = window.__vetoraStaff && window.__vetoraStaff.signed();
          return { id: String(w && w.id || ""), name: String(w && w.name || "") };
        } catch (e) {
          return { id: "", name: "" };
        }
      }, db2 = function() {
        return new Promise(function(res, rej) {
          var r = indexedDB.open(DB, 1);
          r.onupgradeneeded = function() {
            var d = r.result;
            if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);
          };
          r.onsuccess = function() {
            res(r.result);
          };
          r.onerror = function() {
            rej(r.error);
          };
        });
      }, idbPut2 = function(id, blob) {
        mem[id] = blob;
        if (!idbOk) return Promise.resolve(true);
        return db2().then(function(d) {
          return new Promise(function(res, rej) {
            var t = d.transaction(STORE, "readwrite");
            t.objectStore(STORE).put(blob, id);
            t.oncomplete = function() {
              res(true);
            };
            t.onerror = function() {
              rej(t.error);
            };
          });
        });
      }, idbGet2 = function(id) {
        if (!idbOk) return Promise.resolve(mem[id] || null);
        return db2().then(function(d) {
          return new Promise(function(res, rej) {
            var t = d.transaction(STORE, "readonly"), q = t.objectStore(STORE).get(id);
            q.onsuccess = function() {
              res(q.result || null);
            };
            q.onerror = function() {
              rej(q.error);
            };
          });
        });
      }, idbDel2 = function(id) {
        try {
          delete mem[id];
        } catch (e) {
        }
        if (!idbOk) return Promise.resolve(true);
        return db2().then(function(d) {
          return new Promise(function(res) {
            var t = d.transaction(STORE, "readwrite");
            t.objectStore(STORE).delete(id);
            t.oncomplete = function() {
              res(true);
            };
          });
        });
      }, loadImage2 = function(file) {
        return new Promise(function(res, rej) {
          var url = URL.createObjectURL(file), im = new Image();
          im.onload = function() {
            res({ im, url });
          };
          im.onerror = function() {
            try {
              URL.revokeObjectURL(url);
            } catch (e) {
            }
            ;
            rej(new Error("bad image"));
          };
          im.src = url;
        });
      }, drawTo2 = function(im, side, q) {
        return new Promise(function(res) {
          var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
          var scale = Math.min(1, side / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var cv = document.createElement("canvas");
          cv.width = cw;
          cv.height = ch;
          var cx = cv.getContext("2d");
          cx.fillStyle = "#fff";
          cx.fillRect(0, 0, cw, ch);
          cx.drawImage(im, 0, 0, cw, ch);
          cv.toBlob(function(b) {
            res(b);
          }, "image/jpeg", q);
        });
      }, pathFor2 = function(clinicId, visitId, imageId) {
        return clinicId + "/" + visitId + "/" + imageId + ".jpg";
      }, queue2 = function() {
        var q = rd2(QKEY, []);
        return Array.isArray(q) ? q : [];
      }, saveQueue2 = function(q) {
        try {
          localStorage.setItem(QKEY, JSON.stringify(q.slice(0, 500)));
        } catch (e) {
        }
      }, enqueue2 = function(item) {
        var q = queue2();
        q.push(item);
        saveQueue2(q);
      }, dequeue2 = function(imageId) {
        saveQueue2(queue2().filter(function(x) {
          return x && x.imageId !== imageId;
        }));
      }, setClients2 = function(fn) {
        if (typeof window.__vetoraSetClients === "function") {
          try {
            window.__vetoraSetClients(fn);
            return true;
          } catch (e) {
          }
        }
        try {
          var list = rd2("vetora_clients_v5", []) || [];
          var next = fn(list);
          localStorage.setItem("vetora_clients_v5", JSON.stringify(next));
          var tries = 0, iv = setInterval(function() {
            tries++;
            try {
              localStorage.setItem("vetora_clients_v5", JSON.stringify(next));
            } catch (e) {
            }
            if (tries >= 5) clearInterval(iv);
          }, 800);
          return true;
        } catch (e) {
          return false;
        }
      }, withVisit2 = function(list, visitId, fn) {
        var out = (list || []).map(function(c) {
          var vs = (c.visits || []).map(function(v) {
            if (String(v.id) !== String(visitId)) return v;
            var cp = Object.assign({}, v);
            cp.images = fn((v.images || []).slice());
            return cp;
          });
          return vs === c.visits ? c : Object.assign({}, c, { visits: vs });
        });
        return out;
      }, setHome2 = function(fn) {
        if (typeof window.__vetoraSetHomeVisits === "function") {
          try {
            window.__vetoraSetHomeVisits(fn);
            return true;
          } catch (e) {
          }
        }
        try {
          var list = rd2("vetora_home_visits_v1", []) || [];
          var next = fn(list);
          localStorage.setItem("vetora_home_visits_v1", JSON.stringify(next));
          var tries = 0, iv = setInterval(function() {
            tries++;
            try {
              localStorage.setItem("vetora_home_visits_v1", JSON.stringify(next));
            } catch (e) {
            }
            ;
            if (tries >= 5) clearInterval(iv);
          }, 800);
          return true;
        } catch (e) {
          return false;
        }
      }, withHomeVisit2 = function(list, visitId, fn) {
        return (list || []).map(function(x) {
          if (String(x && x.id) !== String(visitId)) return x;
          var cp = Object.assign({}, x);
          cp.images = fn((x.images || []).slice());
          return cp;
        });
      }, markUploaded2 = function(visitId, imageId, kind) {
        var patch = function(arr) {
          return arr.map(function(x) {
            return String(x && x.id) === String(imageId) ? Object.assign({}, x, { pending: false }) : x;
          });
        };
        if (String(kind || "") === "home") {
          setHome2(function(list) {
            return withHomeVisit2(list, visitId, patch);
          });
          return;
        }
        setClients2(function(list) {
          return withVisit2(list, visitId, patch);
        });
      }, addImageToVisit2 = function(visitId, img, kind) {
        if (String(kind || "") === "home") return setHome2(function(list) {
          return withHomeVisit2(list, visitId, function(arr) {
            arr.push(img);
            return arr;
          });
        });
        return setClients2(function(list) {
          return withVisit2(list, visitId, function(arr) {
            arr.push(img);
            return arr;
          });
        });
      }, dropImageFromVisit2 = function(visitId, imageId, kind) {
        if (String(kind || "") === "home") return setHome2(function(list) {
          return withHomeVisit2(list, visitId, function(arr) {
            return arr.filter(function(x) {
              return x.id !== imageId;
            });
          });
        });
        return setClients2(function(list) {
          return withVisit2(list, visitId, function(arr) {
            return arr.filter(function(x) {
              return x.id !== imageId;
            });
          });
        });
      }, visitById2 = function(visitId, kind) {
        if (String(kind || "") === "home") {
          var hv = rd2("vetora_home_visits_v1", []) || [];
          for (var k = 0; k < hv.length; k++) if (String(hv[k].id) === String(visitId)) return hv[k];
          return null;
        }
        var list = rd2("vetora_clients_v5", []) || [];
        for (var i = 0; i < list.length; i++) {
          var vs = list[i].visits || [];
          for (var j = 0; j < vs.length; j++) if (String(vs[j].id) === String(visitId)) return vs[j];
        }
        return null;
      }, mount2 = function(el) {
        var visitId = el.getAttribute("data-vt-visit");
        var kind = el.getAttribute("data-vt-kind") || "";
        if (!visitId || el.getAttribute("data-vt-ready") === "1") return;
        el.setAttribute("data-vt-ready", "1");
        var v = visitById2(visitId, kind) || {};
        var imgs = Array.isArray(v.images) ? v.images : [];
        el.innerHTML = "";
        el.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px";
        imgs.forEach(function(img) {
          var box = document.createElement("div");
          box.style.cssText = "position:relative;width:52px;height:52px;border-radius:8px;overflow:hidden;border:1px solid #1E498A;background:#041129;cursor:pointer";
          var th = document.createElement("div");
          th.style.cssText = "width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#7CC7FF;font:800 10px system-ui";
          th.textContent = "…";
          box.appendChild(th);
          if (img.pending) {
            var dot = document.createElement("span");
            dot.style.cssText = "position:absolute;bottom:0;left:0;right:0;background:rgba(251,191,36,.85);color:#1a1200;font:800 8px system-ui;text-align:center";
            dot.textContent = "قيد الرفع";
            box.appendChild(dot);
          }
          box.onclick = async function() {
            var u = urlCache[img.path] || await signedUrl(img.path);
            if (u) {
              urlCache[img.path] = u;
              window.open(u, "_blank", "noopener");
            } else {
              var b = await idbGet2(img.id);
              if (b) window.open(URL.createObjectURL(b), "_blank");
            }
          };
          (async function() {
            var u = urlCache[img.path] || await signedUrl(img.path);
            if (u) {
              urlCache[img.path] = u;
              th.style.cssText = "width:100%;height:100%;background:#061838";
              var i2 = document.createElement("img");
              i2.src = u;
              i2.style.cssText = "width:100%;height:100%;object-fit:cover";
              th.textContent = "";
              th.appendChild(i2);
              return;
            }
            var b = await idbGet2(img.id);
            if (b) {
              var i3 = document.createElement("img");
              i3.src = URL.createObjectURL(b);
              i3.style.cssText = "width:100%;height:100%;object-fit:cover";
              th.textContent = "";
              th.appendChild(i3);
            }
          })();
          el.appendChild(box);
        });
        var addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.setAttribute("data-vt-add", visitId);
        addBtn.style.cssText = "padding:6px 10px;border-radius:8px;border:1px dashed #1E498A;background:#0A224A;color:#7CC7FF;font:800 11px system-ui;cursor:pointer";
        addBtn.textContent = imgs.length ? "أضف صورة" : "أضف صورة / أشعة";
        addBtn.onclick = function() {
          var inp = document.createElement("input");
          inp.type = "file";
          inp.accept = "image/*";
          inp.setAttribute("capture", "environment");
          inp.style.display = "none";
          inp.onchange = async function() {
            var f = inp.files && inp.files[0];
            if (!f) return;
            addBtn.disabled = true;
            addBtn.textContent = "بنضغط الصورة…";
            var r = await add(visitId, f, kind);
            addBtn.disabled = false;
            addBtn.textContent = r.ok ? r.uploaded ? "تم الرفع" : "اتحفظت — هتترفع لما النت يرجع" : "مش قدرت أضيف الصورة";
            el.setAttribute("data-vt-ready", "0");
            setTimeout(function() {
              mount2(el);
            }, 900);
          };
          document.body.appendChild(inp);
          inp.click();
        };
        el.appendChild(addBtn);
      }, remount2 = function(visitId, kind) {
        try {
          var sel = '[data-vt-visit="' + String(visitId) + '"]' + (String(kind || "") === "home" ? '[data-vt-kind="home"]' : "");
          var el = document.querySelector(sel);
          if (el) {
            el.setAttribute("data-vt-ready", "0");
            mount2(el);
          }
        } catch (e) {
        }
      }, watch2 = function() {
        if (obs) return;
        var scan = function() {
          var nodes = document.querySelectorAll("[data-vt-visit]");
          for (var i = 0; i < nodes.length; i++) mount2(nodes[i]);
        };
        try {
          obs = new MutationObserver(function() {
            scan();
          });
          obs.observe(document.body, { childList: true, subtree: true });
        } catch (e) {
        }
        scan();
      };
      var rd = rd2, cfg = cfg2, clinic = clinic2, token = token2, who = who2, db = db2, idbPut = idbPut2, idbGet = idbGet2, idbDel = idbDel2, loadImage = loadImage2, drawTo = drawTo2, pathFor = pathFor2, queue = queue2, saveQueue = saveQueue2, enqueue = enqueue2, dequeue = dequeue2, setClients = setClients2, withVisit = withVisit2, setHome = setHome2, withHomeVisit = withHomeVisit2, markUploaded = markUploaded2, addImageToVisit = addImageToVisit2, dropImageFromVisit = dropImageFromVisit2, visitById = visitById2, mount = mount2, remount = remount2, watch = watch2;
      var BUCKET = "vetora-visits";
      var DB = "vetora-visit-images", STORE = "blobs";
      var QKEY = "vetora_visit_images_queue_v1";
      var MAX_SIDE = 1600, QUALITY = 0.72, TARGET = 400 * 1024;
      var mem = {}, idbOk = true;
      async function compress(file) {
        var l = await loadImage2(file);
        try {
          var b = await drawTo2(l.im, MAX_SIDE, QUALITY);
          if (b && b.size > TARGET) b = await drawTo2(l.im, 1280, 0.6);
          if (b && b.size > TARGET) b = await drawTo2(l.im, 1024, 0.5);
          return b;
        } finally {
          try {
            URL.revokeObjectURL(l.url);
          } catch (e) {
          }
        }
      }
      async function upload(item) {
        var c = cfg2();
        if (!c.url || !c.key) return { ok: false, why: "no_config" };
        var tk = token2();
        if (!tk) return { ok: false, why: "no_session" };
        var blob = await idbGet2(item.imageId);
        if (!blob) {
          dequeue2(item.imageId);
          return { ok: false, why: "no_local_copy" };
        }
        var ac = typeof AbortController !== "undefined" ? new AbortController() : null;
        var tm = setTimeout(function() {
          try {
            ac && ac.abort();
          } catch (e) {
          }
        }, 2e4);
        var res;
        try {
          res = await fetch(c.url + "/storage/v1/object/" + BUCKET + "/" + item.path, {
            method: "POST",
            headers: { apikey: c.key, authorization: "Bearer " + tk, "content-type": "image/jpeg", "x-upsert": "true" },
            body: blob,
            signal: ac ? ac.signal : void 0
          });
        } catch (e) {
          clearTimeout(tm);
          return { ok: false, why: "network" };
        }
        clearTimeout(tm);
        var already = false;
        if (!res.ok) {
          var txt = "";
          try {
            txt = await res.text();
          } catch (e) {
          }
          var maybe = res.status === 409 || /already exists|duplicate|row-level security|rls|violates/i.test(txt);
          if (!maybe) return { ok: false, why: "http_" + res.status, detail: txt.slice(0, 120) };
          var probe = await signedUrl(item.path);
          if (!probe) return { ok: false, why: "conflict_" + res.status, detail: txt.slice(0, 120) };
          already = true;
        }
        dequeue2(item.imageId);
        markUploaded2(item.visitId, item.imageId, item.kind);
        return { ok: true, already };
      }
      async function flush() {
        var q = queue2(), done = 0, failed = 0;
        for (var i = 0; i < q.length; i++) {
          try {
            var r = await upload(q[i]);
            if (r.ok) done++;
            else failed++;
          } catch (e) {
            failed++;
          }
        }
        return { done, failed, left: queue2().length };
      }
      async function signedUrl(path) {
        var c = cfg2();
        if (!c.url || !c.key) return "";
        var tk = token2();
        if (!tk) return "";
        try {
          var r = await fetch(c.url + "/storage/v1/object/sign/" + BUCKET + "/" + path, {
            method: "POST",
            headers: { apikey: c.key, authorization: "Bearer " + tk, "content-type": "application/json" },
            body: JSON.stringify({ expiresIn: 3600 })
          });
          if (!r.ok) return "";
          var j = await r.json();
          var s = String(j && (j.signedURL || j.signedUrl) || "");
          if (!s) return "";
          return s.charAt(0) === "/" ? c.url + "/storage/v1" + s : s;
        } catch (e) {
          return "";
        }
      }
      async function add(visitId, file, kind) {
        if (!visitId || !file) return { ok: false, why: "bad_args" };
        var cid = clinic2();
        if (!cid) return { ok: false, why: "no_clinic" };
        var blob = await compress(file);
        if (!blob) return { ok: false, why: "compress_failed" };
        var imageId = "img-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);
        var path = pathFor2(cid, visitId, imageId);
        try {
          await idbPut2(imageId, blob);
        } catch (e) {
          idbOk = false;
          mem[imageId] = blob;
        }
        if (!await idbGet2(imageId)) {
          idbOk = false;
          mem[imageId] = blob;
        }
        var me = who2();
        var img = { id: imageId, path, name: String(file.name || "صورة").slice(0, 80), size: blob.size, at: (/* @__PURE__ */ new Date()).toISOString(), by: me.name, pending: true };
        addImageToVisit2(visitId, img, kind);
        enqueue2({ imageId, path, visitId, clinicId: cid, kind: String(kind || "") });
        setTimeout(function() {
          remount2(visitId, kind);
        }, 350);
        setTimeout(function() {
          remount2(visitId, kind);
        }, 1200);
        var r = await flush();
        if (r.done) {
          try {
            window.dispatchEvent(new CustomEvent("vetora-visit-image-uploaded", { detail: { imageId } }));
          } catch (e) {
          }
        }
        return { ok: true, imageId, size: blob.size, uploaded: r.done > 0, left: r.left };
      }
      async function remove(visitId, imageId, path, kind) {
        var ok = await new Promise(function(res) {
          try {
            if (window.__vetoraCaps && window.__vetoraCaps.askPin) {
              window.__vetoraCaps.askPin(function(good) {
                res(!!good);
              });
              return;
            }
            if (window.VetoraPin && window.VetoraPin.verify) {
              var rec = rd2("vetora_admin_pin_v6", null);
              var inp = window.prompt("كلمة مرور الإدارة لحذف الصورة");
              if (!inp || !rec) {
                res(false);
                return;
              }
              window.VetoraPin.verify(rec, inp).then(function(g) {
                res(!!g);
              }, function() {
                res(false);
              });
              return;
            }
            res(false);
          } catch (e) {
            res(false);
          }
        });
        if (!ok) return { ok: false, why: "no_pin" };
        var c = cfg2();
        if (c.url && c.key && path) {
          try {
            await fetch(c.url + "/storage/v1/object/" + BUCKET + "/" + path, { method: "DELETE", headers: { apikey: c.key, authorization: "Bearer " + token2() } });
          } catch (e) {
          }
        }
        try {
          await idbDel2(imageId);
        } catch (e) {
        }
        dropImageFromVisit2(visitId, imageId, kind);
        dequeue2(imageId);
        remount2(visitId, kind);
        return { ok: true };
      }
      var urlCache = {};
      var obs = null;
      window.__vetoraVisitImages = {
        add,
        remove,
        flush,
        signedUrl,
        compress,
        pathFor: pathFor2,
        queue: queue2,
        mount: mount2,
        watch: watch2,
        _idbGet: idbGet2,
        _visitById: visitById2,
        BUCKET
      };
      try {
        window.addEventListener("online", function() {
          flush();
        });
        setInterval(function() {
          if (queue2().length) flush();
        }, 6e4);
      } catch (e) {
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch2);
      else watch2();
    } catch (e) {
    }
  })();
})();
