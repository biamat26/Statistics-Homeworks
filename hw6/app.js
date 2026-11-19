(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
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
  // Statistics
  // =====================================================================
  function lnGamma(z) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
    z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i);
    const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  // regularized upper incomplete gamma Q(s, x): p-value of chi-square = Q(df/2, x/2)
  function gammaQ(s, x) {
    if (x <= 0) return 1;
    if (x < s + 1) { let sum = 1 / s, term = sum; for (let n = 1; n < 2000; n++) { term *= x / (s + n); sum += term; if (term < sum * 1e-15) break; } return Math.max(0, 1 - sum * Math.exp(-x + s * Math.log(x) - lnGamma(s))); }
    let b = x + 1 - s, c = 1e300, d = 1 / b, h = d;
    for (let i = 1; i < 2000; i++) { const an = -i * (i - s); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
    return Math.exp(-x + s * Math.log(x) - lnGamma(s)) * h;
  }
  const pChi = (x, df) => gammaQ(df / 2, x / 2);
  const chiPdf = (x, df) => (x <= 0 ? 0 : Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.log(2) - lnGamma(df / 2)));
  function chiCrit(df, alpha = 0.05) { let lo = 0, hi = 10 + 10 * df; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (pChi(m, df) > alpha) lo = m; else hi = m; } return (lo + hi) / 2; }

  // ---- contingency table from raw records
  function contingency(records) {
    const rows = [...new Set(records.map((r) => r[0]))], cols = [...new Set(records.map((r) => r[1]))];
    const n = rows.map(() => cols.map(() => 0));
    for (const [x, f] of records) n[rows.indexOf(x)][cols.indexOf(f)] += 1;
    return analyse(rows, cols, n);
  }
  function analyse(rows, cols, n) {
    const ri = n.map((r) => r.reduce((a, b) => a + b, 0)), cj = cols.map((_, j) => n.reduce((a, r) => a + r[j], 0));
    const N = ri.reduce((a, b) => a + b, 0);
    const E = n.map((r, i) => r.map((_, j) => (ri[i] * cj[j]) / N));
    let chi2 = 0; const res = n.map((r, i) => r.map((o, j) => { const e = E[i][j]; chi2 += (o - e) ** 2 / e; return (o - e) / Math.sqrt(e); }));
    const df = (rows.length - 1) * (cols.length - 1);
    const p = df > 0 ? pChi(chi2, df) : 1;
    const V = Math.sqrt(chi2 / (N * Math.max(1, Math.min(rows.length, cols.length) - 1)));
    const smallE = E.flat().filter((e) => e < 5).length;
    return { rows, cols, n, ri, cj, N, E, res, chi2, df, p, V, smallE, cells: rows.length * cols.length };
  }

  // =====================================================================
  // State and rendering
  // =====================================================================
  let S = null, records = [], meta = null;
  const pct = (v) => `${(100 * v).toFixed(1)}%`;
  const fmtP = (p) => (p === 0 ? "< 1e-300" : p < 1e-4 ? p.toExponential(2) : p.toFixed(4));
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

  function loadDataset() {
    const ds = $("ds").value;
    document.body.classList.toggle("show-syn", ds === "synthetic");
    document.body.classList.toggle("show-custom", ds === "custom");
    if (ds === "titanic" || ds === "berkeley") { meta = DATA[ds]; records = meta.records; }
    else if (ds === "synthetic") {
      const n = clampInt($("synN").value, 20, 200000, 500), s = +$("synS").value;
      $("synSLabel").textContent = s.toFixed(2);
      records = DATA.synthetic(n, s);
      meta = { name: "Synthetic security alerts", X: "Server", F: "Severity", source: `Synthetic data generated in your browser: ${n} alerts; dependence strength ${s.toFixed(2)} (0 = severity independent of the server). Press Generate for a new sample.` };
    } else {
      const lines = $("csv").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[,;\t]/).map((t) => t.trim()));
      let rec = lines.filter((l) => l.length >= 2 && l[0] !== "" && l[1] !== "");
      let X = "X", F = "F";
      if (rec.length && /^(x|f)$/i.test(rec[0][0]) || (rec.length > 1 && rec[0][0] === "x")) { X = rec[0][0]; F = rec[0][1]; rec = rec.slice(1); }
      records = rec.map((l) => [l[0], l[1]]);
      meta = { name: "Your data", X, F, source: `${records.length} records pasted above.` };
    }
    if (records.length < 2) { $("dsInfo").textContent = "Not enough records."; return; }
    S = contingency(records);
    render();
  }

  function render() {
    const { rows, cols, n, ri, cj, N } = S;
    $("dsInfo").innerHTML = `<b>${meta.name}.</b> ${meta.source} X = <b>${esc(meta.X)}</b> (${rows.length} categories), F = <b>${esc(meta.F)}</b> (${cols.length} categories), n = ${N.toLocaleString("en")} records.`;
    // raw records
    const show = records.slice(0, 8), idx = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i < records.length);
    const far = records.length > 10 ? [Math.floor(records.length / 2), records.length - 1] : [];
    $("rawTable").innerHTML = `<thead><tr><th>#</th><th>${esc(meta.X)} (x)</th><th>${esc(meta.F)} (f)</th></tr></thead><tbody>` +
      idx.map((i) => `<tr><td class="mono">${i + 1}</td><td>${esc(show[i][0])}</td><td>${esc(show[i][1])}</td></tr>`).join("") +
      (far.length ? `<tr><td colspan="3" class="muted">…</td></tr>` + far.map((i) => `<tr><td class="mono">${i + 1}</td><td>${esc(records[i][0])}</td><td>${esc(records[i][1])}</td></tr>`).join("") : "") + "</tbody>";
    // contingency table
    const mode = $("tMode").value;
    const cell = (v) => (mode === "abs" ? v.toLocaleString("en") : mode === "rel" ? (v / N).toFixed(4) : pct(v / N));
    $("ctTable").innerHTML = `<thead><tr><th>${esc(meta.X)} \\ ${esc(meta.F)}</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}<th>total (marginal of X)</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${esc(r)}</td>${n[i].map((v) => `<td class="mono">${cell(v)}</td>`).join("")}<td class="mono tot">${cell(ri[i])}</td></tr>`).join("") +
      `<tr class="tot"><td>total (marginal of F)</td>${cj.map((v) => `<td class="mono">${cell(v)}</td>`).join("")}<td class="mono">${cell(N)}</td></tr></tbody>`;
    // profiles
    $("rowProf").innerHTML = `<thead><tr><th>${esc(meta.X)}</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}<th>total</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${esc(r)}</td>${n[i].map((v) => `<td class="mono">${pct(v / ri[i])}</td>`).join("")}<td class="mono">100%</td></tr>`).join("") +
      `<tr class="tot"><td>marginal</td>${cj.map((v) => `<td class="mono">${pct(v / N)}</td>`).join("")}<td class="mono">100%</td></tr></tbody>`;
    $("colProf").innerHTML = `<thead><tr><th>${esc(meta.X)}</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}<th>marginal</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${esc(r)}</td>${cols.map((_, j) => `<td class="mono">${pct(n[i][j] / cj[j])}</td>`).join("")}<td class="mono tot">${pct(ri[i] / N)}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td>${cols.map(() => `<td class="mono">100%</td>`).join("")}<td class="mono">100%</td></tr></tbody>`;
    drawProfiles();
    // expected + residuals
    $("expTable").innerHTML = `<thead><tr><th>${esc(meta.X)} \\ ${esc(meta.F)}</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}<th>total</th></tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${esc(r)}</td>${S.E[i].map((e) => `<td class="mono${e < 5 ? " bad" : ""}">${e.toFixed(2)}</td>`).join("")}<td class="mono tot">${ri[i].toLocaleString("en")}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td>${cj.map((v) => `<td class="mono">${v.toLocaleString("en")}</td>`).join("")}<td class="mono">${N.toLocaleString("en")}</td></tr></tbody>` +
      `<caption class="muted" style="caption-side:bottom;text-align:left;padding-top:.4rem">Same row and column totals as the observed table. ${S.smallE ? `<span class="bad">${S.smallE} of ${S.cells} cells have E &lt; 5: the χ² approximation is doubtful, trust the permutation p-value.</span>` : "All expected counts are ≥ 5: the χ² approximation is reliable."}</caption>`;
    const heat = (r) => { const a = Math.min(1, Math.abs(r) / 6) * 0.55; return r > 0 ? `rgba(124,156,255,${a})` : `rgba(255,123,123,${a})`; };
    $("resTable").innerHTML = `<thead><tr><th>${esc(meta.X)} \\ ${esc(meta.F)}</th>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>` +
      rows.map((r, i) => `<tr><td>${esc(r)}</td>${n[i].map((o, j) => `<td class="cell" style="background:${heat(S.res[i][j])}"><b>${S.res[i][j] >= 0 ? "+" : ""}${S.res[i][j].toFixed(2)}</b><br><span class="dim">O ${o} · E ${S.E[i][j].toFixed(1)}</span><br><span class="dim">(O−E)²/E = ${((o - S.E[i][j]) ** 2 / S.E[i][j]).toFixed(2)}</span></td>`).join("")}</tr>`).join("") + "</tbody>";
    test();
  }

  function drawProfiles() {
    const { rows, cols, n, ri, cj, N } = S;
    const cv = $("cProf"), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h); ctx.font = "11px ui-monospace, Consolas, monospace";
    const labels = [...rows, "marginal"], data = [...n.map((r, i) => r.map((v) => v / ri[i])), cj.map((v) => v / N)];
    const l = 90, r = 16, t = 26, bh = Math.min(34, (h - t - 10) / labels.length);
    cols.forEach((c, j) => { ctx.fillStyle = COLORS[j % COLORS.length]; ctx.fillRect(l + j * 110, 6, 12, 10); ctx.fillStyle = css("--muted"); ctx.textAlign = "left"; ctx.fillText(c, l + j * 110 + 16, 15); });
    data.forEach((p, i) => {
      const y = t + i * bh + (i === labels.length - 1 ? 6 : 0); let x = l;
      ctx.fillStyle = css("--muted"); ctx.textAlign = "right"; ctx.fillText(labels[i], l - 8, y + bh / 2 + 3);
      p.forEach((v, j) => {
        const wj = v * (w - l - r); ctx.fillStyle = COLORS[j % COLORS.length]; ctx.fillRect(x, y + 3, Math.max(0, wj - 1), bh - 6);
        if (wj > 38) { ctx.fillStyle = "#0b0d12"; ctx.textAlign = "center"; ctx.fillText(pct(v), x + wj / 2, y + bh / 2 + 3); }
        x += wj;
      });
    });
  }

  function test() {
    const { chi2, df, p, V, N } = S, crit = chiCrit(df);
    $("testCards").innerHTML = card("χ² statistic", chi2.toFixed(3), `sum of (O − E)²/E over ${S.cells} cells`) +
      card("degrees of freedom", df, `(${S.rows.length} − 1)(${S.cols.length} − 1)`) +
      card("p-value", fmtP(p), "P(χ²<sub>df</sub> ≥ observed)") +
      card("critical value (α = 5%)", crit.toFixed(3), "reject H₀ if χ² is larger") +
      card("Cramér's V", V.toFixed(3), V < 0.1 ? "negligible association" : V < 0.3 ? "weak association" : V < 0.5 ? "moderate association" : "strong association") +
      card("n", N.toLocaleString("en"), "records");
    const dep = p < 0.05;
    $("verdict").className = "verdict " + (dep ? "dep" : "ind");
    $("verdict").innerHTML = dep
      ? `<b>Reject H₀ at the 5% level:</b> χ² = ${chi2.toFixed(2)} &gt; ${crit.toFixed(2)} (p = ${fmtP(p)}). ${esc(meta.X)} and ${esc(meta.F)} are <b>statistically dependent</b>: the conditional distribution of ${esc(meta.F)} changes with ${esc(meta.X)}. Strength: V = ${V.toFixed(3)}.`
      : `<b>Do not reject H₀ at the 5% level:</b> χ² = ${chi2.toFixed(2)} ≤ ${crit.toFixed(2)} (p = ${fmtP(p)}). The data are <b>compatible with independence</b> of ${esc(meta.X)} and ${esc(meta.F)}: the differences between the conditional profiles are within what chance produces. This is not a proof of independence.`;
    // chi-square curve
    const xmax = Math.max(crit * 2.2, Math.min(chi2 * 1.15, crit * 6), df + 4 * Math.sqrt(2 * df));
    const pts = []; for (let i = 1; i <= 300; i++) { const x = (xmax * i) / 300; pts.push([x, chiPdf(x, df)]); }
    const ym = Math.min(Math.max(...pts.map((q) => q[1])) * 1.15, 1);
    const tail = pts.filter(([x]) => x >= crit).map(([x, y], k, a) => [x, Math.min(x + xmax / 300, xmax), y]);
    const obsX = Math.min(chi2, xmax * 0.995);
    plot($("cChi"), { xMin: 0, xMax: xmax, yMin: 0, yMax: ym,
      series: [{ type: "bars", color: css("--red"), alpha: 0.25, gapless: true, bars: tail }, { type: "line", color: css("--accent"), width: 2, pts },
        { type: "line", color: css("--red"), dash: [5, 4], pts: [[crit, 0], [crit, ym]] }, { type: "line", color: css("--gold"), width: 2.5, pts: [[obsX, 0], [obsX, ym]] }],
      legend: [[`χ² density, df = ${df}`, css("--accent")], [`5% critical value ${crit.toFixed(2)}`, css("--red"), true], [`observed ${chi2.toFixed(2)}${chi2 > xmax ? " (off scale →)" : ""}`, css("--gold")]], legendAt: "tr" });
    permutation();
    // scaling table
    const k = +$("scale").value, scaled = analyse(S.rows, S.cols, S.n.map((r) => r.map((v) => v * k)));
    $("scaleTable").innerHTML = `<thead><tr><th></th><th>n</th><th>χ²</th><th>p-value</th><th>Cramér's V</th><th>decision (α = 5%)</th></tr></thead><tbody>` +
      [["original data", S], [`all counts × ${k}`, scaled]].map(([nm, A]) => `<tr><td>${nm}</td><td class="mono">${Math.round(A.N).toLocaleString("en")}</td><td class="mono">${A.chi2.toFixed(2)}</td><td class="mono">${fmtP(A.p)}</td><td class="mono">${A.V.toFixed(3)}</td><td>${A.p < 0.05 ? '<span class="bad">dependent</span>' : '<span class="ok">compatible with independence</span>'}</td></tr>`).join("") + "</tbody>";
  }

  function permutation() {
    const { rows, cols } = S, R = 2000;
    const xi = Int32Array.from(records, (r) => rows.indexOf(r[0])), fj = Int32Array.from(records, (r) => cols.indexOf(r[1]));
    const nr = rows.length, nc = cols.length, E = S.E.flat(), m = xi.length;
    const sims = new Float64Array(R), cnt = new Float64Array(nr * nc);
    let ge = 0;
    for (let t = 0; t < R; t++) {
      for (let i = m - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const tmp = fj[i]; fj[i] = fj[j]; fj[j] = tmp; }
      cnt.fill(0); for (let i = 0; i < m; i++) cnt[xi[i] * nc + fj[i]]++;
      let c2 = 0; for (let q = 0; q < cnt.length; q++) c2 += (cnt[q] - E[q]) ** 2 / E[q];
      sims[t] = c2; if (c2 >= S.chi2 - 1e-9) ge++;
    }
    const pPerm = (ge + 1) / (R + 1), df = S.df;
    const xmax = Math.max(...sims) * 1.05, crit = chiCrit(df);
    const top = Math.max(xmax, crit * 1.3), bins = 40, bw = top / bins, hist = new Array(bins).fill(0);
    for (const v of sims) { const b = Math.min(bins - 1, Math.floor(v / bw)); hist[b]++; }
    const bars = hist.map((c, b) => [b * bw, (b + 1) * bw, c / (R * bw)]);
    const pts = []; for (let i = 1; i <= 200; i++) { const x = (top * i) / 200; pts.push([x, chiPdf(x, df)]); }
    const ym = Math.min(Math.max(...bars.map((b) => b[2]), ...pts.map((q) => q[1])) * 1.15, 1.2);
    const obsX = Math.min(S.chi2, top * 0.995);
    plot($("cPerm"), { xMin: 0, xMax: top, yMin: 0, yMax: ym,
      series: [{ type: "bars", color: css("--purple"), alpha: 0.7, bars }, { type: "line", color: css("--accent"), width: 2, pts }, { type: "line", color: css("--gold"), width: 2.5, pts: [[obsX, 0], [obsX, ym]] }],
      legend: [[`${R} shuffles`, css("--purple")], [`χ² density, df = ${df}`, css("--accent")], [`observed${S.chi2 > top ? " (off scale →)" : ""}`, css("--gold")], [`permutation p = ${ge === 0 ? `< ${(1 / (R + 1)).toFixed(4)}` : pPerm.toFixed(4)}`, css("--muted")]], legendAt: "tr" });
  }

  // =====================================================================
  // Berkeley by department
  // =====================================================================
  function berkeley() {
    const recs = DATA.berkeley.records, depts = ["A", "B", "C", "D", "E", "F"];
    const all = contingency(recs.map((r) => [r[0], r[1]]));
    const rate = (A, g) => { const i = A.rows.indexOf(g), j = A.cols.indexOf("Admitted"); return A.n[i][j] / A.ri[i]; };
    const appl = (A, g) => A.ri[A.rows.indexOf(g)];
    const rowsD = depts.map((d) => { const A = contingency(recs.filter((r) => r[2] === d).map((r) => [r[0], r[1]])); return { d, A }; });
    const fmtR = (A) => `${pct(rate(A, "Male"))} <span class="dim">(${appl(A, "Male")})</span>`;
    const fmtF = (A) => `${pct(rate(A, "Female"))} <span class="dim">(${appl(A, "Female")})</span>`;
    const tr = (label, A, strong) => `<tr${strong ? ' class="best"' : ""}><td>${label}</td><td class="mono">${fmtR(A)}</td><td class="mono">${fmtF(A)}</td><td class="mono">${A.chi2.toFixed(2)}</td><td class="mono">${fmtP(A.p)}</td><td class="mono">${A.V.toFixed(3)}</td><td>${A.p < 0.05 ? `<span class="bad">dependent</span> · favours ${rate(A, "Male") > rate(A, "Female") ? "men" : "women"}` : '<span class="ok">compatible with independence</span>'}</td></tr>`;
    $("deptTable").innerHTML = `<thead><tr><th>department</th><th>men admitted (applicants)</th><th>women admitted (applicants)</th><th>χ² (1 df)</th><th>p-value</th><th>V</th><th>gender × admission</th></tr></thead><tbody>` +
      tr("<b>All departments together</b>", all, true) + rowsD.map(({ d, A }) => tr(`Department ${d}`, A)).join("") + "</tbody>";
    // chart
    const cv = $("cDept"), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, w, h); ctx.font = "11px ui-monospace, Consolas, monospace";
    const l = 46, b = 26, t = 12, gw = (w - l - 10) / 6, maxApp = Math.max(...rowsD.flatMap(({ A }) => [appl(A, "Male"), appl(A, "Female")]));
    const Y = (v) => h - b - v * (h - b - t);
    ctx.strokeStyle = css("--border"); ctx.fillStyle = css("--muted"); ctx.textAlign = "right";
    for (const v of [0, 0.25, 0.5, 0.75, 1]) { ctx.beginPath(); ctx.moveTo(l, Y(v)); ctx.lineTo(w - 10, Y(v)); ctx.stroke(); ctx.fillText(`${v * 100}%`, l - 6, Y(v) + 4); }
    rowsD.forEach(({ d, A }, k) => {
      const x0 = l + k * gw + gw * 0.12, maxW = gw * 0.36;
      [["Male", css("--accent")], ["Female", css("--orange")]].forEach(([g, col], q) => {
        const bwid = Math.max(4, (maxW * appl(A, g)) / maxApp), cx = x0 + q * (maxW + 6) + (maxW - bwid) / 2;
        ctx.fillStyle = col; ctx.fillRect(cx, Y(rate(A, g)), bwid, Y(0) - Y(rate(A, g)));
      });
      ctx.fillStyle = css("--muted"); ctx.textAlign = "center"; ctx.fillText(d, x0 + maxW + 3, h - b + 15);
    });
    [[`men (overall ${pct(rate(all, "Male"))})`, css("--accent")], [`women (overall ${pct(rate(all, "Female"))})`, css("--orange")]].forEach(([tx, col], i) => {
      ctx.fillStyle = col; ctx.fillRect(w - 230, t + 4 + i * 16, 12, 10); ctx.fillStyle = css("--text"); ctx.textAlign = "left"; ctx.fillText(tx, w - 213, t + 13 + i * 16);
    });
  }

  // =====================================================================
  function init() {
    if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });
    $("ds").addEventListener("change", loadDataset);
    $("synGo").addEventListener("click", loadDataset);
    $("synS").addEventListener("input", () => { $("synSLabel").textContent = (+$("synS").value).toFixed(2); });
    $("csvGo").addEventListener("click", loadDataset);
    $("tMode").addEventListener("change", render);
    $("scale").addEventListener("change", test);
    loadDataset(); berkeley();
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (S) { drawProfiles(); test(); } berkeley(); }, 300); });
  }
  document.addEventListener("DOMContentLoaded", init);
})();
