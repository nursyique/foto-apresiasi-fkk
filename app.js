/* Photobooth Majlis Apresiasi FKK 2026 — static web app, no login, no build step. */
(() => {
  "use strict";

  const CFG = Object.assign(
    { UPLOAD_URL: "", FILE_PREFIX: "FKK_Apresiasi2026", JPEG_QUALITY: 0.92, COUNTDOWN: 3, QR_URL: "" },
    window.APP_CONFIG || {}
  );

  // The frame PNG and its see-through window, in the PNG's own pixels.
  // The window reaches slightly under the soft border so no gap shows.
  const FRAME = { src: "assets/frame-portrait.png", size: [1125, 2000], win: [36, 553, 1089, 1751] };
  const OUTPUT_LONG_SIDE = 2000; // final photo: 1125 x 2000

  const $ = (id) => document.getElementById(id);
  const el = {
    screens: document.querySelectorAll(".screen"),
    stage: $("stage"), win: $("win"), video: $("video"), zoom: $("zoom"),
    countdown: $("countdown"), flash: $("flash"), camError: $("camError"),
    shutter: $("shutterBtn"), flip: $("flipBtn"),
    fileInput: $("fileInput"), homeFileInput: $("homeFileInput"),
    resultImg: $("resultImg"), status: $("uploadStatus"), iosSaveHint: $("iosSaveHint"),
    download: $("downloadBtn"), share: $("shareBtn"),
    canvas: $("canvas"), installBtn: $("installBtn"), iosHint: $("iosHint"), queueInfo: $("queueInfo"),
  };

  const state = {
    facing: "user", stream: null, busy: false, zoom: 1,
    blob: null, url: null, name: "", canShare: false,
  };

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Place a source (srcW x srcH) inside a box: zoom 0 = whole picture fits, 1 = fills box.
  function placeIn(bw, bh, srcW, srcH, zoom) {
    const fit = Math.min(bw / srcW, bh / srcH), fill = Math.max(bw / srcW, bh / srcH);
    const s = fit + (fill - fit) * zoom;
    return { x: (bw - srcW * s) / 2, y: (bh - srcH * s) / 2, w: srcW * s, h: srcH * s };
  }

  // ---------- Frame ----------
  const frameImg = new Image();
  frameImg.src = FRAME.src;
  const frameReady = () => frameImg.complete && frameImg.naturalWidth
    ? Promise.resolve(frameImg)
    : new Promise((res, rej) => { frameImg.onload = () => res(frameImg); frameImg.onerror = rej; });

  // ---------- Screens ----------
  const active = (id) => $(id).classList.contains("active");
  function show(id) {
    el.screens.forEach((s) => s.classList.toggle("active", s.id === id));
    if (id === "camera") requestAnimationFrame(fitStage);
    if (id === "home") updateQueueInfo();
  }

  // ---------- Live preview layout ----------
  function fitStage() {
    const wrap = el.stage.parentElement, cs = getComputedStyle(wrap);
    const availW = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const [fw, fh] = FRAME.size, ratio = fw / fh;
    let w = availW, h = w / ratio;
    if (h > availH) { h = availH; w = h * ratio; }
    el.stage.style.width = Math.floor(w) + "px";
    el.stage.style.height = Math.floor(h) + "px";
    const [x1, y1, x2, y2] = FRAME.win;
    Object.assign(el.win.style, {
      left: (x1 / fw) * 100 + "%", top: (y1 / fh) * 100 + "%",
      width: ((x2 - x1) / fw) * 100 + "%", height: ((y2 - y1) / fh) * 100 + "%",
    });
    layoutVideo();
  }

  function layoutVideo() {
    const v = el.video;
    if (!v.videoWidth) return;
    const r = placeIn(el.win.clientWidth, el.win.clientHeight, v.videoWidth, v.videoHeight, state.zoom);
    Object.assign(v.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
  }
  window.addEventListener("resize", () => { if (active("camera")) fitStage(); });

  // ---------- Camera ----------
  function stopCamera() {
    if (state.stream) state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
    el.video.srcObject = null;
  }

  async function startCamera() {
    stopCamera();
    el.camError.classList.add("hidden");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      el.camError.classList.remove("hidden");
      return;
    }
    // Ask for the sensor's natural 4:3 picture; forcing a tall shape makes
    // many phones crop the sensor, which looks zoomed in.
    const tries = [
      { video: { facingMode: { ideal: state.facing }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false },
      { video: { facingMode: state.facing }, audio: false },
      { video: true, audio: false },
    ];
    for (const c of tries) {
      try { state.stream = await navigator.mediaDevices.getUserMedia(c); break; }
      catch (e) { state.stream = null; }
    }
    if (!state.stream) { el.camError.classList.remove("hidden"); return; }
    if (!active("camera")) { stopCamera(); return; } // user left while we waited
    el.video.srcObject = state.stream;
    const track = state.stream.getVideoTracks()[0];
    const settings = track.getSettings ? track.getSettings() : {};
    const front = settings.facingMode ? settings.facingMode === "user" : state.facing === "user";
    el.video.classList.toggle("mirror", front);
    try { await el.video.play(); } catch (e) { /* autoplay attrs cover this */ }
    layoutVideo();
  }

  function openCamera() {
    show("camera");
    startCamera();
  }

  // ---------- Compose photo + frame ----------
  async function compose(source, srcW, srcH, mirror, zoom) {
    const frame = await frameReady();
    const scale = OUTPUT_LONG_SIDE / Math.max(frame.naturalWidth, frame.naturalHeight);
    const W = Math.round(frame.naturalWidth * scale), H = Math.round(frame.naturalHeight * scale);
    const c = el.canvas;
    c.width = W; c.height = H;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);

    const k = W / FRAME.size[0];
    const [x1, y1, x2, y2] = FRAME.win;
    const bx = x1 * k, by = y1 * k, bw = (x2 - x1) * k, bh = (y2 - y1) * k;
    const r = placeIn(bw, bh, srcW, srcH, zoom);
    const X = (x, w) => (mirror ? W - x - w : x); // mirror around the canvas centre

    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
    if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    // When zoomed out, fill the empty space with a dark blurred copy
    // (shrink-then-stretch blurs on every browser, unlike ctx.filter on Safari).
    if (r.w < bw - 1 || r.h < bh - 1) {
      const f = placeIn(bw, bh, srcW, srcH, 1);
      const tiny = document.createElement("canvas");
      tiny.width = 40; tiny.height = Math.max(1, Math.round(40 * srcH / srcW));
      const tctx = tiny.getContext("2d");
      tctx.drawImage(source, 0, 0, tiny.width, tiny.height);
      tctx.fillStyle = "rgba(0,0,0,.35)";
      tctx.fillRect(0, 0, tiny.width, tiny.height);
      ctx.drawImage(tiny, X(bx + f.x, f.w), by + f.y, f.w, f.h);
    }
    ctx.drawImage(source, X(bx + r.x, r.w), by + r.y, r.w, r.h);
    ctx.restore();

    ctx.drawImage(frame, 0, 0, W, H);
    return new Promise((res) => c.toBlob(res, "image/jpeg", CFG.JPEG_QUALITY));
  }

  function fileName() {
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
    return `${CFG.FILE_PREFIX}_${stamp}_${Math.random().toString(36).slice(2, 6)}.jpg`;
  }

  async function capture() {
    if (state.busy || !state.stream || !el.video.videoWidth) return;
    state.busy = true;
    el.shutter.disabled = true;
    try {
      for (let i = CFG.COUNTDOWN; i > 0; i--) {
        el.countdown.textContent = i;
        el.countdown.classList.remove("hidden");
        el.countdown.style.animation = "none"; void el.countdown.offsetWidth; el.countdown.style.animation = "";
        await sleep(1000);
        if (!active("camera")) return;
      }
      el.countdown.classList.add("hidden");
      el.flash.classList.remove("go"); void el.flash.offsetWidth; el.flash.classList.add("go");
      const v = el.video;
      const blob = await compose(v, v.videoWidth, v.videoHeight, v.classList.contains("mirror"), state.zoom);
      showResult(blob);
    } finally {
      el.countdown.classList.add("hidden");
      el.shutter.disabled = false;
      state.busy = false;
    }
  }

  async function fromFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      // Gallery photos always fill the window (zoom 1)
      showResult(await compose(img, img.naturalWidth, img.naturalHeight, false, 1));
    } catch (e) {
      alert("Gambar tidak dapat dibuka. Sila cuba gambar lain.");
    } finally {
      URL.revokeObjectURL(url);
      input.value = "";
    }
  }

  // ---------- Result ----------
  function showResult(blob) {
    stopCamera();
    if (state.url) URL.revokeObjectURL(state.url);
    state.blob = blob;
    state.name = fileName();
    state.url = URL.createObjectURL(blob);
    el.resultImg.src = state.url;

    const f = new File([blob], state.name, { type: "image/jpeg" });
    state.canShare = !!(navigator.canShare && navigator.canShare({ files: [f] }));
    el.share.classList.toggle("hidden", !state.canShare);
    // iPhone/iPad: the share sheet's "Save Image" is the only way into Photos.
    if (isIOS && state.canShare) {
      el.download.textContent = "📥 Simpan ke Foto";
      el.share.classList.add("hidden");
    }
    el.iosSaveHint.classList.toggle("hidden", !isIOS);
    show("result");
    queueUpload(blob, state.name);
  }

  function download() {
    if (!state.url) return;
    if (isIOS && state.canShare) return share();
    const a = document.createElement("a");
    a.href = state.url;
    a.download = state.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function share() {
    if (!state.blob) return;
    const file = new File([state.blob], state.name, { type: "image/jpeg" });
    try {
      await navigator.share({ files: [file], title: "Apresiasi FKK 2026", text: "Majlis Apresiasi Fakulti Kejuruteraan Kimia 2026" });
    } catch (e) { /* cancelled */ }
  }

  // ---------- Upload queue (IndexedDB: survives offline / app close) ----------
  const DB = "photobooth-fkk", STORE = "queue";
  let dbp = null;
  function db() {
    return dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "name" });
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbp = null; rej(r.error); };
    }));
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  }
  const qAdd = (item) => tx("readwrite", (s) => s.put(item));
  const qDel = (name) => tx("readwrite", (s) => s.delete(name));
  const qAll = () => tx("readonly", (s) => s.getAll());

  function setStatus(text, cls) {
    el.status.textContent = text;
    el.status.className = "status" + (cls ? " " + cls : "");
  }
  const statusFor = (name, text, cls) => { if (state.name === name) setStatus(text, cls); };

  function toBase64(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(",")[1]);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }

  async function uploadOne(item) {
    const body = JSON.stringify({ filename: item.name, data: await toBase64(item.blob) });
    let r;
    try {
      // text/plain = no CORS preflight (Apps Script can't answer one)
      r = await fetch(CFG.UPLOAD_URL, { method: "POST", body, headers: { "Content-Type": "text/plain;charset=utf-8" }, redirect: "follow" });
    } catch (e) {
      if (!navigator.onLine) throw e;
      // Some browsers can't read Apps Script's redirected reply: send opaquely and trust it.
      await fetch(CFG.UPLOAD_URL, { method: "POST", body, mode: "no-cors" });
      return;
    }
    const j = await r.json().catch(() => ({ ok: r.ok }));
    if (!j.ok) throw new Error(j.error || "upload failed");
  }

  let uploading = Promise.resolve();
  function queueUpload(blob, name) {
    if (!CFG.UPLOAD_URL) { setStatus(""); return; }
    setStatus("☁️ Menyimpan ke Google Drive…");
    uploading = uploading.then(async () => {
      try { await qAdd({ name, blob, t: Date.now() }); } catch (e) { /* private mode: try direct */ }
      if (!navigator.onLine) {
        statusFor(name, "📴 Tiada internet. Gambar akan dihantar ke Google Drive bila talian pulih.", "warn");
        return;
      }
      try {
        await uploadOne({ name, blob });
        await qDel(name).catch(() => {});
        statusFor(name, "✅ Gambar telah disimpan ke Google Drive.", "ok");
      } catch (e) {
        statusFor(name, "⏳ Gagal dihantar. Akan dicuba semula secara automatik.", "warn");
      }
    });
    return uploading;
  }

  let flushing = false;
  async function flushQueue() {
    if (flushing || !CFG.UPLOAD_URL || !navigator.onLine) return;
    flushing = true;
    try {
      await uploading;
      for (const it of (await qAll()) || []) {
        try {
          await uploadOne(it);
          await qDel(it.name);
          statusFor(it.name, "✅ Gambar telah disimpan ke Google Drive.", "ok");
        } catch (e) { break; }
      }
    } catch (e) { /* ignore */ }
    flushing = false;
    updateQueueInfo();
  }

  async function updateQueueInfo() {
    try {
      const n = ((await qAll()) || []).length;
      el.queueInfo.textContent = n ? `⏳ ${n} gambar menunggu untuk dihantar ke Google Drive.` : "";
      el.queueInfo.classList.toggle("hidden", !n);
    } catch (e) { /* ignore */ }
  }
  window.addEventListener("online", flushQueue);
  setInterval(flushQueue, 60000);

  // ---------- QR code for guests ----------
  function appUrl() {
    if (CFG.QR_URL) return CFG.QR_URL;
    const u = new URL(location.href);
    u.hash = ""; u.search = "";
    u.pathname = u.pathname.replace(/index\.html$/, "");
    return u.toString();
  }
  function openQr() {
    const url = appUrl();
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    $("qrCode").innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
    $("qrUrl").textContent = url;
    show("qr");
  }
  async function copyLink() {
    const btn = $("copyBtn");
    try { await navigator.clipboard.writeText(appUrl()); btn.textContent = "✅ Disalin"; }
    catch (e) { prompt("Salin link ini:", appUrl()); }
    setTimeout(() => { btn.textContent = "🔗 Salin Link"; }, 2000);
  }

  // ---------- Install (PWA) ----------
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    el.installBtn.classList.remove("hidden");
  });
  el.installBtn.addEventListener("click", async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => {});
    deferredPrompt = null;
    el.installBtn.classList.add("hidden");
  });
  window.addEventListener("appinstalled", () => el.installBtn.classList.add("hidden"));
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (isIOS && !standalone) el.iosHint.classList.remove("hidden");
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // ---------- Events ----------
  $("startBtn").addEventListener("click", openCamera);
  $("qrBtn").addEventListener("click", openQr);
  $("qrBack").addEventListener("click", () => show("home"));
  $("printBtn").addEventListener("click", () => window.print());
  $("copyBtn").addEventListener("click", copyLink);
  $("backBtn").addEventListener("click", () => { stopCamera(); show("home"); });
  $("homeTop").addEventListener("click", () => show("home"));
  $("retakeBtn").addEventListener("click", openCamera);
  $("retakeTop").addEventListener("click", openCamera);
  el.shutter.addEventListener("click", capture);
  el.flip.addEventListener("click", () => { state.facing = state.facing === "user" ? "environment" : "user"; startCamera(); });
  el.zoom.value = state.zoom * 100; // browsers may restore an old slider value
  el.zoom.addEventListener("input", () => { state.zoom = el.zoom.value / 100; layoutVideo(); });
  el.video.addEventListener("loadedmetadata", layoutVideo);
  el.video.addEventListener("resize", layoutVideo);
  el.fileInput.addEventListener("change", () => fromFile(el.fileInput));
  el.homeFileInput.addEventListener("change", () => fromFile(el.homeFileInput));
  el.download.addEventListener("click", download);
  el.share.addEventListener("click", share);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCamera();
    else if (active("camera")) startCamera();
  });
  // Space/Enter = shutter (handy with a Bluetooth remote at a booth)
  document.addEventListener("keydown", (e) => {
    if ((e.code === "Space" || e.code === "Enter") && active("camera")) { e.preventDefault(); capture(); }
  });

  updateQueueInfo();
  flushQueue();
})();
