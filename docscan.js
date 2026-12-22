/* =====================================================================
   DocScan — scaner de documente în pagină (fără biblioteci externe)
   • cameră live, chenar care urmărește foaia, poză automată când stă nemișcată
   • colțuri reglabile cu degetul, îndreptare (perspectivă), fundal albit
   • Couleur / Noir & blanc, mai multe pagini → [{data, w, h}] ca la compressPhoto
   • fără cameră live (permisiune refuzată, iframe fără acces): poză din aparat / galerie
   ===================================================================== */
(function () {
  'use strict';
  const MAX_OUT = 1600, JPEG_Q = 0.8, DET_W = 220;
  let S = null; // starea sesiunii

  const el = (tag, css, html) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (html !== undefined) e.innerHTML = html; return e; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* ---------- detectarea foii (imagine mică, gri) ---------- */
  function detectQuad(gray, w, h) {
    // 1. netezire (2 × box 3x3)
    let a = gray, b = new Float32Array(w * h);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; s += a[yy * w + xx]; n++; } }
        b[y * w + x] = s / n;
      }
      const t = a; a = b; b = t === gray ? new Float32Array(w * h) : t;
    }
    // 2. prag Otsu (foaia e mai deschisă decât fundalul)
    const hist = new Float64Array(256); for (let i = 0; i < w * h; i++) hist[Math.min(255, a[i] | 0)]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sB = 0, wB = 0, best = 0, thr = 128; const tot = w * h;
    for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; thr = i; } }
    // 3. cea mai mare zonă luminoasă legată
    const lab = new Int32Array(w * h).fill(0), stack = new Int32Array(w * h);
    let bestId = 0, bestN = 0, bestTouch = 0, id = 0;
    for (let i = 0; i < w * h; i++) {
      if (lab[i] || a[i] <= thr) continue;
      id++; let sp = 0, n = 0, touch = 0; stack[sp++] = i; lab[i] = id;
      while (sp) {
        const p = stack[--sp]; n++; const x = p % w, y = (p / w) | 0;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touch++;
        if (x > 0 && !lab[p - 1] && a[p - 1] > thr) { lab[p - 1] = id; stack[sp++] = p - 1; }
        if (x < w - 1 && !lab[p + 1] && a[p + 1] > thr) { lab[p + 1] = id; stack[sp++] = p + 1; }
        if (y > 0 && !lab[p - w] && a[p - w] > thr) { lab[p - w] = id; stack[sp++] = p - w; }
        if (y < h - 1 && !lab[p + w] && a[p + w] > thr) { lab[p + w] = id; stack[sp++] = p + w; }
      }
      if (n > bestN) { bestN = n; bestId = id; bestTouch = touch; }
    }
    if (!bestId || bestN < 0.08 * tot || bestN > 0.97 * tot) return null;
    // 4. colțurile: punctele extreme pe diagonale
    let tl = null, tr = null, br = null, bl = null, mTL = 1e9, mTR = -1e9, mBR = -1e9, mBL = 1e9;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (lab[y * w + x] !== bestId) continue;
      const s = x + y, d = x - y;
      if (s < mTL) { mTL = s; tl = [x, y]; } if (s > mBR) { mBR = s; br = [x, y]; }
      if (d > mTR) { mTR = d; tr = [x, y]; } if (d < mBL) { mBL = d; bl = [x, y]; }
    }
    const q = [tl, tr, br, bl];
    const area = Math.abs((q[0][0] * q[1][1] - q[1][0] * q[0][1]) + (q[1][0] * q[2][1] - q[2][0] * q[1][1]) + (q[2][0] * q[3][1] - q[3][0] * q[2][1]) + (q[3][0] * q[0][1] - q[0][0] * q[3][1])) / 2;
    if (area < 0.1 * tot) return null;
    // foaia care atinge mult marginile = probabil fundal deschis, nu foaie
    if (bestTouch > 0.6 * (w + h)) return null;
    return q;
  }
  function quadFromCanvas(cv) {
    const s = DET_W / cv.width, w = DET_W, h = Math.max(8, Math.round(cv.height * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    const q = detectQuad(g, w, h);
    return q ? q.map(p => [p[0] / s, p[1] / s]) : null;
  }
  const defaultQuad = (W, H) => [[W * 0.08, H * 0.08], [W * 0.92, H * 0.08], [W * 0.92, H * 0.92], [W * 0.08, H * 0.92]];

  /* ---------- îndreptare (omografie) ---------- */
  function homography(src, dst) { // mapează dst → src
    const A = [], B = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = dst[i], [u, v] = src[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v);
    }
    for (let c = 0; c < 8; c++) { // eliminare Gauss
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; }
    }
    const h = B.map((v, i) => v / A[i][i]); h.push(1); return h;
  }
  function warp(srcCv, q) {
    let W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), H = Math.max(dist(q[0], q[3]), dist(q[1], q[2]));
    const s = Math.min(1, MAX_OUT / Math.max(W, H)); W = Math.max(50, Math.round(W * s)); H = Math.max(50, Math.round(H * s));
    const sd = srcCv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, srcCv.width, srcCv.height), sp = sd.data, sw = srcCv.width, sh = srcCv.height;
    const hm = homography(q, [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]]);
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const ox = out.getContext('2d'), od = ox.createImageData(W, H), op = od.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const z = hm[6] * x + hm[7] * y + 1, u = (hm[0] * x + hm[1] * y + hm[2]) / z, v = (hm[3] * x + hm[4] * y + hm[5]) / z;
      const x0 = Math.max(0, Math.min(sw - 2, u | 0)), y0 = Math.max(0, Math.min(sh - 2, v | 0)), fx = Math.min(1, Math.max(0, u - x0)), fy = Math.min(1, Math.max(0, v - y0));
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) op[o + k] = (sp[i00 + k] * (1 - fx) + sp[i10 + k] * fx) * (1 - fy) + (sp[i01 + k] * (1 - fx) + sp[i11 + k] * fx) * fy;
      op[o + 3] = 255;
    }
    ox.putImageData(od, 0, 0); return out;
  }

  /* ---------- „scan”: fundal alb, text clar ---------- */
  function enhance(cv, mode) {
    const W = cv.width, H = cv.height, ctx = cv.getContext('2d', { willReadFrequently: true }), d = ctx.getImageData(0, 0, W, H), p = d.data;
    // luminozitatea hârtiei pe zone: imagine mică, maxim local (hârtia), apoi netezire
    const gw = Math.max(8, Math.round(W / 24)), gh = Math.max(8, Math.round(H / 24));
    const sm = document.createElement('canvas'); sm.width = gw; sm.height = gh;
    const sx = sm.getContext('2d', { willReadFrequently: true }); sx.drawImage(cv, 0, 0, gw, gh);
    const sp = sx.getImageData(0, 0, gw, gh).data, L = new Float32Array(gw * gh * 3);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let k = 0; k < 3; k++) {
      let m = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = Math.min(gh - 1, Math.max(0, y + dy)), xx = Math.min(gw - 1, Math.max(0, x + dx)); m = Math.max(m, sp[(yy * gw + xx) * 4 + k]); }
      L[(y * gw + x) * 3 + k] = m;
    }
    for (let pass = 0; pass < 2; pass++) { const T = L.slice(); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let k = 0; k < 3; k++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= gh || xx >= gw) continue; s += T[(yy * gw + xx) * 3 + k]; n++; } L[(y * gw + x) * 3 + k] = s / n; } }
    const bw = mode === 'bw';
    for (let y = 0; y < H; y++) {
      const gy = Math.min(gh - 1.001, Math.max(0, (y + 0.5) / H * gh - 0.5)), y0 = gy | 0, fy = gy - y0;
      for (let x = 0; x < W; x++) {
        const gx = Math.min(gw - 1.001, Math.max(0, (x + 0.5) / W * gw - 0.5)), x0 = gx | 0, fx = gx - x0, o = (y * W + x) * 4;
        const n = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          const a = L[(y0 * gw + x0) * 3 + k], b = L[(y0 * gw + x0 + 1) * 3 + k], c = L[((y0 + 1) * gw + x0) * 3 + k], e = L[((y0 + 1) * gw + x0 + 1) * 3 + k];
          const bg = Math.max(30, (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy);
          n[k] = Math.min(1, p[o + k] / bg);
        }
        if (bw) {
          let g = 0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2];
          g = g > 0.88 ? 1 : Math.pow(Math.max(0, (g - 0.25) / 0.63), 1.6);
          p[o] = p[o + 1] = p[o + 2] = g * 255;
        } else {
          for (let k = 0; k < 3; k++) { let v = n[k]; v = v > 0.92 ? 1 : Math.pow(v / 0.92, 1.35); p[o + k] = v * 255; }
        }
      }
    }
    const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').putImageData(d, 0, 0); return out;
  }

  /* ---------- interfața ---------- */
  const BTN = 'border:0;border-radius:999px;font:700 15px system-ui,-apple-system,sans-serif;padding:11px 18px;cursor:pointer';
  function ui() {
    const root = el('div', 'position:fixed;inset:0;z-index:5000;background:#000;color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;touch-action:none;user-select:none;-webkit-user-select:none');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Numériser un document');
    const top = el('div', 'display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;position:relative;z-index:2');
    const close = el('button', 'width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.15);color:#fff;font-size:20px;cursor:pointer', '✕'); close.setAttribute('aria-label', 'Fermer');
    const title = el('div', 'flex:1;text-align:center;font-size:14px;font-weight:600;background:rgba(0,0,0,.45);border-radius:999px;padding:7px 12px', '');
    const done = el('button', 'min-width:40px;height:40px;border-radius:20px;border:0;background:#2D7FF9;color:#fff;font-size:15px;font-weight:700;padding:0 12px;cursor:pointer;display:none', '✓');
    done.setAttribute('aria-label', 'Terminer');
    top.append(close, title, done);
    const stage = el('div', 'flex:1;position:relative;overflow:hidden');
    const bottom = el('div', 'padding:12px 14px calc(16px + env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:12px;position:relative;z-index:2');
    root.append(top, stage, bottom); document.body.appendChild(root);
    close.onclick = () => finish(false); done.onclick = () => finish(true);
    return { root, title, done, stage, bottom };
  }
  function setDone() { const n = S.pages.length; S.u.done.style.display = n ? '' : 'none'; S.u.done.textContent = n ? '✓ ' + n : '✓'; }

  function open(cb) {
    if (S) return;
    S = { cb, pages: [], u: ui(), stream: null, raf: 0 };
    startCamera();
  }
  function stopCamera() { if (S && S.stream) { S.stream.getTracks().forEach(t => t.stop()); S.stream = null; } if (S) cancelAnimationFrame(S.raf), clearTimeout(S.tmr); }
  function finish(ok) {
    if (!S) return;
    stopCamera(); const pages = S.pages, cb = S.cb; S.u.root.remove(); S = null;
    if (ok && pages.length && cb) cb(pages);
  }

  /* camera live */
  async function startCamera() {
    const u = S.u; u.stage.innerHTML = ''; u.bottom.innerHTML = ''; setDone();
    u.title.textContent = 'Placez le document dans le cadre';
    let stream = null;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { return photoMode(true); }
    if (!S) { stream.getTracks().forEach(t => t.stop()); return; }
    S.stream = stream;
    const video = el('video', 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000');
    video.setAttribute('playsinline', ''); video.muted = true; video.srcObject = stream;
    const ov = el('canvas', 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none');
    u.stage.append(video, ov);
    try { await video.play(); } catch (e) {}
    let auto = true; try { auto = localStorage.getItem('vt_scan_auto') !== '0'; } catch (e) {}
    const autoB = el('button', BTN + ';background:rgba(255,255,255,.18);color:#fff;padding:7px 14px;font-size:13px');
    const paintAuto = () => { autoB.textContent = auto ? 'Auto ✓' : 'Manuel'; };
    autoB.onclick = () => { auto = !auto; paintAuto(); try { localStorage.setItem('vt_scan_auto', auto ? '1' : '0'); } catch (e) {} };
    paintAuto();
    const row = el('div', 'display:flex;align-items:center;justify-content:space-between;width:100%;max-width:420px');
    const gal = el('button', BTN + ';background:rgba(255,255,255,.18);color:#fff;padding:9px 12px;font-size:13px', 'Galerie');
    gal.onclick = () => { stopCamera(); photoMode(false); };
    const shutter = el('button', 'width:74px;height:74px;border-radius:50%;border:5px solid rgba(255,255,255,.5);background:#fff;cursor:pointer;background-clip:padding-box');
    shutter.setAttribute('aria-label', 'Prendre la photo');
    const thumb = el('div', 'width:56px;height:56px;border-radius:10px;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;font-size:12px;overflow:hidden');
    if (S.pages.length) thumb.innerHTML = '<img src="' + S.pages[S.pages.length - 1].data + '" style="width:100%;height:100%;object-fit:cover" alt="">';
    row.append(gal, shutter, thumb);
    u.bottom.append(autoB, row);
    const fr = document.createElement('canvas');
    let quad = null, smooth = null, still = 0, lastDet = 0, busy = false; const t0 = performance.now();
    const capture = () => {
      if (busy || !video.videoWidth) return; busy = true;
      fr.width = video.videoWidth; fr.height = video.videoHeight; fr.getContext('2d').drawImage(video, 0, 0);
      const q = smooth ? smooth.map(p => p.slice()) : (quadFromCanvas(fr) || defaultQuad(fr.width, fr.height));
      try { navigator.vibrate && navigator.vibrate(40); } catch (e) {}
      stopCamera(); adjust(fr, q);
    };
    shutter.onclick = capture;
    const loop = t => {
      if (!S || !S.stream) return;
      S.raf = requestAnimationFrame(loop);
      if (!video.videoWidth || t - lastDet < 110) return; lastDet = t;
      const vw = video.videoWidth, vh = video.videoHeight;
      const det = document.createElement('canvas'), s = DET_W / vw; det.width = DET_W; det.height = Math.round(vh * s);
      det.getContext('2d').drawImage(video, 0, 0, det.width, det.height);
      quad = quadFromCanvas(det); if (quad) quad = quad.map(p => [p[0] / s, p[1] / s]);
      if (quad && smooth) { const mv = Math.max(...quad.map((p, i) => dist(p, smooth[i]))) / vw; still = mv < 0.018 ? still + 1 : 0; smooth = smooth.map((p, i) => [p[0] * 0.55 + quad[i][0] * 0.45, p[1] * 0.55 + quad[i][1] * 0.45]); }
      else { smooth = quad; still = 0; }
      // desenul chenarului (coordonatele video → ecran, object-fit: contain)
      const r = ov.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      if (ov.width !== Math.round(r.width * dpr)) { ov.width = Math.round(r.width * dpr); ov.height = Math.round(r.height * dpr); }
      const k = Math.min(r.width / vw, r.height / vh), ox = (r.width - vw * k) / 2, oy = (r.height - vh * k) / 2;
      const c = ov.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
      if (smooth) {
        c.beginPath(); smooth.forEach((p, i) => { const X = ox + p[0] * k, Y = oy + p[1] * k; i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath();
        c.fillStyle = 'rgba(45,127,249,.28)'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2D7FF9'; c.stroke();
        S.u.title.textContent = auto ? (still > 4 ? 'Ne bougez plus…' : 'Document détecté') : 'Document détecté · appuyez sur le bouton';
        if (auto && still >= 9 && performance.now() - t0 > 1800) capture();
      } else S.u.title.textContent = 'Placez le document dans le cadre';
    };
    S.raf = requestAnimationFrame(loop);
  }

  /* fără cameră live: poză din aparat sau galerie */
  function photoMode(noLive) {
    const u = S.u; u.stage.innerHTML = ''; u.bottom.innerHTML = ''; setDone();
    u.title.textContent = noLive ? 'Caméra directe indisponible : prenez une photo' : 'Choisissez une photo';
    const box = el('div', 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;text-align:center');
    const mk = (txt, cap) => { const l = el('label', BTN + ';background:#fff;color:#111;display:inline-block;min-width:220px', txt); const i = el('input'); i.type = 'file'; i.accept = 'image/*'; if (cap) i.setAttribute('capture', 'environment'); i.style.display = 'none'; l.appendChild(i);
      i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; loadFile(f); }; return l; };
    box.append(mk('📷 Prendre une photo', true), mk('🖼 Galerie / Fichier', false));
    if (!noLive) { const back = el('button', BTN + ';background:rgba(255,255,255,.18);color:#fff', '← Caméra'); back.onclick = startCamera; box.append(back); }
    u.stage.appendChild(box);
  }
  function loadFile(f) {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => {
      const s = Math.min(1, 2400 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      adjust(cv, quadFromCanvas(cv) || defaultQuad(cv.width, cv.height));
    }; img.src = r.result; };
    r.readAsDataURL(f);
  }

  /* reglarea colțurilor */
  function adjust(src, q) {
    const u = S.u; u.stage.innerHTML = ''; u.bottom.innerHTML = ''; setDone();
    u.title.textContent = 'Ajustez les coins si besoin';
    const cv = el('canvas', 'position:absolute;inset:0;width:100%;height:100%;touch-action:none');
    u.stage.appendChild(cv);
    let geo = null, drag = -1;
    const draw = () => {
      const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const k = Math.min((r.width - 24) / src.width, (r.height - 24) / src.height), ox = (r.width - src.width * k) / 2, oy = (r.height - src.height * k) / 2;
      geo = { k, ox, oy };
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
      c.drawImage(src, ox, oy, src.width * k, src.height * k);
      const P = q.map(p => [ox + p[0] * k, oy + p[1] * k]);
      c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath();
      c.fillStyle = 'rgba(45,127,249,.22)'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#2D7FF9'; c.stroke();
      P.forEach((p, i) => { c.beginPath(); c.arc(p[0], p[1], drag === i ? 17 : 13, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#2D7FF9'; c.stroke(); });
    };
    const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - geo.ox) / geo.k, (e.clientY - r.top - geo.oy) / geo.k]; };
    cv.addEventListener('pointerdown', e => { const p = pos(e); let bi = -1, bd = 1e9; q.forEach((c, i) => { const d = dist(c, p) * geo.k; if (d < bd) { bd = d; bi = i; } }); if (bd < 48) { drag = bi; cv.setPointerCapture(e.pointerId); draw(); } });
    cv.addEventListener('pointermove', e => { if (drag < 0) return; const p = pos(e); q[drag] = [Math.max(0, Math.min(src.width, p[0])), Math.max(0, Math.min(src.height, p[1]))]; draw(); });
    const up = () => { if (drag >= 0) { drag = -1; draw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const onR = () => S && draw(); window.addEventListener('resize', onR);
    requestAnimationFrame(draw);
    const row = el('div', 'display:flex;gap:10px;justify-content:center;width:100%;flex-wrap:wrap');
    const again = el('button', BTN + ';background:rgba(255,255,255,.18);color:#fff', '↺ Reprendre');
    const ok = el('button', BTN + ';background:#2D7FF9;color:#fff', 'Valider');
    again.onclick = () => { window.removeEventListener('resize', onR); startCamera(); };
    ok.onclick = () => {
      window.removeEventListener('resize', onR);
      u.title.textContent = 'Traitement…'; ok.disabled = again.disabled = true;
      setTimeout(() => { const w = warp(src, q); review(w); }, 30);
    };
    row.append(again, ok); u.bottom.appendChild(row);
  }

  /* rezultatul: Couleur / Noir & blanc, pagină nouă, gata */
  function review(warped) {
    const u = S.u; u.stage.innerHTML = ''; u.bottom.innerHTML = ''; setDone();
    let mode = 'color'; try { mode = localStorage.getItem('vt_scan_mode') || 'color'; } catch (e) {}
    const cache = {};
    const img = el('img', 'position:absolute;inset:12px;width:calc(100% - 24px);height:calc(100% - 24px);object-fit:contain;background:#222;border-radius:6px');
    img.alt = 'Aperçu du document';
    u.stage.appendChild(img);
    const render = () => { u.title.textContent = 'Aperçu'; if (!cache[mode]) cache[mode] = enhance(warped, mode); img.src = cache[mode].toDataURL('image/jpeg', 0.85); seg(); };
    const segRow = el('div', 'display:flex;background:rgba(255,255,255,.15);border-radius:999px;padding:3px');
    const sb = (m, t) => { const b = el('button', BTN + ';padding:7px 16px;font-size:13px;color:#fff;background:transparent', t); b.onclick = () => { mode = m; try { localStorage.setItem('vt_scan_mode', m); } catch (e) {} render(); }; b.dataset.m = m; return b; };
    const seg = () => segRow.querySelectorAll('button').forEach(b => { const on = b.dataset.m === mode; b.style.background = on ? '#fff' : 'transparent'; b.style.color = on ? '#111' : '#fff'; });
    segRow.append(sb('color', 'Couleur'), sb('bw', 'Noir & blanc'), sb('orig', 'Original'));
    const row = el('div', 'display:flex;gap:10px;justify-content:center;width:100%;flex-wrap:wrap');
    const again = el('button', BTN + ';background:rgba(255,255,255,.18);color:#fff', '↺ Reprendre');
    const more = el('button', BTN + ';background:rgba(255,255,255,.9);color:#111', '+ Page');
    const fin = el('button', BTN + ';background:#2D7FF9;color:#fff', '✓ Terminer');
    const keep = () => { const c = cache[mode]; S.pages.push({ data: c.toDataURL('image/jpeg', JPEG_Q), w: c.width, h: c.height }); };
    again.onclick = startCamera;
    more.onclick = () => { keep(); startCamera(); };
    fin.onclick = () => { keep(); finish(true); };
    row.append(again, more, fin);
    u.bottom.append(segRow, row);
    cache.orig = warped;
    setTimeout(render, 20);
  }

  window.DocScan = { open, _detect: quadFromCanvas, _warp: warp, _enhance: enhance };
})();
