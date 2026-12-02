(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));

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
  // Data
  // =====================================================================
  const CARS_X = [4,4,7,7,8,9,10,10,10,11,11,12,12,12,12,13,13,13,13,14,14,14,14,15,15,15,16,16,17,17,17,18,18,18,18,19,19,19,20,20,20,20,20,22,23,24,24,24,24,25];
  const CARS_Y = [2,10,4,22,16,10,18,26,34,17,28,14,20,24,28,26,34,34,46,26,36,60,80,20,26,54,32,40,32,40,50,42,56,76,84,36,46,68,32,48,52,56,64,66,54,70,92,93,120,85];
  const AX = [10, 8, 13, 9, 11, 14, 6, 4, 12, 7, 5], AX4 = [8, 8, 8, 8, 8, 8, 8, 19, 8, 8, 8];
  const AY = [
    [8.04, 6.95, 7.58, 8.81, 8.33, 9.96, 7.24, 4.26, 10.84, 4.82, 5.68],
    [9.14, 8.14, 8.74, 8.77, 9.26, 8.10, 6.13, 3.10, 9.13, 7.26, 4.74],
    [7.46, 6.77, 12.74, 7.11, 7.81, 8.84, 6.08, 5.39, 8.15, 6.42, 5.73],
    [6.58, 5.76, 7.71, 8.84, 8.47, 7.04, 5.25, 12.50, 5.56, 7.91, 6.89],
  ];
  const DS = {
    cars: { x: CARS_X, y: CARS_Y, xl: "speed (mph)", yl: "stopping distance (ft)", info: "R dataset <code>cars</code> (Ezekiel, 1930): speed and stopping distance of 50 cars recorded in the 1920s." },
    a1: { x: AX, y: AY[0], xl: "x", yl: "y", info: "Anscombe's quartet (1973), dataset I: a noisy linear relation." },
    a2: { x: AX, y: AY[1], xl: "x", yl: "y", info: "Anscombe's quartet, dataset II: a perfect curve, not a line." },
    a3: { x: AX, y: AY[2], xl: "x", yl: "y", info: "Anscombe's quartet, dataset III: an exact line spoiled by one outlier." },
    a4: { x: AX4, y: AY[3], xl: "x", yl: "y", info: "Anscombe's quartet, dataset IV: no relation except for one extreme point." },
  };

  let spare = null;
  function gauss() { if (spare !== null) { const s = spare; spare = null; return s; } let u, v, s; do { u = 2 * Math.random() - 1; v = 2 * Math.random() - 1; s = u * u + v * v; } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); spare = v * m; return u * m; }

  // =====================================================================
  // Statistics
  // =====================================================================
  function stats(x, y) {
    const n = x.length;
    let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0;
    for (let i = 0; i < n; i++) { Sx += x[i]; Sy += y[i]; Sxx += x[i] * x[i]; Syy += y[i] * y[i]; Sxy += x[i] * y[i]; }
    const mx = Sx / n, my = Sy / n;
    let dxx = 0, dyy = 0, dxy = 0; // centred sums (numerically safer than the raw-sum formulas)
    for (let i = 0; i < n; i++) { const u = x[i] - mx, v = y[i] - my; dxx += u * u; dyy += v * v; dxy += u * v; }
    const sx2 = dxx / (n - 1), sy2 = dyy / (n - 1), sxy = dxy / (n - 1);
    const r = sxy / Math.sqrt(sx2 * sy2);
    const byx = sxy / sx2, ayx = my - byx * mx, bxy = sxy / sy2, axy = mx - bxy * my;
    const bRaw = (n * Sxy - Sx * Sy) / (n * Sxx - Sx * Sx);
    const geo = Math.sign(sxy) * Math.sqrt(byx * bxy);
    let sse = 0; for (let i = 0; i < n; i++) sse += (y[i] - ayx - byx * x[i]) ** 2;
    return { n, Sx, Sy, Sxx, Syy, Sxy, mx, my, sx2, sy2, sxy, sx: Math.sqrt(sx2), sy: Math.sqrt(sy2), r, byx, ayx, bxy, axy, bRaw, geo, sse, R2: 1 - sse / dyy, dxx, dyy };
  }
  const f = (v, d = 4) => (Math.abs(v) >= 1e5 ? v.toExponential(4) : (+v.toFixed(d)).toString());

  // =====================================================================
  // Section 4
  // =====================================================================
  let X = [], Y = [], meta = {};
  function load() {
    const ds = $("ds").value;
    document.body.classList.toggle("show-sim", ds === "norm");
    document.body.classList.toggle("show-custom", ds === "custom");
    if (DS[ds]) { X = DS[ds].x.slice(); Y = DS[ds].y.slice(); meta = DS[ds]; }
    else if (ds === "norm") {
      const n = clampInt($("simN").value, 5, 5000, 200), rho = Math.max(-1, Math.min(1, +$("simR").value || 0));
      X = []; Y = [];
      for (let i = 0; i < n; i++) { const z1 = gauss(), z2 = gauss(); X.push(50 + 10 * z1); Y.push(100 + 20 * (rho * z1 + Math.sqrt(1 - rho * rho) * z2)); }
      meta = { xl: "x", yl: "y", info: `Simulated: ${n} pairs from a bivariate normal with μ = (50, 100), σ = (10, 20) and population correlation ρ = ${rho}. The sample r fluctuates around ρ.` };
    } else {
      const pts = $("csv").value.split(/\r?\n/).map((l) => l.split(/[,;\t ]+/).filter(Boolean).map(Number)).filter((p) => p.length >= 2 && p.every((v) => isFinite(v)));
      X = pts.map((p) => p[0]); Y = pts.map((p) => p[1]);
      meta = { xl: "x", yl: "y", info: `${X.length} pairs pasted above.` };
    }
    if (X.length < 3) { $("dsInfo").textContent = "At least 3 pairs are needed."; return; }
    render();
  }

  function render() {
    const S = stats(X, Y);
    $("dsInfo").innerHTML = `${meta.info} n = ${S.n}.`;
    // scatter with both lines
    const [x0, x1] = [Math.min(...X), Math.max(...X)], [y0, y1] = [Math.min(...Y), Math.max(...Y)];
    const px = (x1 - x0) * 0.08 || 1, py = (y1 - y0) * 0.08 || 1;
    const xa = x0 - px, xb = x1 + px, ya = y0 - py, yb = y1 + py;
    const lineYX = [[xa, S.ayx + S.byx * xa], [xb, S.ayx + S.byx * xb]];
    // x on y:  x = axy + bxy*y  ->  y = (x - axy)/bxy (vertical line if bxy = 0)
    const lineXY = S.bxy !== 0 ? [[xa, (xa - S.axy) / S.bxy], [xb, (xb - S.axy) / S.bxy]] : [[S.mx, ya], [S.mx, yb]];
    const resid = X.length <= 200 ? X.map((x, i) => ({ type: "line", color: css("--muted"), alpha: 0.45, dash: [2, 3], pts: [[x, Y[i]], [x, S.ayx + S.byx * x]] })) : [];
    plot($("cScatter"), { xMin: xa, xMax: xb, yMin: ya, yMax: yb,
      series: [...resid, { type: "dots", color: css("--text"), r: X.length > 500 ? 1.6 : 3.2, alpha: 0.85, pts: X.map((x, i) => [x, Y[i]]) },
        { type: "line", color: css("--accent"), width: 2.5, pts: lineYX }, { type: "line", color: css("--orange"), width: 2.5, pts: lineXY },
        { type: "dots", color: css("--gold"), r: 6, pts: [[S.mx, S.my]] }],
      legend: [[`y on x: ŷ = ${f(S.ayx, 3)} + ${f(S.byx, 4)}·x`, css("--accent")], [`x on y: x̂ = ${f(S.axy, 3)} + ${f(S.bxy, 4)}·y`, css("--orange")], [`centroid (${f(S.mx, 2)}, ${f(S.my, 2)})`, css("--gold")]], legendAt: S.r >= 0 ? "tl" : "tr" });
    // sums
    const row = (k, v, note = "") => `<tr><td>${k}</td><td class="mono">${v}</td><td class="muted">${note}</td></tr>`;
    $("sums").innerHTML = "<tbody>" +
      row("n", S.n) + row("Σx, Σy", `${f(S.Sx)}, ${f(S.Sy)}`) + row("Σx², Σy²", `${f(S.Sxx)}, ${f(S.Syy)}`) + row("Σxy", f(S.Sxy)) +
      row("x̄, ȳ", `${f(S.mx)}, ${f(S.my)}`) + row("s<sub>x</sub>², s<sub>y</sub>²", `${f(S.sx2)}, ${f(S.sy2)}`, "denominator n − 1") +
      row("s<sub>xy</sub>", f(S.sxy), "covariance") + row("r = s<sub>xy</sub>/(s<sub>x</sub>s<sub>y</sub>)", `<b>${f(S.r, 6)}</b>`) +
      row("R² = 1 − SSE/SST", f(S.R2, 6), `= r² = ${f(S.r * S.r, 6)}`) + "</tbody>";
    $("lines").innerHTML = `<thead><tr><th></th><th>slope</th><th>intercept</th></tr></thead><tbody>` +
      `<tr><td>y on x</td><td class="mono">b<sub>yx</sub> = s<sub>xy</sub>/s<sub>x</sub>² = ${f(S.byx, 6)}</td><td class="mono">a<sub>yx</sub> = ȳ − b<sub>yx</sub>x̄ = ${f(S.ayx, 4)}</td></tr>` +
      `<tr><td>x on y</td><td class="mono">b<sub>xy</sub> = s<sub>xy</sub>/s<sub>y</sub>² = ${f(S.bxy, 6)}</td><td class="mono">a<sub>xy</sub> = x̄ − b<sub>xy</sub>ȳ = ${f(S.axy, 4)}</td></tr>` +
      `<tr><td>raw-sum formula</td><td class="mono" colspan="2">(nΣxy − ΣxΣy)/(nΣx² − (Σx)²) = ${f(S.bRaw, 6)}</td></tr></tbody>`;
    const ok = Math.abs(S.r - S.geo) < 1e-12;
    $("check").className = "verdict " + (ok ? "ind" : "dep");
    $("check").innerHTML = `b<sub>yx</sub> · b<sub>xy</sub> = ${f(S.byx, 6)} × ${f(S.bxy, 6)} = <b>${f(S.byx * S.bxy, 8)}</b> = r² = ${f(S.r * S.r, 8)}<br>` +
      `sign(s<sub>xy</sub>)·√(b<sub>yx</sub> b<sub>xy</sub>) = <b>${S.geo.toFixed(12)}</b><br>r = <b>${S.r.toFixed(12)}</b><br>` +
      `difference: ${Math.abs(S.r - S.geo).toExponential(1)} ${ok ? '<span class="ok">✓ equal up to rounding</span>' : ""}<br>` +
      `<span class="dim">Angle between the two lines: ${angle(S).toFixed(2)}° (0° when |r| = 1, 90° when r = 0).</span>`;
    // SSE(b)
    const span = Math.max(Math.abs(S.byx) * 1.5, 3 * Math.sqrt(S.sse / Math.max(1, S.n - 2) / S.dxx) * 4, 0.5);
    const bs = []; for (let i = 0; i <= 200; i++) bs.push(S.byx - span + (2 * span * i) / 200);
    const sseB = (b) => { const a = S.my - b * S.mx; let s = 0; for (let i = 0; i < X.length; i++) s += (Y[i] - a - b * X[i]) ** 2; return s; };
    const curve = bs.map((b) => [b, sseB(b)]);
    const top = Math.max(...curve.map((c) => c[1]));
    plot($("cSSE"), { xMin: bs[0], xMax: bs[200], yMin: 0, yMax: top * 1.05, ml: 62,
      series: [{ type: "line", color: css("--accent"), width: 2.5, pts: curve }, { type: "dots", color: css("--gold"), r: 5, pts: [[S.byx, S.sse]] }, { type: "line", color: css("--gold"), dash: [4, 3], pts: [[S.byx, 0], [S.byx, top]] }],
      legend: [[`minimum at b = ${f(S.byx, 4)}, S = ${f(S.sse, 2)}`, css("--gold")]], legendAt: "tr" });
    // residuals
    const res = X.map((x, i) => [x, Y[i] - S.ayx - S.byx * x]), rm = Math.max(...res.map((p) => Math.abs(p[1]))) * 1.15 || 1;
    plot($("cRes"), { xMin: xa, xMax: xb, yMin: -rm, yMax: rm,
      series: [{ type: "line", color: css("--muted"), dash: [4, 3], pts: [[xa, 0], [xb, 0]] }, { type: "dots", color: css("--purple"), r: X.length > 500 ? 1.6 : 3, pts: res }] });
    // data table (small datasets)
    if (X.length <= 60) {
      $("dataTable").innerHTML = `<thead><tr><th>i</th><th>x<sub>i</sub></th><th>y<sub>i</sub></th><th>x<sub>i</sub> − x̄</th><th>y<sub>i</sub> − ȳ</th><th>(x<sub>i</sub> − x̄)(y<sub>i</sub> − ȳ)</th><th>ŷ<sub>i</sub></th><th>e<sub>i</sub> = y<sub>i</sub> − ŷ<sub>i</sub></th></tr></thead><tbody>` +
        X.map((x, i) => `<tr><td class="mono">${i + 1}</td><td class="mono">${f(x, 3)}</td><td class="mono">${f(Y[i], 3)}</td><td class="mono">${f(x - S.mx, 3)}</td><td class="mono">${f(Y[i] - S.my, 3)}</td><td class="mono">${f((x - S.mx) * (Y[i] - S.my), 3)}</td><td class="mono">${f(S.ayx + S.byx * x, 3)}</td><td class="mono">${f(Y[i] - S.ayx - S.byx * x, 3)}</td></tr>`).join("") +
        `<tr class="tot"><td>Σ</td><td class="mono">${f(S.Sx, 3)}</td><td class="mono">${f(S.Sy, 3)}</td><td class="mono">0</td><td class="mono">0</td><td class="mono">${f(S.sxy * (S.n - 1), 3)}</td><td></td><td class="mono">${f(res.reduce((a, p) => a + p[1], 0), 10)}</td></tr></tbody>`;
    } else $("dataTable").innerHTML = "";
  }
  function angle(S) {
    const t1 = Math.atan(S.byx), t2 = S.bxy === 0 ? Math.PI / 2 : Math.atan(1 / S.bxy);
    let d = Math.abs(t1 - t2) * 180 / Math.PI; if (d > 90) d = 180 - d; return d;
  }

  // =====================================================================
  // Section 6
  // =====================================================================
  function indep() {
    const n = clampInt($("iN").value, 20, 20000, 500);
    const u = () => 2 * Math.random() - 1;
    const sets = [
      ["cInd", "independent X, Y ~ U(−1, 1)", () => { const x = u(); return [x, u()]; }],
      ["cSq", "Y = X², X ~ U(−1, 1)", () => { const x = u(); return [x, x * x]; }],
      ["cCirc", "(cos Θ, sin Θ), Θ ~ U(0, 2π)", () => { const t = 2 * Math.PI * Math.random(); return [Math.cos(t), Math.sin(t)]; }],
    ];
    const rows = [];
    for (const [id, name, gen] of sets) {
      const pts = Array.from({ length: n }, gen), S = stats(pts.map((p) => p[0]), pts.map((p) => p[1]));
      // dependence check: chi-square test on a 4×4 grid of quantile bins (as in Homework 6)
      const chi = binnedChi(pts);
      rows.push([name, S.r, chi]);
      const ylo = Math.min(...pts.map((p) => p[1])), yhi = Math.max(...pts.map((p) => p[1]));
      plot($(id), { xMin: -1.1, xMax: 1.1, yMin: ylo - 0.1, yMax: yhi + 0.1, ml: 40, xTicks: [-1, 0, 1],
        series: [{ type: "dots", color: css("--accent"), r: n > 3000 ? 1.2 : 2, alpha: 0.7, pts }, { type: "line", color: css("--orange"), width: 2, pts: [[-1.1, S.ayx - 1.1 * S.byx], [1.1, S.ayx + 1.1 * S.byx]] }],
        legend: [[`r = ${S.r.toFixed(3)}`, css("--orange")]], legendAt: "tr" });
    }
    $("indTable").innerHTML = `<thead><tr><th>pairs</th><th>sample r</th><th>|r| / (1/√n)</th><th>χ² independence test on a 4 × 4 grid</th><th>conclusion</th></tr></thead><tbody>` +
      rows.map(([nm, r, c]) => `<tr><td>${nm}</td><td class="mono">${r.toFixed(4)}</td><td class="mono">${(Math.abs(r) * Math.sqrt(n)).toFixed(2)}</td><td class="mono">χ² = ${c.chi.toFixed(1)}, df = 9, p = ${c.p < 1e-4 ? c.p.toExponential(1) : c.p.toFixed(3)}</td><td>${c.p < 0.05 ? '<span class="bad">uncorrelated but dependent</span>' : '<span class="ok">uncorrelated, compatible with independence</span>'}</td></tr>`).join("") +
      `</tbody><caption class="muted" style="caption-side:bottom;text-align:left;padding-top:.4rem">|r|·√n below about 2 means r is compatible with 0. The χ² test (Homework 6) bins x and y into quartiles and checks whether the 16 cells have the counts expected under independence: it detects the non-linear dependence that r misses.</caption>`;
    // sampling distribution of r under independence
    const R = 2000, m = Math.min(n, 500), rs = new Float64Array(R);
    for (let t = 0; t < R; t++) { const x = [], y = []; for (let i = 0; i < m; i++) { x.push(gauss()); y.push(gauss()); } rs[t] = stats(x, y).r; }
    const sd = 1 / Math.sqrt(m), lo = -4.5 * sd, hi = 4.5 * sd, B = 45, w = (hi - lo) / B, h = new Array(B).fill(0);
    for (const r of rs) { const b = Math.floor((r - lo) / w); if (b >= 0 && b < B) h[b]++; }
    const bars = h.map((c, b) => [lo + b * w, lo + (b + 1) * w, c / (R * w)]), pdf = [];
    for (let i = 0; i <= 200; i++) { const x = lo + ((hi - lo) * i) / 200; pdf.push([x, Math.exp(-0.5 * (x / sd) ** 2) / (sd * Math.sqrt(2 * Math.PI))]); }
    let ss = 0; for (const r of rs) ss += r * r;
    plot($("cRdist"), { xMin: lo, xMax: hi, yMin: 0, yMax: Math.max(...bars.map((b) => b[2]), ...pdf.map((p) => p[1])) * 1.12,
      series: [{ type: "bars", color: css("--accent"), alpha: 0.8, bars }, { type: "line", color: css("--red"), width: 2, pts: pdf }],
      legend: [[`n = ${m}: sd of r = ${Math.sqrt(ss / R).toFixed(4)}, 1/√n = ${sd.toFixed(4)}`, css("--red")]], legendAt: "tr" });
  }
  function binnedChi(pts) {
    const q = (arr) => { const s = arr.slice().sort((a, b) => a - b); return [s[Math.floor(s.length / 4)], s[Math.floor(s.length / 2)], s[Math.floor((3 * s.length) / 4)]]; };
    const qx = q(pts.map((p) => p[0])), qy = q(pts.map((p) => p[1]));
    const bin = (v, qs) => (v < qs[0] ? 0 : v < qs[1] ? 1 : v < qs[2] ? 2 : 3);
    const T = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    for (const [x, y] of pts) T[bin(x, qx)][bin(y, qy)]++;
    const N = pts.length, ri = T.map((r) => r.reduce((a, b) => a + b, 0)), cj = [0, 1, 2, 3].map((j) => T.reduce((a, r) => a + r[j], 0));
    let chi = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const e = (ri[i] * cj[j]) / N; if (e > 0) chi += (T[i][j] - e) ** 2 / e; }
    return { chi, p: gammaQ(4.5, chi / 2) };
  }
  function lnGamma(z) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
    z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i); const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  function gammaQ(s, x) {
    if (x <= 0) return 1;
    if (x < s + 1) { let sum = 1 / s, term = sum; for (let k = 1; k < 2000; k++) { term *= x / (s + k); sum += term; if (term < sum * 1e-15) break; } return Math.max(0, 1 - sum * Math.exp(-x + s * Math.log(x) - lnGamma(s))); }
    let b = x + 1 - s, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 2000; i++) { const an = -i * (i - s); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + s * Math.log(x) - lnGamma(s)) * h;
  }

  // =====================================================================
  function init() {
    if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
    $("ds").addEventListener("change", load);
    $("simGo").addEventListener("click", load);
    $("csvGo").addEventListener("click", load);
    $("iRun").addEventListener("click", indep);
    load(); indep();
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { render(); indep(); }, 300); });
  }
  document.addEventListener("DOMContentLoaded", init);
})();
