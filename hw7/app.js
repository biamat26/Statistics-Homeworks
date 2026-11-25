(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const clampInt = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));
  const card = (l, v, h = "") => `<div class="card"><div class="label">${l}</div><div class="value">${v}</div>${h ? `<div class="hint">${h}</div>` : ""}</div>`;
  const COLORS = ["#7c9cff", "#ff9f5a", "#5fcf8f", "#c29bff", "#5fd0d0", "#f2c45a", "#ff7b7b", "#e6e8ee"];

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
  // Random numbers and helpers
  // =====================================================================
  const U = () => Math.random();
  let spare = null;
  function gauss() { if (spare !== null) { const s = spare; spare = null; return s; } let u, v, s; do { u = 2 * U() - 1; v = 2 * U() - 1; s = u * u + v * v; } while (s >= 1 || s === 0); const m = Math.sqrt(-2 * Math.log(s) / s); spare = v * m; return u * m; }
  const phi = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  function Phi(x) { const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y); }
  const logGrid = (max, k = 60) => { const out = new Set(); for (let i = 0; i <= k; i++) out.add(Math.max(1, Math.round(Math.exp((Math.log(max) * i) / k)))); return [...out].sort((a, b) => a - b); };

  const DISTS = {
    exp: { mu: 1, var: 1, label: "Exponential(1)", draw: () => -Math.log(1 - U()) },
    bern: { mu: 0.3, var: 0.21, label: "Bernoulli(0.3)", draw: () => (U() < 0.3 ? 1 : 0) },
    pareto: { mu: 3, var: Infinity, label: "Pareto(1.5)", draw: () => Math.pow(1 - U(), -1 / 1.5) },
    cauchy: { mu: 0, var: NaN, label: "Cauchy (median 0)", draw: () => Math.tan(Math.PI * (U() - 0.5)) },
    unif: { mu: 0.5, var: 1 / 12, label: "Uniform(0,1)", draw: U },
    bern01: { mu: 0.1, var: 0.09, label: "Bernoulli(0.1)", draw: () => (U() < 0.1 ? 1 : 0) },
  };

  // =====================================================================
  // 2. Counterexamples
  // =====================================================================
  async function counterexamples() {
    $("ceRun").disabled = true; await tick();
    const N = +$("ceN").value, m = Math.min(clampInt($("ceM").value, 100, 20000, 2000), Math.floor(4e7 / N)); $("ceM").value = m;
    const cps = logGrid(N, 40).filter((c) => c >= 2);
    const at1 = cps.map(() => 0), win1 = cps.map(() => 0), at2 = cps.map(() => 0), win2 = cps.map(() => 0), cnt1 = cps.map(() => 0), cnt2 = cps.map(() => 0);
    for (let j = 0; j < m; j++) {
      let last1 = 0, last2 = 0, c1 = 0, c2 = 0, ci = 0;
      for (let n = 1; n <= N; n++) {
        const x1 = U() < 1 / n, x2 = U() < 1 / (n * n);
        if (x1) { last1 = n; c1++; }
        if (x2) { last2 = n; c2++; }
        if (n === cps[ci]) {
          if (x1) at1[ci]++; if (x2) at2[ci]++;
          if (last1 > n / 2) win1[ci]++; if (last2 > n / 2) win2[ci]++;
          cnt1[ci] += c1; cnt2[ci] += c2; ci++;
        }
      }
      if (j % 200 === 0) await tick();
    }
    const fr = (a) => cps.map((c, i) => [c, a[i] / m]);
    plot($("cBC"), { xLog: true, xMin: 2, xMax: N, yMin: 0, yMax: 1.05, yTicks: [0, 0.25, 0.5, 0.75, 1],
      series: [
        { type: "line", color: css("--accent"), width: 2.5, pts: fr(win1) }, { type: "line", color: css("--orange"), width: 2.5, pts: fr(win2) },
        { type: "dots", color: css("--accent"), r: 2.5, pts: fr(at1) }, { type: "dots", color: css("--orange"), r: 2.5, pts: fr(at2) },
        { type: "line", color: css("--muted"), dash: [3, 3], pts: [[2, 0.5], [N, 0.5]] },
      ],
      legend: [["1/n: some 1 in (n/2, n]", css("--accent")], ["1/n²: some 1 in (n/2, n]", css("--orange")], ["dots: P(Xn = 1)", css("--muted")]], legendAt: "tr" });
    // spike sequence n·1{U < 1/n}: share of nonzero values and sample mean square
    const us = Float64Array.from({ length: m }, U), nz = [], ms = [];
    for (const n of cps) { let k = 0; for (const u of us) if (u < 1 / n) k++; nz.push([n, k / m]); if (k) ms.push([n, (k * n * n) / m]); }
    plot($("cSpike"), { xLog: true, yLog: true, xMin: 2, xMax: N, yMin: 1e-5, yMax: N * 10,
      series: [
        { type: "line", color: css("--red"), dash: [5, 4], pts: cps.map((n) => [n, n]) },
        { type: "dots", color: css("--red"), pts: ms },
        { type: "line", color: css("--green"), width: 2, pts: nz.filter((p) => p[1] > 0) }, { type: "dots", color: css("--green"), pts: nz.filter((p) => p[1] > 0) },
      ],
      legend: [["P(Xn ≠ 0) = 1/n (simulated)", css("--green")], ["E[Xn²] = n (theory, dashed) and sample", css("--red")]], legendAt: "ml" });
    $("ceRun").disabled = false;
  }

  // =====================================================================
  // 3. LLN
  // =====================================================================
  async function lln() {
    $("llnRun").disabled = true; await tick();
    const D = DISTS[$("llnD").value], eps = Math.max(0.01, +$("llnE").value || 0.1);
    const M = 1000, N = 50000, show = 5000, cps = logGrid(N, 80);
    const outAt = new Float64Array(cps.length), lastOut = new Float64Array(M), paths = [];
    for (let j = 0; j < M; j++) {
      let s = 0, ci = 0, lo = 0; const keep = j < 40 ? [] : null;
      for (let n = 1; n <= N; n++) {
        s += D.draw(); const avg = s / n;
        if (Math.abs(avg - D.mu) > eps) lo = n;
        if (n === cps[ci]) { if (Math.abs(avg - D.mu) > eps) outAt[ci]++; if (keep) keep.push([n, avg]); ci++; }
      }
      lastOut[j] = lo; if (keep) paths.push(keep);
      if (j % 50 === 0) await tick();
    }
    const vis = cps.filter((c) => c <= show);
    const yMin = D.mu - Math.max(1.5, 4 * eps) * (isFinite(D.var) ? Math.sqrt(D.var) : 1), yMax = D.mu + Math.max(1.5, 4 * eps) * (isFinite(D.var) ? Math.sqrt(D.var) : 1) * 1.6;
    plot($("cLLNpaths"), { xLog: true, xMin: 1, xMax: N, yMin, yMax,
      series: [...paths.map((p) => ({ type: "line", color: css("--accent"), alpha: 0.35, width: 1, pts: p.map(([n, v]) => [n, Math.max(yMin, Math.min(yMax, v))]) })),
        { type: "line", color: css("--gold"), dash: [5, 4], pts: [[1, D.mu + eps], [N, D.mu + eps]] }, { type: "line", color: css("--gold"), dash: [5, 4], pts: [[1, D.mu - eps], [N, D.mu - eps]] }] });
    const pAt = cps.map((c, i) => [c, outAt[i] / M]).filter((p) => p[0] <= show);
    const pSup = vis.map((c) => [c, lastOut.reduce((a, l) => a + (l > c ? 1 : 0), 0) / M]);
    const series = [{ type: "line", color: css("--gold"), width: 2.5, pts: pSup }, { type: "line", color: css("--accent"), width: 2.5, pts: pAt }];
    const legend = [["P(sup k≥n |X̄k − μ| > ε)  (a.s.)", css("--gold")], ["P(|X̄n − μ| > ε)  (in probability)", css("--accent")]];
    if (isFinite(D.var)) { series.push({ type: "line", color: css("--red"), dash: [5, 4], pts: vis.map((c) => [c, Math.min(1, D.var / (c * eps * eps))]) }); legend.push(["Chebyshev σ²/(nε²)", css("--red"), true]); }
    plot($("cLLNprob"), { xLog: true, xMin: 1, xMax: show, yMin: 0, yMax: 1.05, yTicks: [0, 0.25, 0.5, 0.75, 1], series, legend, legendAt: "bl" });
    $("llnRun").disabled = false;
  }

  // =====================================================================
  // 4. CLT
  // =====================================================================
  async function clt() {
    $("cltRun").disabled = true; await tick();
    const key = $("cltD").value === "bern" ? "bern01" : $("cltD").value, D = DISTS[key], sd = Math.sqrt(D.var);
    const ns = [1, 2, 5, 10, 30, 100], m = 10000;
    $("cltGrid").innerHTML = ns.map((n) => `<figure><canvas id="z${n}"></canvas><figcaption>n = ${n} · KS = <span id="ks${n}"></span></figcaption></figure>`).join("");
    const normal = []; for (let i = 0; i <= 160; i++) { const x = -4 + (8 * i) / 160; normal.push([x, phi(x)]); }
    for (const n of ns) {
      const z = new Float64Array(m);
      for (let j = 0; j < m; j++) { let s = 0; for (let i = 0; i < n; i++) s += D.draw(); z[j] = (Math.sqrt(n) * (s / n - D.mu)) / sd; }
      const lat = key === "bern01" ? 1 / (sd * Math.sqrt(n)) : 0;
      let w = 8 / 40; if (lat) w = Math.max(1, Math.round(w / lat)) * lat;
      const z0 = lat ? (-n * D.mu) / (sd * Math.sqrt(n)) : -4;
      const bins = new Map();
      for (const v of z) { const b = Math.floor((v - z0) / w + (lat ? 0.5 : 0)); bins.set(b, (bins.get(b) || 0) + 1); }
      const bars = [...bins].map(([b, c]) => { const a = z0 + (b - (lat ? 0.5 : 0)) * w; return [a, a + w, c / (m * w)]; }).filter((b) => b[1] > -4 && b[0] < 4);
      const sorted = Float64Array.from(z).sort(); let ks = 0;
      for (let i = 0; i < m; ) { let j = i; while (j < m && sorted[j] === sorted[i]) j++; const F = Phi(sorted[i]); ks = Math.max(ks, Math.abs(j / m - F), Math.abs(i / m - F)); i = j; }
      $(`ks${n}`).textContent = ks.toFixed(3);
      plot($(`z${n}`), { xMin: -4, xMax: 4, yMin: 0, yMax: Math.min(1.5, Math.max(0.55, ...bars.map((b) => b[2])) * 1.08), ml: 34, xTicks: [-4, -2, 0, 2, 4], yTicks: [0, 0.2, 0.4],
        series: [{ type: "bars", color: css("--accent"), alpha: 0.8, bars }, { type: "line", color: css("--red"), width: 2, pts: normal }] });
      await tick();
    }
    // paths of Z_n
    const N = 100000, cps = logGrid(N, 120), paths = [];
    for (let j = 0; j < 12; j++) { let s = 0, ci = 0; const p = []; for (let n = 1; n <= N; n++) { s += D.draw(); if (n === cps[ci]) { p.push([n, (Math.sqrt(n) * (s / n - D.mu)) / sd]); ci++; } } paths.push(p); }
    const lil = cps.filter((n) => n >= 3).map((n) => [n, Math.sqrt(2 * Math.log(Math.log(n)))]);
    plot($("cZpaths"), { xLog: true, xMin: 1, xMax: N, yMin: -4.5, yMax: 4.5,
      series: [...paths.map((p, i) => ({ type: "line", color: COLORS[i % COLORS.length], alpha: 0.75, width: 1.3, pts: p })),
        { type: "line", color: css("--text"), dash: [5, 4], pts: lil }, { type: "line", color: css("--text"), dash: [5, 4], pts: lil.map(([n, v]) => [n, -v]) }] });
    $("cltRun").disabled = false;
  }

  // =====================================================================
  // 5. Why sqrt(n): independence vs correlation
  // =====================================================================
  async function sqrtn() {
    $("sqRun").disabled = true; await tick();
    const rho = Math.min(0.95, Math.max(0, +$("rho").value || 0)), R = 2000;
    const ns = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000], N = ns[ns.length - 1];
    const acc = [0, 1, 2].map(() => ns.map(() => 0)), acc2 = [0, 1, 2].map(() => ns.map(() => 0));
    const a = Math.sqrt(rho), b = Math.sqrt(1 - rho), c = Math.sqrt(1 - rho * rho);
    for (let r = 0; r < R; r++) {
      const w = gauss(); let s0 = 0, s1 = 0, s2 = 0, x2 = gauss(), ci = 0;
      for (let n = 1; n <= N; n++) {
        const z = gauss();
        s0 += z; s1 += a * w + b * gauss();
        if (n > 1) x2 = rho * x2 + c * z; s2 += x2;
        if (n === ns[ci]) { const m = [s0 / n, s1 / n, s2 / n]; for (let k = 0; k < 3; k++) { acc[k][ci] += m[k]; acc2[k][ci] += m[k] * m[k]; } ci++; }
      }
      if (r % 200 === 0) await tick();
    }
    const sdv = (k) => ns.map((n, i) => [n, Math.sqrt(acc2[k][i] / R - (acc[k][i] / R) ** 2)]);
    const arVar = (n) => { let s = n; for (let k = 1; k < n; k++) s += 2 * (n - k) * Math.pow(rho, k); return s / (n * n); };
    const cols = [css("--accent"), css("--red"), css("--green")];
    plot($("cSqrt"), { xLog: true, yLog: true, xMin: 1, xMax: N, yMin: 0.01, yMax: 1.5,
      series: [
        { type: "line", color: cols[0], dash: [5, 4], pts: ns.map((n) => [n, 1 / Math.sqrt(n)]) },
        { type: "line", color: cols[1], dash: [5, 4], pts: ns.map((n) => [n, Math.sqrt(1 / n + (rho * (n - 1)) / n)]) },
        { type: "line", color: cols[2], dash: [5, 4], pts: ns.map((n) => [n, Math.sqrt(arVar(n))]) },
        ...[0, 1, 2].map((k) => ({ type: "dots", color: cols[k], r: 3.5, pts: sdv(k) })),
      ],
      legend: [["independent: σ/√n", cols[0]], [`equicorrelated ρ = ${rho}: → √ρ·σ`, cols[1]], [`AR(1) φ = ${rho}: √n rate, fewer effective obs.`, cols[2]]], legendAt: "bl" });
    $("sqRun").disabled = false;
  }

  // =====================================================================
  // 8. IDS example
  // =====================================================================
  function ids() {
    const p = Math.min(0.5, Math.max(1e-5, +$("idsP").value || 0.001)), s = Math.min(1, Math.max(0.01, +$("idsS").value || 0.99)), f = Math.min(0.5, Math.max(1e-4, +$("idsF").value || 0.01));
    const K = clampInt($("idsK").value, 1, 5, 1);
    const post = (prior, k) => { const o = (prior / (1 - prior)) * Math.pow(s / f, k); return o / (1 + o); };
    const N = 100000, att = N * p, det = att * s, fa = (N - att) * f, pr = post(p, K);
    const fmtN = (v) => (v >= 100 ? Math.round(v).toLocaleString("en") : v.toFixed(1));
    $("idsOut").innerHTML =
      `<div class="freq"><div class="fb">Out of <b>${N.toLocaleString("en")}</b> sessions</div>
        <div class="fr"><div class="fb att">${fmtN(att)} attacks<br><span>prior P(attack) = ${p}</span></div><div class="fb norm">${fmtN(N - att)} normal sessions</div></div>
        <div class="fr"><div class="fb att">${fmtN(det)} raise an alarm<br><span>× P(alarm | attack) = ${s}</span></div><div class="fb norm">${fmtN(fa)} raise a false alarm<br><span>× P(alarm | normal) = ${f}</span></div></div>
        <div class="fb res">Of the ${fmtN(det + fa)} alarms, only ${fmtN(det)} are attacks:<br>P(attack | alarm) = ${fmtN(det)} / ${fmtN(det + fa)} = <b>${(100 * post(p, 1)).toFixed(2)}%</b></div></div>` +
      `<div class="info-grid">` +
      card("Prior odds", `1 : ${((1 - p) / p).toFixed(0)}`, `P(attack) = ${p}`) +
      card("Likelihood ratio", (s / f).toFixed(1), "P(alarm | attack) / P(alarm | normal)") +
      card(`Posterior after ${K} alarm${K > 1 ? "s" : ""}`, `${(100 * pr).toFixed(2)}%`, `posterior odds = prior odds × LR${K > 1 ? `<sup>${K}</sup>` : ""}`) +
      card("Missed attacks", fmtN(att * (1 - s)), "attacks without an alarm, per 100 000 sessions") + `</div>`;
    const ks = [0, 1, 2, 3, 4, 5];
    const lines = [[p / 10, css("--green"), `base rate ${+(p / 10).toPrecision(2)}`], [p, css("--accent"), `base rate ${p}`], [Math.min(0.5, p * 10), css("--orange"), `base rate ${+Math.min(0.5, p * 10).toPrecision(2)}`]];
    plot($("cIds"), { xMin: 0, xMax: 5, yMin: 0, yMax: 1.02, xTicks: ks, yTicks: [0, 0.25, 0.5, 0.75, 1],
      series: lines.flatMap(([pp, col]) => { const pts = ks.map((k) => [k, post(pp, k)]); return [{ type: "line", color: col, width: 2.5, pts }, { type: "dots", color: col, r: 3.5, pts }]; }),
      legend: lines.map(([, col, t]) => [t, col]), legendAt: "br" });
  }

  // =====================================================================
  // 9. Beta–Binomial
  // =====================================================================
  function lnGamma(z) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
    z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i); const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  const betaPdf = (x, a, b) => (x <= 0 || x >= 1 ? 0 : Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) + lnGamma(a + b) - lnGamma(a) - lnGamma(b)));
  function betaStats(a, b, G = 4000) { // quantiles on a midpoint grid
    const xs = [], cdf = []; let c = 0;
    for (let i = 0; i < G; i++) { const x = (i + 0.5) / G; c += betaPdf(x, a, b) / G; xs.push(x); cdf.push(c); }
    const q = (p) => { const t = p * c; let i = 0; while (i < G - 1 && cdf[i] < t) i++; return xs[i]; };
    let gt = 0; for (let i = 0; i < G; i++) if (xs[i] > 0.5) gt += betaPdf(xs[i], a, b) / G;
    return { mean: a / (a + b), lo: q(0.025), hi: q(0.975), map: a > 1 && b > 1 ? (a - 1) / (a + b - 2) : a <= 1 && b > 1 ? 0 : a > 1 && b <= 1 ? 1 : NaN, pgt: gt / c };
  }
  const PRIORS = [["1,1", "Uniform", "--accent"], ["0.5,0.5", "Jeffreys", "--green"], ["2,20", "Sceptical", "--orange"], ["20,5", "Confident", "--purple"]];
  let seq = [];
  function newData() { const t = Math.min(0.99, Math.max(0.01, +$("thetaT").value || 0.3)); seq = Array.from({ length: 500 }, () => (U() < t ? 1 : 0)); beta(); }

  function beta() {
    const n = +$("betaN").value, k = seq.slice(0, n).reduce((a, b) => a + b, 0), t = +$("thetaT").value;
    $("betaNL").textContent = `n = ${n}, k = ${k} successes`;
    const [a, b] = $("prior").value.split(",").map(Number);
    const grid = []; for (let i = 1; i < 400; i++) grid.push(i / 400);
    const prior = grid.map((x) => [x, betaPdf(x, a, b)]), lik = grid.map((x) => [x, betaPdf(x, k + 1, n - k + 1)]), post = grid.map((x) => [x, betaPdf(x, a + k, b + n - k)]);
    const ym = Math.min(40, Math.max(...prior.map((p) => p[1]), ...lik.map((p) => p[1]), ...post.map((p) => p[1])) * 1.1);
    plot($("cBeta"), { xMin: 0, xMax: 1, yMin: 0, yMax: ym,
      series: [{ type: "line", color: css("--muted"), dash: [5, 4], width: 2, pts: prior }, { type: "line", color: css("--orange"), width: 2, pts: lik }, { type: "line", color: css("--accent"), width: 3, pts: post },
        { type: "line", color: css("--gold"), dash: [2, 3], pts: [[t, 0], [t, ym]] }],
      legend: [[`prior Beta(${a}, ${b})`, css("--muted"), true], [`likelihood (k = ${k}, n = ${n})`, css("--orange")], [`posterior Beta(${a + k}, ${b + n - k})`, css("--accent")], [`true θ = ${t}`, css("--gold"), true]], legendAt: "tr" });
    // influence of the prior along the data sequence
    const steps = []; for (let m = 0; m <= 500; m += m < 50 ? 2 : 10) steps.push(m);
    const series = [], legend = [];
    for (const [pv, name, col] of PRIORS) {
      const [pa, pb] = pv.split(",").map(Number); const means = [], bands = [];
      for (const m of steps) { const kk = seq.slice(0, m).reduce((x, y) => x + y, 0), st = betaStats(pa + kk, pb + m - kk, 1500); means.push([m, st.mean]); bands.push([m - 1, m + 1, st.hi, st.lo]); }
      series.push({ type: "bars", color: css(col), alpha: 0.12, gapless: true, bars: bands }, { type: "line", color: css(col), width: 2, pts: means });
      legend.push([name, css(col)]);
    }
    series.push({ type: "line", color: css("--gold"), dash: [5, 4], pts: [[0, t], [500, t]] }, { type: "line", color: css("--text"), dash: [2, 3], pts: [[n, 0], [n, 1]] });
    plot($("cPriors"), { xMin: 0, xMax: 500, yMin: 0, yMax: 1, yTicks: [0, 0.25, 0.5, 0.75, 1], series, legend, legendAt: "tr" });
    // table
    const mle = n ? k / n : NaN, se = n ? Math.sqrt((mle * (1 - mle)) / n) : NaN;
    $("betaTable").innerHTML = `<thead><tr><th>prior</th><th>prior mean</th><th>posterior</th><th>posterior mean</th><th>MAP</th><th>95% credible interval</th><th>P(θ &gt; 0.5 | data)</th></tr></thead><tbody>` +
      PRIORS.map(([pv, name]) => { const [pa, pb] = pv.split(",").map(Number), st = betaStats(pa + k, pb + n - k); return `<tr${pv === $("prior").value ? ' class="best"' : ""}><td>${name} Beta(${pa}, ${pb})</td><td class="mono">${(pa / (pa + pb)).toFixed(3)}</td><td class="mono">Beta(${pa + k}, ${pb + n - k})</td><td class="mono">${st.mean.toFixed(3)}</td><td class="mono">${isNaN(st.map) ? "—" : st.map.toFixed(3)}</td><td class="mono">[${st.lo.toFixed(3)}, ${st.hi.toFixed(3)}]</td><td class="mono">${st.pgt.toFixed(3)}</td></tr>`; }).join("") +
      `<tr><td>Frequentist (maximum likelihood)</td><td>—</td><td>—</td><td class="mono">k/n = ${n ? mle.toFixed(3) : "undefined"}</td><td>—</td><td class="mono">${n ? `[${Math.max(0, mle - 1.96 * se).toFixed(3)}, ${Math.min(1, mle + 1.96 * se).toFixed(3)}]` : "—"} <span class="dim">(Wald)</span></td><td>—</td></tr></tbody>` +
      `<caption class="muted" style="caption-side:bottom;text-align:left;padding-top:.4rem">True θ = ${t}. With n = 0 the posterior is the prior; with k = 0 or k = n the Wald interval collapses to a point, while the Bayesian intervals stay sensible.</caption>`;
  }

  // =====================================================================
  async function init() {
    if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
    $("ceRun").addEventListener("click", counterexamples);
    $("llnRun").addEventListener("click", lln);
    $("llnD").addEventListener("change", lln);
    $("cltRun").addEventListener("click", clt);
    $("cltD").addEventListener("change", clt);
    $("sqRun").addEventListener("click", sqrtn);
    for (const id of ["idsP", "idsS", "idsF", "idsK"]) $(id).addEventListener("input", ids);
    $("betaN").addEventListener("input", beta);
    $("prior").addEventListener("change", beta);
    $("betaNew").addEventListener("click", newData);
    $("thetaT").addEventListener("change", newData);
    ids(); newData();
    await counterexamples(); await lln(); await clt(); await sqrtn();
  }
  document.addEventListener("DOMContentLoaded", init);
})();
