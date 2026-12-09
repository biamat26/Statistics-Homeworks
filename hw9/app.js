(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));
  const clampNum = (v, lo, hi, d) => { const x = +v; return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  const card = (l, v, h = "") => `<div class="card"><div class="label">${l}</div><div class="value">${v}</div>${h ? `<div class="hint">${h}</div>` : ""}</div>`;
  const f = (v, d = 4) => (Number.isFinite(v) ? (Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-4 && v !== 0) ? v.toExponential(d - 1) : (+v.toFixed(d)).toString()) : "—");

  // ---------------------------------------------------------------------
  // Generic plot: numeric axes (linear or log10), series of lines / dots / bars
  // ---------------------------------------------------------------------
  function plot(cv, o) {
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h);
    ctx.font = "11px ui-monospace, Consolas, monospace";
    const m = { l: o.ml ?? 52, r: 12, t: 12, b: 28 };
    const tx = (v) => (o.xLog ? Math.log10(v) : v), ty = (v) => (o.yLog ? Math.log10(v) : v);
    const x0 = tx(o.xMin), x1 = tx(o.xMax), y0 = ty(o.yMin), y1 = ty(o.yMax);
    const X = (v) => m.l + ((tx(v) - x0) / (x1 - x0)) * (w - m.l - m.r);
    const Y = (v) => h - m.b - ((ty(v) - y0) / (y1 - y0)) * (h - m.t - m.b);
    // grid
    ctx.strokeStyle = css("--border"); ctx.fillStyle = css("--muted"); ctx.lineWidth = 1;
    const yt = o.yTicks || niceTicks(o.yMin, o.yMax, o.yLog);
    ctx.textAlign = "right";
    for (const v of yt) { const y = Y(v); ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke(); ctx.fillText(tickLabel(v, o.yLog), m.l - 6, y + 4); }
    ctx.textAlign = "center";
    for (const v of o.xTicks || niceTicks(o.xMin, o.xMax, o.xLog)) ctx.fillText(tickLabel(v, o.xLog), X(v), h - m.b + 15);
    ctx.save(); ctx.beginPath(); ctx.rect(m.l, m.t - 2, w - m.l - m.r, h - m.t - m.b + 4); ctx.clip();
    for (const s of o.series) {
      ctx.strokeStyle = ctx.fillStyle = s.color; ctx.lineWidth = s.width || 1.6; ctx.globalAlpha = s.alpha ?? 1;
      if (s.type === "bars") {
        for (const bar of s.bars) { const [a, b, v] = bar, v0 = bar.length > 3 ? bar[3] : o.yLog ? o.yMin : 0; ctx.fillRect(X(a) + 0.5, Y(v), Math.max(X(b) - X(a) - (s.gapless ? 0 : 1), 0.8), Y(v0) - Y(v)); }
      } else if (s.type === "dots") {
        for (const [x, y] of s.pts) { ctx.beginPath(); ctx.arc(X(x), Y(y), s.r || 3, 0, 7); ctx.fill(); }
      } else {
        if (s.dash) ctx.setLineDash(s.dash);
        ctx.beginPath(); let first = true;
        for (const [x, y] of s.pts) { if (!isFinite(ty(y))) { first = true; continue; } first ? ctx.moveTo(X(x), Y(y)) : ctx.lineTo(X(x), Y(y)); first = false; }
        ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
    if (o.legend) {
      const pos = o.legendAt || "tl", L = o.legend.length;
      const lw = Math.max(...o.legend.map(([t]) => ctx.measureText(t).width)) + 30;
      const bx = pos[1] === "r" ? w - m.r - lw - 6 : m.l + 10;
      const by = pos[0] === "t" ? m.t + 10 : pos[0] === "b" ? h - m.b - 8 - (L - 1) * 15 : (m.t + h - m.b) / 2 - ((L - 1) * 15) / 2;
      o.legend.forEach(([t, col, dash], i) => {
        const lx = bx, ly = by + i * 15;
        ctx.strokeStyle = ctx.fillStyle = col; ctx.lineWidth = 2; if (dash) ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(lx, ly - 3); ctx.lineTo(lx + 16, ly - 3); ctx.stroke(); ctx.setLineDash([]);
        ctx.textAlign = "left"; ctx.fillText(t, lx + 22, ly);
      });
    }
    return { X, Y, ctx, m, w, h };
  }
  function niceTicks(lo, hi, log) {
    if (log) { const out = []; for (let e = Math.ceil(Math.log10(lo) - 1e-9); e <= Math.floor(Math.log10(hi) + 1e-9); e++) out.push(10 ** e); return out; }
    const span = hi - lo, raw = span / 5, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => span / s <= 6);
    const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(+v.toPrecision(12)); return out;
  }
  function tickLabel(v, log) {
    if (log) { const e = Math.round(Math.log10(v)); return e >= -2 && e <= 4 ? String(+(10 ** e).toPrecision(3)) : `1e${e}`; }
    return Math.abs(v) >= 1e4 ? v.toExponential(0) : String(+v.toPrecision(4));
  }
  const range = (a) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };

  // =====================================================================
  // Random numbers and special functions
  // =====================================================================
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const expRV = (lam) => -Math.log(1 - Math.random()) / lam;
  function gaussFrom(rnd) { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); }
  function poissonRV(mu) {
    let n = 0;
    while (mu > 0) {
      const c = Math.min(mu, 30), L = Math.exp(-c); let p = 1;
      for (;;) { p *= Math.random(); if (p <= L) break; n++; }
      mu -= c;
    }
    return n;
  }
  function lnGamma(z) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
    z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i); const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  function gammaQ(s, x) { // regularized upper incomplete gamma
    if (x <= 0) return 1;
    if (x < s + 1) { let sum = 1 / s, term = sum; for (let k = 1; k < 5000; k++) { term *= x / (s + k); sum += term; if (term < sum * 1e-16) break; } return Math.max(0, 1 - sum * Math.exp(-x + s * Math.log(x) - lnGamma(s))); }
    let b = x + 1 - s, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 5000; i++) { const an = -i * (i - s); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break; }
    return Math.exp(-x + s * Math.log(x) - lnGamma(s)) * h;
  }
  function betacf(a, b, x) {
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
    for (let m = 1; m <= 3000; m++) {
      const m2 = 2 * m; let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return h;
  }
  function betaI(a, b, x) { // regularized incomplete beta I_x(a, b)
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
  }
  const fPval = (F, d1, d2) => (F <= 0 ? 1 : betaI(d2 / 2, d1 / 2, d2 / (d2 + d1 * F)));
  function ksP(D, n) { // asymptotic Kolmogorov distribution (Stephens' correction)
    const en = Math.sqrt(n), x = (en + 0.12 + 0.11 / en) * D; if (x < 0.2) return 1;
    let s = 0; for (let j = 1; j <= 100; j++) { const t = 2 * (j % 2 ? 1 : -1) * Math.exp(-2 * j * j * x * x); s += t; if (Math.abs(t) < 1e-12) break; }
    return Math.min(1, Math.max(0, s));
  }
  const expPdf = (t, l) => (t < 0 ? 0 : l * Math.exp(-l * t));
  const gamPdf = (t, k, l) => (t <= 0 ? 0 : Math.exp(k * Math.log(l) + (k - 1) * Math.log(t) - l * t - lnGamma(k)));
  const gamCdf = (t, k, l) => (t <= 0 ? 0 : 1 - gammaQ(k, l * t));
  const poisPmf = (n, mu) => Math.exp(n * Math.log(mu) - mu - lnGamma(n + 1));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const vari = (a) => { const m = mean(a); return a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1); };
  function hist(vals, lo, hi, nb, scale = null) {
    const c = new Array(nb).fill(0), w = (hi - lo) / nb;
    for (const v of vals) { const i = Math.floor((v - lo) / w); if (i >= 0 && i < nb) c[i]++; }
    const k = scale ?? 1 / (vals.length * w);
    return c.map((n, i) => [lo + i * w, lo + (i + 1) * w, n * k]);
  }
  function ksStat(sorted, F) {
    const n = sorted.length; let D = 0;
    for (let i = 0; i < n; i++) { const Fi = F(sorted[i]); D = Math.max(D, (i + 1) / n - Fi, Fi - i / n); }
    return D;
  }
  function ecdfPts(sorted, maxPts = 600) {
    const n = sorted.length, st = Math.max(1, Math.floor(n / maxPts)), out = [[0, 0]];
    for (let i = 0; i < n; i += st) { out.push([sorted[i], i / n]); out.push([sorted[i], (i + 1) / n]); }
    out.push([sorted[n - 1], 1]); return out;
  }

  // =====================================================================
  // Exercise 1 — Poisson process
  // =====================================================================
  function scheme() {
    const lam = 1, H = 8, rnd = mulberry32(114), arr = [];
    let t = 0; for (;;) { t += -Math.log(1 - rnd()) / lam; if (t > H) break; arr.push(t); }
    const step = [[0, 0]]; arr.forEach((s, i) => { step.push([s, i]); step.push([s, i + 1]); }); step.push([H, arr.length]);
    const gaps = arr.map((s, i) => [i ? arr[i - 1] : 0, s, -0.25, -0.75]);
    const P = plot($("cScheme"), {
      xMin: 0, xMax: H, yMin: -1.4, yMax: arr.length + 0.6, yTicks: arr.map((_, i) => i + 1).concat([0]), ml: 36,
      series: [
        { type: "bars", color: css("--accent"), alpha: 0.35, bars: gaps.filter((_, i) => i % 2 === 0), gapless: true },
        { type: "bars", color: css("--orange"), alpha: 0.35, bars: gaps.filter((_, i) => i % 2 === 1), gapless: true },
        { type: "line", color: css("--accent"), width: 2.2, pts: step },
        { type: "dots", color: css("--red"), r: 4, pts: arr.map((s) => [s, 0]) },
      ],
    });
    const { X, Y, ctx } = P; ctx.fillStyle = css("--text"); ctx.textAlign = "center"; ctx.font = "11px ui-monospace, Consolas, monospace";
    arr.forEach((s, i) => {
      const a = i ? arr[i - 1] : 0;
      if (X(s) - X(a) > 22) ctx.fillText(`T${i + 1}`, (X(a) + X(s)) / 2, Y(-0.5) + 4);
      if (i < 9) { ctx.fillStyle = css("--red"); ctx.fillText(`S${i + 1}`, X(s), Y(0) - 7); ctx.fillStyle = css("--text"); }
    });
    ctx.textAlign = "left"; ctx.fillText("N(t)", X(arr[arr.length - 1]) + 6, Y(arr.length) - 6);
  }

  let PS = null;
  function simulate() {
    const lam = clampNum($("lam").value, 0.1, 20, 2), T = clampNum($("hor").value, 0.5, 50, 5);
    let R = clampInt($("reps").value, 50, 20000, 3000);
    const k = clampInt($("kIdx").value, 1, 50, 3), meth = $("meth").value, p = clampNum($("pSlot").value, 0.001, 0.5, 0.05);
    const H = Math.max(T + 12 / lam, (k + 6 * Math.sqrt(k) + 12) / lam);
    let note = "";
    if (meth === "bern") {
      const slots = Math.ceil((lam * H) / p);
      if (R * slots > 3e7) { const R2 = Math.max(50, Math.floor(3e7 / slots)); note = ` R reduced to ${R2} to keep the slot simulation fast.`; R = R2; }
    }
    const inter = [], Sk = [], NT = [], pos = [], resid = [], cover = [], age = [], paths = [];
    let missing = 0;
    for (let r = 0; r < R; r++) {
      let arr = [];
      if (meth === "exp") { let t = 0; for (;;) { t += expRV(lam); if (t > H) break; arr.push(t); } }
      else if (meth === "bern") { const dt = p / lam, n = Math.ceil(H / dt); for (let i = 1; i <= n; i++) if (Math.random() < p) arr.push(i * dt); }
      else { const n = poissonRV(lam * H); for (let i = 0; i < n; i++) arr.push(Math.random() * H); arr.sort((a, b) => a - b); }
      if (r < 8) paths.push(arr.filter((s) => s <= T));
      if (arr.length >= k) { for (let j = 0; j < k; j++) inter.push(arr[j] - (j ? arr[j - 1] : 0)); Sk.push(arr[k - 1]); } else missing++;
      let n = 0; while (n < arr.length && arr[n] <= T) { pos.push(arr[n]); n++; }
      NT.push(n);
      if (n < arr.length) { const prev = n ? arr[n - 1] : 0; age.push(T - prev); resid.push(arr[n] - T); cover.push(arr[n] - prev); }
    }
    PS = { lam, T, R, k, meth, p, inter, Sk, NT, pos, resid, cover, age, paths, missing };
    const mtxt = { exp: "exponential gaps (exact)", bern: `Bernoulli slots with p = λΔt = ${p}, Δt = ${f(p / lam, 4)} (approximate)`, unif: "Poisson count + sorted uniforms (exact)" }[meth];
    $("pInfo").innerHTML = `${R} paths simulated on [0, ${f(H, 2)}] with ${mtxt}. ${inter.length} interarrival times, ${Sk.length} values of S<sub>${k}</sub>.${note}`;
    drawP();
  }

  function drawP() {
    if (!PS) return;
    const { lam, T, R, k, inter, Sk, NT, pos, resid, cover, age, paths } = PS;
    const red = css("--red"), acc = css("--accent"), mut = css("--muted");
    // sample paths
    const maxN = Math.max(lam * T + 3 * Math.sqrt(lam * T), ...paths.map((a) => a.length)) + 1;
    const pal = [acc, css("--orange"), css("--green"), css("--purple"), css("--teal"), css("--gold"), "#e88ad2", "#9aa7b8"];
    const band = [], hi = [], lo = []; for (let i = 0; i <= 100; i++) { const t = (T * i) / 100; band.push([t, lam * t]); hi.push([t, lam * t + 2 * Math.sqrt(lam * t)]); lo.push([t, lam * t - 2 * Math.sqrt(lam * t)]); }
    plot($("cPaths"), {
      xMin: 0, xMax: T, yMin: 0, yMax: maxN,
      series: [
        ...paths.map((a, i) => { const s = [[0, 0]]; a.forEach((t, j) => { s.push([t, j]); s.push([t, j + 1]); }); s.push([T, a.length]); return { type: "line", color: pal[i], width: 1.6, alpha: 0.9, pts: s }; }),
        { type: "line", color: red, width: 2, dash: [6, 4], pts: band },
        { type: "line", color: mut, width: 1, dash: [3, 3], pts: hi }, { type: "line", color: mut, width: 1, dash: [3, 3], pts: lo },
      ],
      legend: [["E[N(t)] = λt", red, true], ["λt ± 2√(λt)", mut, true]],
    });
    // interarrivals
    const tMax = 5 / lam, si = inter.slice().sort((a, b) => a - b);
    const hI = hist(inter, 0, tMax, 40), pdfI = []; for (let i = 0; i <= 200; i++) { const t = (tMax * i) / 200; pdfI.push([t, expPdf(t, lam)]); }
    plot($("cInter"), { xMin: 0, xMax: tMax, yMin: 0, yMax: lam * 1.12, series: [{ type: "bars", color: acc, alpha: 0.55, bars: hI }, { type: "line", color: red, width: 2.2, pts: pdfI }], legend: [["empirical", acc], ["λe^(−λt)", red]], legendAt: "tr" });
    const DI = ksStat(si, (t) => 1 - Math.exp(-lam * t)), cdfI = pdfI.map(([t]) => [t, 1 - Math.exp(-lam * t)]);
    plot($("cInterCdf"), { xMin: 0, xMax: tMax, yMin: 0, yMax: 1, series: [{ type: "line", color: acc, width: 2, pts: ecdfPts(si) }, { type: "line", color: red, width: 2, dash: [6, 4], pts: cdfI }], legend: [[`ECDF  (D = ${f(DI, 4)})`, acc], ["1 − e^(−λt)", red, true]], legendAt: "br" });
    // arrival time S_k
    const sS = Sk.slice().sort((a, b) => a - b), sMax = (k + 5 * Math.sqrt(k) + 2) / lam;
    const hS = hist(Sk, 0, sMax, 45), pdfS = [], others = [];
    let peak = 0; for (let i = 0; i <= 240; i++) { const t = (sMax * i) / 240, v = gamPdf(t, k, lam); pdfS.push([t, v]); peak = Math.max(peak, v); }
    for (let j = 1; j <= 5; j++) if (j !== k) { const pts = []; for (let i = 0; i <= 240; i++) { const t = (sMax * i) / 240; pts.push([t, gamPdf(t, j, lam)]); } others.push({ type: "line", color: mut, width: 1, dash: [2, 3], pts }); }
    const hmax = Math.max(...hS.map((b) => b[2]));
    plot($("cArr"), { xMin: 0, xMax: sMax, yMin: 0, yMax: Math.max(peak, hmax) * 1.12, series: [{ type: "bars", color: css("--teal"), alpha: 0.55, bars: hS }, ...others, { type: "line", color: red, width: 2.2, pts: pdfS }], legend: [[`S${k} empirical`, css("--teal")], [`Gamma(${k}, λ)`, red], ["Gamma(j, λ), j ≤ 5", mut, true]], legendAt: "tr" });
    const DS = ksStat(sS, (t) => gamCdf(t, k, lam));
    plot($("cArrCdf"), { xMin: 0, xMax: sMax, yMin: 0, yMax: 1, series: [{ type: "line", color: css("--teal"), width: 2, pts: ecdfPts(sS) }, { type: "line", color: red, width: 2, dash: [6, 4], pts: pdfS.map(([t]) => [t, gamCdf(t, k, lam)]) }], legend: [[`ECDF  (D = ${f(DS, 4)})`, css("--teal")], ["Erlang CDF", red, true]], legendAt: "br" });
    // counts
    const mu = lam * T, nHi = Math.ceil(mu + 5 * Math.sqrt(mu) + 3), cnt = new Array(nHi + 1).fill(0);
    for (const n of NT) if (n <= nHi) cnt[n]++;
    const pm = []; let pmax = 0; for (let n = 0; n <= nHi; n++) { const v = poisPmf(n, mu); pm.push([n, v]); pmax = Math.max(pmax, v, cnt[n] / R); }
    plot($("cCount"), { xMin: -0.5, xMax: nHi + 0.5, yMin: 0, yMax: pmax * 1.15, series: [{ type: "bars", color: acc, alpha: 0.55, bars: cnt.map((c, n) => [n - 0.4, n + 0.4, c / R]) }, { type: "dots", color: red, r: 3.5, pts: pm }], legend: [["empirical", acc], [`Poisson(${f(mu, 3)})`, red]], legendAt: "tr" });
    // positions
    const nb = 25, hP = hist(pos, 0, T, nb, 1 / (R * (T / nb)));
    plot($("cPos"), { xMin: 0, xMax: T, yMin: 0, yMax: lam * 1.5, series: [{ type: "bars", color: css("--purple"), alpha: 0.55, bars: hP }, { type: "line", color: red, width: 2.2, pts: [[0, lam], [T, lam]] }], legend: [["arrivals per unit time per path", css("--purple")], ["λ", red]], legendAt: "tr" });
    // memoryless
    const ages = [0, 0.5 / lam, 1 / lam], cols = [acc, css("--orange"), css("--green")], ser = [];
    ages.forEach((s, i) => {
      const rem = si.filter((t) => t > s).map((t) => t - s), n = rem.length, pts = [];
      for (let j = 0; j <= 80; j++) { const t = (4 / lam) * (j / 80); let c = 0; for (const v of rem) if (v > t) c++; pts.push([t, c / n]); }
      ser.push({ type: "line", color: cols[i], width: 2, pts });
    });
    ser.push({ type: "line", color: red, width: 2, dash: [6, 4], pts: pdfI.filter(([t]) => t <= 4 / lam).map(([t]) => [t, Math.exp(-lam * t)]) });
    plot($("cMemo"), { xMin: 0, xMax: 4 / lam, yMin: 0, yMax: 1, series: ser, legend: [["s = 0", cols[0]], ["s = 0.5/λ", cols[1]], ["s = 1/λ", cols[2]], ["e^(−λt)", red, true]], legendAt: "tr" });
    // QQ
    const m = Math.min(400, si.length), qq = [];
    for (let i = 0; i < m; i++) { const pr = (i + 0.5) / m; qq.push([-Math.log(1 - pr), lam * si[Math.min(si.length - 1, Math.floor(pr * si.length))]]); }
    const qMax = Math.max(qq[m - 1][0], qq[m - 1][1]) * 1.05;
    plot($("cQQ"), { xMin: 0, xMax: qMax, yMin: 0, yMax: qMax, series: [{ type: "line", color: red, width: 1.5, dash: [5, 4], pts: [[0, 0], [qMax, qMax]] }, { type: "dots", color: acc, r: 2.6, pts: qq }], legend: [["quantiles of λT vs Exp(1)", acc]] });
    // table
    const nTot = inter.length;
    const rows = [
      ["Interarrival T", nTot, mean(inter), 1 / lam, vari(inter), 1 / lam ** 2, DI, ksP(DI, nTot)],
      [`Arrival time S<sub>${k}</sub>`, Sk.length, mean(Sk), k / lam, vari(Sk), k / lam ** 2, DS, ksP(DS, Sk.length)],
      [`Count N(${f(T, 3)})`, R, mean(NT), mu, vari(NT), mu, null, null],
      ["Residual life (next event − T)", resid.length, mean(resid), 1 / lam, vari(resid), 1 / lam ** 2, null, null],
    ];
    $("pTable").innerHTML = `<thead><tr><th>Quantity</th><th>sample size</th><th>mean</th><th>theory</th><th>variance</th><th>theory</th><th>KS D</th><th>KS p-value</th></tr></thead><tbody>` +
      rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${f(r[2])}</td><td>${f(r[3])}</td><td>${f(r[4])}</td><td>${f(r[5])}</td><td>${r[6] == null ? "—" : f(r[6], 4)}</td><td>${r[7] == null ? "—" : f(r[7], 3)}</td></tr>`).join("") + "</tbody>";
    const covTh = (2 - Math.exp(-lam * T)) / lam;
    $("pCards").innerHTML =
      card("λ̂ = mean N(T) / T", f(mean(NT) / T, 4), `true λ = ${lam}`) +
      card("Dispersion var/mean of N(T)", f(vari(NT) / mean(NT), 3), "Poisson: exactly 1") +
      card("Mean gap containing T", f(mean(cover), 4), `theory (2 − e<sup>−λT</sup>)/λ = ${f(covTh, 4)}; ordinary gap 1/λ = ${f(1 / lam, 4)}`) +
      card("Mean age at T", f(mean(age), 4), `theory (1 − e<sup>−λT</sup>)/λ = ${f((1 - Math.exp(-lam * T)) / lam, 4)}`);
  }


  // =====================================================================
  // Exercise 1.B — Cauchy–Schwarz and Hölder
  // =====================================================================
  let CS = null;
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const pnorm = (a, p) => (p === Infinity ? Math.max(...a.map(Math.abs)) : Math.pow(a.reduce((s, v) => s + Math.abs(v) ** p, 0), 1 / p));
  function csNew() {
    const n = clampInt($("csN").value, 2, 200, 10), R = Math.random;
    CS = { n, x: Array.from({ length: n }, () => gaussFrom(R)), z: Array.from({ length: n }, () => gaussFrom(R)) };
    // simulation of random cosines
    const N = 10000, cos = [];
    for (let k = 0; k < N; k++) { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < n; i++) { const a = gaussFrom(R), b = gaussFrom(R); xy += a * b; xx += a * a; yy += b * b; } cos.push(xy / Math.sqrt(xx * yy)); }
    CS.cos = cos; csDraw();
  }
  const csY = () => { const e = +$("csE").value; return CS.x.map((v, i) => v + e * CS.z[i]); };
  function csDraw() {
    if (!CS) return;
    const { x, z, n, cos } = CS, e = +$("csE").value, y = csY();
    const xy = dot(x, y), nx = Math.sqrt(dot(x, x)), ny = Math.sqrt(dot(y, y)), sabs = x.reduce((s, v, i) => s + Math.abs(v * y[i]), 0);
    let lag = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lag += (x[i] * y[j] - x[j] * y[i]) ** 2; lag /= 2;
    $("csCards").innerHTML =
      card("|x · y|", f(Math.abs(xy), 5), `Σ|x<sub>i</sub>y<sub>i</sub>| = ${f(sabs, 5)}`) +
      card("‖x‖ · ‖y‖", f(nx * ny, 5), "the Cauchy–Schwarz bound") +
      card("cos θ = x·y / (‖x‖‖y‖)", f(xy / (nx * ny), 5), "always in [−1, 1]") +
      card("‖x‖²‖y‖² − (x·y)²", f(nx * nx * ny * ny - xy * xy, 6), `Lagrange: ½ΣΣ(x<sub>i</sub>y<sub>j</sub> − x<sub>j</sub>y<sub>i</sub>)² = ${f(lag, 6)}`);
    const pts = []; for (let k = 0; k <= 150; k++) { const ee = (3 * k) / 150, yy = x.map((v, i) => v + ee * z[i]); pts.push([ee, Math.abs(dot(x, yy)) / (nx * Math.sqrt(dot(yy, yy)))]); }
    plot($("cCSnoise"), { xMin: 0, xMax: 3, yMin: 0, yMax: 1.05, series: [{ type: "line", color: css("--muted"), width: 1, dash: [4, 3], pts: [[0, 1], [3, 1]] }, { type: "line", color: css("--accent"), width: 2.4, pts }, { type: "dots", color: css("--red"), r: 5, pts: [[e, Math.abs(xy) / (nx * ny)]] }], legend: [["|x·y| / (‖x‖‖y‖)", css("--accent")], ["bound = 1", css("--muted"), true]], legendAt: "tr" });
    const h = hist(cos, -1, 1, 50), pdf = []; for (let k = 0; k <= 200; k++) { const t = -1 + k / 100; pdf.push([t, Math.sqrt(n / (2 * Math.PI)) * Math.exp((-n * t * t) / 2)]); }
    const ym = Math.max(...h.map((b) => b[2]), n >= 5 ? Math.sqrt(n / (2 * Math.PI)) : 0) * 1.12;
    plot($("cCSsim"), { xMin: -1, xMax: 1, yMin: 0, yMax: ym, series: [{ type: "bars", color: css("--teal"), alpha: 0.55, bars: h }, { type: "line", color: css("--red"), width: 2, pts: pdf }], legend: [[`cos θ, n = ${n}`, css("--teal")], ["N(0, 1/n)", css("--red")]], legendAt: "tr" });
    holderDraw();
  }
  function holderDraw() {
    if (!CS) return;
    const x = CS.x, y = csY(), p = +$("hP").value, q = p === 1 ? Infinity : p / (p - 1);
    const sabs = x.reduce((s, v, i) => s + Math.abs(v * y[i]), 0), adot = Math.abs(dot(x, y));
    const bound = (pp) => pnorm(x, pp) * pnorm(y, pp === 1 ? Infinity : pp / (pp - 1));
    $("hPq").textContent = `q = p/(p − 1) = ${q === Infinity ? "∞" : f(q, 3)}`;
    $("hCards").innerHTML =
      card("‖x‖<sub>p</sub>", f(pnorm(x, p), 5), `p = ${f(p, 2)}`) + card("‖y‖<sub>q</sub>", f(pnorm(y, q), 5), `q = ${q === Infinity ? "∞" : f(q, 3)}`) +
      card("‖x‖<sub>p</sub>‖y‖<sub>q</sub>", f(bound(p), 5), "Hölder bound") + card("Σ|x<sub>i</sub>y<sub>i</sub>| / bound", f(sabs / bound(p), 5), "≤ 1 for every p");
    const B = []; let bm = 0; for (let k = 0; k <= 280; k++) { const pp = 1 + (7 * k) / 280, v = bound(pp); B.push([pp, v]); bm = Math.max(bm, v); }
    const b2 = bound(2);
    plot($("cHolder"), { xMin: 1, xMax: 8, yMin: 0, yMax: bm * 1.1, series: [
      { type: "line", color: css("--muted"), width: 1, dash: [3, 3], pts: [[2, 0], [2, bm * 1.1]] },
      { type: "line", color: css("--accent"), width: 2.4, pts: B },
      { type: "line", color: css("--red"), width: 2, pts: [[1, sabs], [8, sabs]] },
      { type: "line", color: css("--orange"), width: 1.6, dash: [6, 4], pts: [[1, adot], [8, adot]] },
      { type: "dots", color: css("--gold"), r: 5, pts: [[2, b2]] }, { type: "dots", color: css("--accent"), r: 5.5, pts: [[p, bound(p)]] }],
      legend: [["‖x‖p ‖y‖q", css("--accent")], ["Σ|xi yi|", css("--red")], ["|x·y|", css("--orange"), true], ["p = 2: Cauchy–Schwarz", css("--gold")]], legendAt: "br" });
    const Y1 = [], Y2 = []; let ym = 0;
    for (let k = 0; k <= 200; k++) { const a = (3 * k) / 200, v = a ** p / p + (q === Infinity ? 0 : 1 / q); Y1.push([a, v]); Y2.push([a, a]); ym = Math.max(ym, a); }
    plot($("cYoung"), { xMin: 0, xMax: 3, yMin: 0, yMax: Math.max(ym, 3) * 1.05, series: [{ type: "line", color: css("--accent"), width: 2.4, pts: Y1 }, { type: "line", color: css("--red"), width: 2, pts: Y2 }, { type: "dots", color: css("--gold"), r: 5, pts: [[1, 1]] }], legend: [["a^p/p + b^q/q", css("--accent")], ["ab", css("--red")]], legendAt: "tl" });
  }

  // =====================================================================
  // Exercise 2 — quadratic regression
  // =====================================================================
  const CARS_X = [4,4,7,7,8,9,10,10,10,11,11,12,12,12,12,13,13,13,13,14,14,14,14,15,15,15,16,16,17,17,17,18,18,18,18,19,19,19,20,20,20,20,20,22,23,24,24,24,24,25];
  const CARS_Y = [2,10,4,22,16,10,18,26,34,17,28,14,20,24,28,26,34,34,46,26,36,60,80,20,26,54,32,40,32,40,50,42,56,76,84,36,46,68,32,48,52,56,64,66,54,70,92,93,120,85];
  const AX = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], AY2 = [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74];

  function linFit(x, y) {
    const n = x.length, mx = mean(x), my = mean(y); let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
    const b = sxy / sxx, a = my - b * mx; return { a, b, res: y.map((v, i) => v - a - b * x[i]) };
  }
  function solve3(M, v) {
    const A = M.map((r, i) => [...r, v[i]]);
    for (let c = 0; c < 3; c++) {
      let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = c + 1; r < 3; r++) { const q = A[r][c] / A[c][c]; for (let j = c; j < 4; j++) A[r][j] -= q * A[c][j]; }
    }
    const s = [0, 0, 0]; for (let r = 2; r >= 0; r--) { let t = A[r][3]; for (let j = r + 1; j < 3; j++) t -= A[r][j] * s[j]; s[r] = t / A[r][r]; } return s;
  }
  function quadFit(x, y) {
    const m = mean(x), z = x.map((v) => v - m), P = [0, 0, 0, 0, 0], Q = [0, 0, 0];
    z.forEach((t, i) => { let p = 1; for (let k = 0; k <= 4; k++) { P[k] += p; if (k <= 2) Q[k] += p * y[i]; p *= t; } });
    const [al, be, ga] = solve3([[P[0], P[1], P[2]], [P[1], P[2], P[3]], [P[2], P[3], P[4]]], Q);
    const c = ga, b = be - 2 * ga * m, a = al - be * m + ga * m * m;
    return { a, b, c, fit: z.map((t) => al + be * t + ga * t * t) };
  }
  const corr = (u, v) => { const mu = mean(u), mv = mean(v); let a = 0, b = 0, c = 0; for (let i = 0; i < u.length; i++) { a += (u[i] - mu) * (v[i] - mv); b += (u[i] - mu) ** 2; c += (v[i] - mv) ** 2; } return a / Math.sqrt(b * c); };
  function analyse(x, y) {
    const n = x.length, my = mean(y), L = linFit(x, y), Qf = quadFit(x, y);
    const SST = y.reduce((s, v) => s + (v - my) ** 2, 0), SSEl = L.res.reduce((s, e) => s + e * e, 0);
    const resQ = y.map((v, i) => v - Qf.fit[i]), SSEq = resQ.reduce((s, e) => s + e * e, 0);
    const r = corr(x, y), R2l = 1 - SSEl / SST, R2q = 1 - SSEq / SST;
    const U = linFit(x, x.map((v) => v * v)).res; let eu = 0, uu = 0; for (let i = 0; i < n; i++) { eu += L.res[i] * U[i]; uu += U[i] * U[i]; }
    const rp = eu / Math.sqrt(SSEl * uu);
    const F = ((n - 3) * (SSEl - SSEq)) / SSEq;
    return { n, L, Q: Qf, resQ, SST, SSEl, SSEq, r, R2l, R2q, rp, F, pF: fPval(F, 1, n - 3), ryyh: corr(y, Qf.fit) ** 2, ryx2: corr(y, x.map((v) => v * v)) ** 2, adjL: 1 - ((1 - R2l) * (n - 1)) / (n - 2), adjQ: 1 - ((1 - R2q) * (n - 1)) / (n - 3) };
  }

  let QD = null;
  function qLoad() {
    const ds = $("qds").value;
    document.body.classList.toggle("show-sim", ds === "sim");
    document.body.classList.toggle("show-custom", ds === "custom");
    let x = [], y = [], info = "", xl = "x", yl = "y";
    if (ds === "cars") { x = CARS_X; y = CARS_Y; xl = "speed (mph)"; yl = "distance (ft)"; info = "R dataset <code>cars</code>: physics suggests a parabola, since the braking distance grows with the square of the speed (kinetic energy ½mv²)."; }
    else if (ds === "a2") { x = AX; y = AY2; info = "Anscombe's second dataset: same r and same line as the other three, but the points lie on a parabola."; }
    else if (ds === "sym") { const R = mulberry32(11); for (let i = 0; i < 60; i++) { const t = -3 + 6 * R(); x.push(t); y.push(t * t + 0.8 * gaussFrom(R)); } info = "60 points, x uniform on [−3, 3], y = x² + N(0, 0.8²): strong dependence, almost no linear correlation."; }
    else if (ds === "lin") { const R = mulberry32(5); for (let i = 0; i < 60; i++) { const t = 10 * R(); x.push(t); y.push(1 + 2 * t + 3 * gaussFrom(R)); } info = "60 points from the straight line y = 1 + 2x + N(0, 3²): the parabola can only fit noise, so R² gains almost nothing."; }
    else if (ds === "sim") {
      const n = clampInt($("qn").value, 5, 5000, 100), a = +$("qa").value || 0, b = +$("qb").value || 0, c = +$("qc").value || 0, s = Math.max(0, +$("qs").value || 0);
      let x0 = +$("qx0").value, x1 = +$("qx1").value; if (!(x1 > x0)) { x0 = -5; x1 = 5; }
      for (let i = 0; i < n; i++) { const t = x0 + (x1 - x0) * Math.random(); x.push(t); y.push(a + b * t + c * t * t + s * gaussFrom(Math.random)); }
      info = `n = ${n} points, x uniform on [${x0}, ${x1}], y = ${a} + ${b}x + ${c}x² + N(0, ${s}²).`;
    } else {
      for (const line of $("qcsv").value.split(/\n/)) { const p = line.trim().split(/[\s,;]+/).map(Number); if (p.length >= 2 && p.every(Number.isFinite)) { x.push(p[0]); y.push(p[1]); } }
      info = `${x.length} pairs read.`;
      if (new Set(x).size < 3) { $("qInfo").innerHTML = "At least 3 distinct x values are needed to fit a parabola."; return; }
    }
    QD = { x, y, xl, yl, A: analyse(x, y) };
    $("qInfo").innerHTML = info + ` n = ${x.length}.`;
    qRender();
  }

  function tex(s) { try { return katex.renderToString(s, { displayMode: true, throwOnError: false }); } catch (e) { return ""; } }
  const g = (v) => { if (!Number.isFinite(v)) return "—"; const a = Math.abs(v); return a !== 0 && (a >= 1e7 || a < 1e-3) ? v.toExponential(4).replace(/e\+?(-?\d+)/, "\\times10^{$1}") : String(+v.toPrecision(7)); };
  function qRender() {
    if (!QD) return;
    const { x, y, A } = QD, n = x.length, acc = css("--accent"), org = css("--orange");
    const [xa, xb] = range(x), [ya, yb] = range(y), px = (xb - xa) * 0.06 || 1;
    const X0 = xa - px, X1 = xb + px, lineP = [], parP = [];
    for (let i = 0; i <= 200; i++) { const t = X0 + ((X1 - X0) * i) / 200; lineP.push([t, A.L.a + A.L.b * t]); parP.push([t, A.Q.a + A.Q.b * t + A.Q.c * t * t]); }
    const py = (yb - ya) * 0.1 || 1;
    plot($("cQfit"), { xMin: X0, xMax: X1, yMin: ya - py, yMax: yb + py, series: [{ type: "dots", color: css("--text"), r: n > 500 ? 1.6 : 3.2, alpha: 0.8, pts: x.map((v, i) => [v, y[i]]) }, { type: "line", color: org, width: 2.2, dash: [7, 4], pts: lineP }, { type: "line", color: acc, width: 2.6, pts: parP }],
      legend: [[`line  R² = ${f(A.R2l, 4)}`, org, true], [`parabola  R² = ${f(A.R2q, 4)}`, acc]] });
    const rr = Math.max(...A.L.res.map(Math.abs), ...A.resQ.map(Math.abs)) * 1.1 || 1;
    for (const [id, res, col] of [["cQresL", A.L.res, org], ["cQresP", A.resQ, acc]])
      plot($(id), { xMin: X0, xMax: X1, yMin: -rr, yMax: rr, series: [{ type: "line", color: css("--muted"), width: 1, pts: [[X0, 0], [X1, 0]] }, { type: "dots", color: col, r: n > 500 ? 1.6 : 3, pts: x.map((v, i) => [v, res[i]]) }] });
    // sums
    const S = { x: 0, x2: 0, x3: 0, x4: 0, y: 0, xy: 0, x2y: 0 };
    x.forEach((v, i) => { const v2 = v * v; S.x += v; S.x2 += v2; S.x3 += v2 * v; S.x4 += v2 * v2; S.y += y[i]; S.xy += v * y[i]; S.x2y += v2 * y[i]; });
    $("qSums").innerHTML = "<tbody>" + [["n", n], ["Σx<sub>i</sub>", S.x], ["Σx<sub>i</sub>²", S.x2], ["Σx<sub>i</sub>³", S.x3], ["Σx<sub>i</sub>⁴", S.x4], ["Σy<sub>i</sub>", S.y], ["Σx<sub>i</sub>y<sub>i</sub>", S.xy], ["Σx<sub>i</sub>²y<sub>i</sub>", S.x2y]]
      .map(([k, v]) => `<tr><td>${k}</td><td class="mono">${g(v).replace(/\\times10\^\{(-?\d+)\}/, "e$1")}</td></tr>`).join("") + "</tbody>";
    $("qNE").innerHTML = tex(`\\begin{pmatrix}${g(n)} & ${g(S.x)} & ${g(S.x2)}\\\\ ${g(S.x)} & ${g(S.x2)} & ${g(S.x3)}\\\\ ${g(S.x2)} & ${g(S.x3)} & ${g(S.x4)}\\end{pmatrix}\\begin{pmatrix}a\\\\ b\\\\ c\\end{pmatrix}=\\begin{pmatrix}${g(S.y)}\\\\ ${g(S.xy)}\\\\ ${g(S.x2y)}\\end{pmatrix}`) +
      tex(`\\Rightarrow\\ \\hat y = ${g(A.Q.a)} ${A.Q.b < 0 ? "-" : "+"} ${g(Math.abs(A.Q.b))}\\,x ${A.Q.c < 0 ? "-" : "+"} ${g(Math.abs(A.Q.c))}\\,x^2`);
    $("qCoef").innerHTML = `<thead><tr><th>model</th><th>a</th><th>b</th><th>c</th><th>SSE</th></tr></thead><tbody>` +
      `<tr><td>line</td><td class="mono">${f(A.L.a, 5)}</td><td class="mono">${f(A.L.b, 5)}</td><td class="mono">—</td><td class="mono">${f(A.SSEl, 4)}</td></tr>` +
      `<tr><td>parabola</td><td class="mono">${f(A.Q.a, 5)}</td><td class="mono">${f(A.Q.b, 5)}</td><td class="mono">${f(A.Q.c, 5)}</td><td class="mono">${f(A.SSEq, 4)}</td></tr></tbody>`;
    const rows = [
      ["Pearson r<sub>xy</sub>", A.r, ""],
      ["r<sub>xy</sub>²", A.r * A.r, "squared Pearson correlation"],
      ["R²<sub>lin</sub> = 1 − SSE<sub>lin</sub>/SST", A.R2l, "equals r<sub>xy</sub>² (Theorem 6, linear case)"],
      ["R²<sub>quad</sub> = 1 − SSE<sub>quad</sub>/SST", A.R2q, "≥ r<sub>xy</sub>²"],
      ["r(y, ŷ<sub>quad</sub>)²", A.ryyh, "equals R²<sub>quad</sub> (Theorem 6)"],
      ["partial r²<sub>yx²·x</sub>", A.rp * A.rp, "correlation of the line's residuals with the non-linear part of x²"],
      ["r² + (1 − r²)·r²<sub>yx²·x</sub>", A.r * A.r + (1 - A.r * A.r) * A.rp * A.rp, "equals R²<sub>quad</sub> (Theorem 7)"],
      ["r(y, x²)²", A.ryx2, "not R²<sub>quad</sub> in general"],
      ["adjusted R² (line / parabola)", null, `${f(A.adjL, 4)} / ${f(A.adjQ, 4)}`],
      ["F test of c = 0", A.F, `F(1, ${n - 3}), p-value = ${f(A.pF, 3)}`],
    ];
    $("qR2").innerHTML = `<thead><tr><th>quantity</th><th>value</th><th>note</th></tr></thead><tbody>` + rows.map(([k, v, nt]) => `<tr><td>${k}</td><td>${v == null ? "" : f(v, 6)}</td><td class="muted">${nt}</td></tr>`).join("") + "</tbody>";
    const gain = A.R2q - A.R2l, sig = A.pF < 0.05;
    $("qVerdict").className = "verdict " + (sig ? "dep" : "ind");
    $("qVerdict").innerHTML = `R²<sub>quad</sub> − r² = <b>${f(gain, 6)}</b> = (1 − r²)·r²<sub>yx²·x</sub> = ${f((1 - A.r * A.r) * A.rp * A.rp, 6)}. ` +
      (sig ? `The curvature is significant (F = ${f(A.F, 3)}, p = ${f(A.pF, 3)}): the parabola explains ${f(100 * gain, 2)} more percentage points of the variance, and R²<sub>quad</sub> is clearly different from r².`
           : `The curvature is not significant (F = ${f(A.F, 3)}, p = ${f(A.pF, 3)}): the gain is compatible with noise, R²<sub>quad</sub> ≈ r² and the line is enough.`);
  }

  function curvature() {
    const sym = $("cvRange").value === "sym", R = mulberry32(2024), n = 50;
    const x = [], eps = []; for (let i = 0; i < n; i++) { x.push(sym ? -5 + (10 * i) / (n - 1) : (10 * i) / (n - 1)); eps.push(2 * gaussFrom(R)); }
    const L1 = [], L2 = [], G1 = [], G2 = [];
    for (let j = 0; j <= 100; j++) {
      const c = -1 + j / 50, y = x.map((t, i) => t + c * t * t + eps[i]), A = analyse(x, y);
      L1.push([c, A.R2l]); L2.push([c, A.R2q]); G1.push([c, A.R2q - A.R2l]); if (j % 4 === 0) G2.push([c, (1 - A.r * A.r) * A.rp * A.rp]);
    }
    plot($("cCurv"), { xMin: -1, xMax: 1, yMin: 0, yMax: 1, series: [{ type: "line", color: css("--orange"), width: 2.2, dash: [7, 4], pts: L1 }, { type: "line", color: css("--accent"), width: 2.4, pts: L2 }], legend: [["R² line = r²", css("--orange"), true], ["R² parabola", css("--accent")]], legendAt: "bl" });
    const gm = Math.max(...G1.map((p) => p[1])) * 1.1 || 1;
    plot($("cGain"), { xMin: -1, xMax: 1, yMin: 0, yMax: gm, series: [{ type: "line", color: css("--accent"), width: 2.2, pts: G1 }, { type: "dots", color: css("--red"), r: 3.2, pts: G2 }], legend: [["R²quad − r²", css("--accent")], ["(1 − r²)·r²(yx²·x)", css("--red")]], legendAt: "tl" });
  }

  // =====================================================================
  function init() {
    if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
    const meth = () => document.body.classList.toggle("show-bern", $("meth").value === "bern");
    $("meth").addEventListener("change", () => { meth(); simulate(); });
    $("pRun").addEventListener("click", simulate);
    $("qds").addEventListener("change", qLoad);
    $("qGo").addEventListener("click", qLoad);
    $("cvRange").addEventListener("change", curvature);
    $("csGo").addEventListener("click", csNew);
    $("csN").addEventListener("change", csNew);
    $("csE").addEventListener("input", csDraw);
    $("hP").addEventListener("input", holderDraw);
    meth(); scheme(); simulate(); csNew(); qLoad(); curvature();
    let rt, lw = window.innerWidth;
    window.addEventListener("resize", () => { if (window.innerWidth === lw) return; lw = window.innerWidth; clearTimeout(rt); rt = setTimeout(() => { scheme(); drawP(); csDraw(); qRender(); curvature(); }, 300); });
  }
  document.addEventListener("DOMContentLoaded", init);
})();
