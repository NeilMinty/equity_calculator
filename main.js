// main.js
import { calculate, counterLadder, formatMoney, formatPercent, formatOdds } from './calc.js';

// ── Defaults ──────────────────────────────────────────────────────
const DEFAULTS = {
  market: 150, start: 75, stepUp: 90, stepUpYears: 2,
  vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
};

// ── URL param sync ────────────────────────────────────────────────
const PARAM_KEYS = Object.keys(DEFAULTS);

function readParams() {
  const sp = new URLSearchParams(location.search);
  const vals = { ...DEFAULTS };
  for (const k of PARAM_KEYS) {
    if (sp.has(k)) {
      const n = parseFloat(sp.get(k));
      if (isFinite(n)) vals[k] = n;
    }
  }
  return vals;
}

function writeParams(inputs) {
  const sp = new URLSearchParams();
  for (const k of PARAM_KEYS) sp.set(k, inputs[k]);
  history.replaceState(null, '', `?${sp}`);
}

function clearParams() {
  history.replaceState(null, '', location.pathname);
}

// ── Form helpers ──────────────────────────────────────────────────
const CLAMPS = {
  market:      [20, 1000],
  start:       [0, 999],
  stepUp:      [0, 999],
  stepUpYears: [0, 10],
  vestYears:   [0.5, 10],
  equity:      [0.01, 100],
  targetExit:  [0.1, 10000],
  realisticExit:[0.1, 10000],
  chance:      [1, 99],
};

function clamp(k, v) {
  const [lo, hi] = CLAMPS[k];
  return Math.min(hi, Math.max(lo, v));
}

function formValues() {
  const vals = {};
  for (const k of PARAM_KEYS) {
    const el = document.getElementById(k);
    const n  = parseFloat(el.value);
    vals[k]  = isFinite(n) ? clamp(k, n) : DEFAULTS[k];
  }
  return vals;
}

function setForm(inputs) {
  for (const k of PARAM_KEYS) {
    document.getElementById(k).value = inputs[k];
  }
}

// ── Render ────────────────────────────────────────────────────────
function render(inputs) {
  const r   = calculate(inputs);
  const eq  = formatPercent(inputs.equity);
  const vy  = inputs.vestYears;

  // Headline
  const headline = document.getElementById('headline');
  if (r.sacrifice <= 0) {
    headline.innerHTML = 'No salary given up. The equity is a bonus.';
  } else {
    headline.innerHTML =
      `<span class="sacrifice">${formatMoney(r.sacrifice)}</span> in. ` +
      `At ${eq}, that values the business at ` +
      `<span class="equity">${formatMoney(r.impliedValuation)}</span>.`;
  }

  // Summary
  const summary = document.getElementById('summary');
  if (r.sacrifice <= 0) {
    summary.textContent = '';
  } else {
    const coverWord = r.shortfall >= 0 ? 'covers it' : 'falls short';
    const coverAmt  = formatMoney(Math.abs(r.shortfall));
    const cls       = r.shortfall >= 0 ? 'cover' : 'short';
    summary.innerHTML =
      `Giving up ${formatMoney(r.sacrifice)} over ${vy} years. ` +
      `At ${formatMoney(inputs.realisticExit * 1000)} (${formatPercent(inputs.chance)} odds), ` +
      `${eq} is worth ${formatMoney(r.stakeRealistic)} risk-adjusted -- ` +
      `<span class="${cls}">${coverWord} by ${coverAmt}</span>.`;
  }

  // Key figures
  renderKeyFigures(r, inputs);

  // Chart
  drawChart(inputs, r);

  // Ladder
  renderLadder(inputs, r);

  // Paragraph
  renderParagraph(inputs, r);
}

// ── Key figures ───────────────────────────────────────────────────
function renderKeyFigures(r, inputs) {
  const kf = document.getElementById('keyFigures');
  kf.innerHTML = `
    <div class="kf">
      <span class="kf-label">Salary given up</span>
      <span class="kf-value red">${formatMoney(r.sacrifice)}</span>
    </div>
    <div class="kf">
      <span class="kf-label">Implied valuation (break-even exit)</span>
      <span class="kf-value teal">${formatMoney(r.impliedValuation)}</span>
    </div>
    <div class="kf">
      <span class="kf-label">Risk-adjusted break-even</span>
      <span class="kf-value">${formatMoney(r.riskAdjustedBreakEven)}</span>
    </div>
    <div class="kf">
      <span class="kf-label">Odds needed at ${formatMoney(inputs.targetExit * 1000)} target</span>
      <span class="kf-value yellow">${formatOdds(r.oddsNeeded)}</span>
    </div>
  `;
}

// ── Chart ─────────────────────────────────────────────────────────
const X_MIN_M = 1, X_MAX_M = 500;   // £m
const Y_MIN_K = 10, Y_MAX_K = 100000; // £k (£10k to £100m)

function logT(v, lo, hi) {
  return (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo));
}

function drawChart(inputs, r) {
  const wrap = document.querySelector('.chart-wrapper');
  const W    = wrap.clientWidth;
  const H    = wrap.clientHeight;
  if (W < 10 || H < 10) return;

  const ml = 62, mr = 18, mt = 20, mb = 44;
  const pw = W - ml - mr;
  const ph = H - mt - mb;

  const xPx = m => ml + logT(m, X_MIN_M, X_MAX_M) * pw;
  const yPx = k => mt + ph - logT(k, Y_MIN_K, Y_MAX_K) * ph;

  const eq = inputs.equity / 100;
  const ch = inputs.chance / 100;

  // Equity curves: 200 log-spaced points
  const ptsC = [], ptsR = []; // certain, risk-adjusted
  for (let i = 0; i <= 200; i++) {
    const m    = Math.pow(10, Math.log10(X_MIN_M) + i / 200 * Math.log10(X_MAX_M / X_MIN_M));
    const sk   = eq * m * 1000;   // stake certain £k
    const rk   = sk * ch;          // stake risk-adj £k
    if (sk >= Y_MIN_K && sk <= Y_MAX_K * 2) ptsC.push([xPx(m), yPx(Math.min(sk, Y_MAX_K))]);
    if (rk >= Y_MIN_K && rk <= Y_MAX_K * 2) ptsR.push([xPx(m), yPx(Math.min(rk, Y_MAX_K))]);
  }

  const toPolyline = pts => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  // Sacrifice y-position (clamped to chart)
  const sacK     = Math.max(Y_MIN_K, Math.min(r.sacrifice, Y_MAX_K));
  const sacY     = r.sacrifice > 0 ? yPx(sacK) : null;

  // Break-even x-position
  const beM      = r.riskAdjustedBreakEven / 1000; // £k -> £m
  const beInRange = isFinite(beM) && beM > X_MIN_M && beM < X_MAX_M && r.sacrifice > 0;
  const beX      = beInRange ? xPx(beM) : null;
  const beY      = beInRange ? yPx(r.sacrifice) : null;

  // Vertical marker lines for realistic and target exits
  const realM   = inputs.realisticExit;
  const targM   = inputs.targetExit;
  const realInRange = realM > X_MIN_M && realM < X_MAX_M;
  const targInRange = targM > X_MIN_M && targM < X_MAX_M;

  // X-axis ticks
  const xTicks = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  // Y-axis ticks
  const yTicks = [10, 50, 100, 500, 1000, 5000, 10000, 50000, 100000];

  const minTickSpacingX = W < 480 ? 40 : 28;

  function xTickLabel(m) {
    if (m >= 1000) return `£${m/1000}bn`;
    return `£${m}m`;
  }
  function yTickLabel(k) {
    if (k >= 1000) return `£${k/1000}m`;
    return `£${k}k`;
  }

  // Filter x ticks that are too close together
  const visXTicks = [];
  let lastXPx = -Infinity;
  for (const m of xTicks) {
    const px = xPx(m);
    if (px - lastXPx >= minTickSpacingX && px >= ml && px <= ml + pw) {
      visXTicks.push(m);
      lastXPx = px;
    }
  }

  const fontSize = W < 480 ? 9 : 10;

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`;

  // Clip path for plot area
  svg += `<defs>
    <clipPath id="plot">
      <rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>
    </clipPath>
  </defs>`;

  // Plot background
  svg += `<rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="rgba(255,255,255,0.025)" rx="2"/>`;

  // Grid lines (Y)
  for (const k of yTicks) {
    const y = yPx(k);
    if (y < mt || y > mt + ph) continue;
    svg += `<line x1="${ml}" y1="${y.toFixed(1)}" x2="${ml+pw}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.07)" stroke-width="1"/>`;
  }

  // Vertical exits (yellow dashed)
  if (realInRange) {
    const rx = xPx(realM);
    svg += `<line x1="${rx.toFixed(1)}" y1="${mt}" x2="${rx.toFixed(1)}" y2="${mt+ph}"
      stroke="#f7e463" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" clip-path="url(#plot)"/>`;
    svg += `<text x="${(rx+4).toFixed(1)}" y="${(mt+12).toFixed(1)}"
      font-size="${fontSize}" fill="#f7e463" opacity="0.85">${formatMoney(realM * 1000)} realistic</text>`;
  }
  if (targInRange && Math.abs(xPx(targM) - xPx(realM)) > 30) {
    const tx = xPx(targM);
    svg += `<line x1="${tx.toFixed(1)}" y1="${mt}" x2="${tx.toFixed(1)}" y2="${mt+ph}"
      stroke="#f7e463" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" clip-path="url(#plot)"/>`;
    svg += `<text x="${(tx+4).toFixed(1)}" y="${(mt+24).toFixed(1)}"
      font-size="${fontSize}" fill="#f7e463" opacity="0.85">${formatMoney(targM * 1000)} target</text>`;
  }

  // Sacrifice line (red horizontal)
  if (sacY !== null) {
    svg += `<line x1="${ml}" y1="${sacY.toFixed(1)}" x2="${ml+pw}" y2="${sacY.toFixed(1)}"
      stroke="#e8452c" stroke-width="1.5" stroke-dasharray="none" clip-path="url(#plot)"/>`;
    svg += `<text x="${(ml+4).toFixed(1)}" y="${(sacY-4).toFixed(1)}"
      font-size="${fontSize}" fill="#e8452c">Salary given up</text>`;
  }

  // Faded teal (certain)
  if (ptsC.length > 1) {
    svg += `<polyline points="${toPolyline(ptsC)}"
      fill="none" stroke="#4fc1c6" stroke-width="1.5" stroke-opacity="0.3" clip-path="url(#plot)"/>`;
  }

  // Teal (risk-adjusted)
  if (ptsR.length > 1) {
    svg += `<polyline points="${toPolyline(ptsR)}"
      fill="none" stroke="#4fc1c6" stroke-width="2" clip-path="url(#plot)"/>`;
  }

  // Break-even marker
  if (beX !== null && beY !== null) {
    svg += `<circle cx="${beX.toFixed(1)}" cy="${beY.toFixed(1)}" r="5"
      fill="#4fc1c6" stroke="#0b1433" stroke-width="1.5"/>`;
    const labelX = beX + 8;
    const anchor = labelX + 80 > ml + pw ? 'end' : 'start';
    const labelXAdj = anchor === 'end' ? beX - 8 : labelX;
    svg += `<text x="${labelXAdj.toFixed(1)}" y="${(beY - 7).toFixed(1)}"
      font-size="${fontSize}" fill="#4fc1c6" text-anchor="${anchor}">
      Break-even ${formatMoney(beM * 1000)}</text>`;
  }

  // Legend
  const ly = mt + ph + 36;
  svg += `<line x1="${ml}" y1="${ly}" x2="${ml+18}" y2="${ly}" stroke="#e8452c" stroke-width="1.5"/>`;
  svg += `<text x="${ml+22}" y="${ly+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Salary given up</text>`;
  const leg2x = W < 480 ? ml : ml + 130;
  const leg2y = W < 480 ? ly + 14 : ly;
  svg += `<line x1="${leg2x}" y1="${leg2y}" x2="${leg2x+18}" y2="${leg2y}" stroke="#4fc1c6" stroke-width="2"/>`;
  svg += `<text x="${leg2x+22}" y="${leg2y+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Stake (risk-adjusted)</text>`;
  const leg3x = W < 480 ? ml : ml + 290;
  const leg3y = W < 480 ? ly + 28 : ly;
  if (leg3x < W - 60) {
    svg += `<line x1="${leg3x}" y1="${leg3y}" x2="${leg3x+18}" y2="${leg3y}" stroke="#4fc1c6" stroke-width="1.5" stroke-opacity="0.3"/>`;
    svg += `<text x="${leg3x+22}" y="${leg3y+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Stake (certain)</text>`;
  }

  // X axis
  svg += `<line x1="${ml}" y1="${mt+ph}" x2="${ml+pw}" y2="${mt+ph}" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>`;
  for (const m of visXTicks) {
    const x = xPx(m);
    svg += `<line x1="${x.toFixed(1)}" y1="${mt+ph}" x2="${x.toFixed(1)}" y2="${mt+ph+4}" stroke="rgba(255,255,255,0.3)" stroke-width="1"/>`;
    svg += `<text x="${x.toFixed(1)}" y="${mt+ph+14}" font-size="${fontSize}" text-anchor="middle" fill="rgba(255,255,255,0.5)">${xTickLabel(m)}</text>`;
  }
  svg += `<text x="${(ml+pw/2).toFixed(1)}" y="${mt+ph+30}" font-size="${fontSize}" text-anchor="middle" fill="rgba(255,255,255,0.4)">Exit value</text>`;

  // Y axis
  svg += `<line x1="${ml}" y1="${mt}" x2="${ml}" y2="${mt+ph}" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>`;
  let lastYPx = Infinity;
  for (const k of [...yTicks].reverse()) {
    const y = yPx(k);
    if (y < mt || y > mt + ph) continue;
    if (lastYPx - y < 14) continue;
    svg += `<line x1="${ml-4}" y1="${y.toFixed(1)}" x2="${ml}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.3)" stroke-width="1"/>`;
    svg += `<text x="${(ml-7).toFixed(1)}" y="${(y+3).toFixed(1)}" font-size="${fontSize}" text-anchor="end" fill="rgba(255,255,255,0.5)">${yTickLabel(k)}</text>`;
    lastYPx = y;
  }
  svg += `<text x="${(ml-46).toFixed(1)}" y="${(mt+ph/2).toFixed(1)}" font-size="${fontSize}" text-anchor="middle" fill="rgba(255,255,255,0.4)"
    transform="rotate(-90,${(ml-46).toFixed(1)},${(mt+ph/2).toFixed(1)})">Value</text>`;

  svg += '</svg>';

  document.getElementById('chart').outerHTML = svg;
  // Re-attach id after replacing outerHTML
  document.querySelector('.chart-wrapper svg').id = 'chart';
}

// ── Counter ladder ────────────────────────────────────────────────
function renderLadder(inputs, r) {
  const rows = counterLadder(inputs);
  const tbody = document.getElementById('ladderBody');
  let html = '';

  for (const row of rows) {
    const isCurrent = row.base === inputs.start;
    const impossible = row.equityNeeded > 100;
    const eqCell = impossible
      ? `<span class="impossible">Not possible</span>`
      : formatPercent(row.equityNeeded);

    html += `<tr${isCurrent ? ' class="row-current"' : ''}>
      <td>${formatMoney(row.base)}</td>
      <td>${formatMoney(row.givenUp)}</td>
      <td>${eqCell}</td>
    </tr>`;
  }

  // Final row: base needed at current equity
  const plugBase = r.baseNeededAtCurrentEquity;
  const plugGivenUp = r.stakeRealistic;  // that's what it covers
  html += `<tr class="row-plug">
    <td>${isFinite(plugBase) ? formatMoney(plugBase) : '--'} needed</td>
    <td>${formatMoney(r.sacrifice)}</td>
    <td>${formatPercent(inputs.equity)} (current)</td>
  </tr>`;

  tbody.innerHTML = html;
}

// ── Case paragraph ────────────────────────────────────────────────
function renderParagraph(inputs, r) {
  const eq    = formatPercent(inputs.equity);
  const odds  = formatOdds(r.oddsNeeded);
  const vy    = inputs.vestYears;

  let text;
  if (r.sacrifice <= 0) {
    text = `My market rate is ${formatMoney(inputs.market)} without equity. ` +
      `The offered base of ${formatMoney(inputs.start)} already matches or exceeds that, ` +
      `so the ${eq} equity is a pure bonus on top of market pay.`;
  } else {
    const baseNeeded = isFinite(r.baseNeededAtCurrentEquity)
      ? formatMoney(r.baseNeededAtCurrentEquity)
      : '--';
    const eqNeeded = isFinite(r.equityNeededAtCurrentOffer)
      ? formatPercent(r.equityNeededAtCurrentOffer)
      : '--';
    const oddsLine = odds === 'Never'
      ? `the target is never worth reaching at this equity stake`
      : `the chance of reaching ${formatMoney(inputs.targetExit * 1000)} is better than ${odds}`;

    text =
      `My market rate is ${formatMoney(inputs.market)} without equity. ` +
      `At ${formatMoney(inputs.start)} rising to ${formatMoney(inputs.stepUp)}, ` +
      `I would be giving up ${formatMoney(r.sacrifice)} over ${vy} years. ` +
      `${eq} for ${formatMoney(r.sacrifice)} values the business at ${formatMoney(r.impliedValuation)} today. ` +
      `At ${formatMoney(inputs.targetExit * 1000)}, ${eq} is worth ${formatMoney(r.stakeAtTarget)}, ` +
      `so the offer only makes sense if ${oddsLine}. ` +
      `To make the numbers work, I would need a base of about ${baseNeeded} at ${eq}, ` +
      `or about ${eqNeeded} at the current salary.`;
  }

  document.getElementById('caseText').textContent = text;
}

// ── Copy button ───────────────────────────────────────────────────
document.getElementById('copyBtn').addEventListener('click', async () => {
  const text = document.getElementById('caseText').textContent;
  const btn  = document.getElementById('copyBtn');
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
  } catch {
    btn.textContent = 'Copy failed';
    setTimeout(() => { btn.textContent = 'Copy'; }, 2000);
  }
});

// ── Input events ──────────────────────────────────────────────────
const form = document.getElementById('form');
form.addEventListener('input', () => {
  const inputs = formValues();
  writeParams(inputs);
  render(inputs);
});

// ── Reset ─────────────────────────────────────────────────────────
document.getElementById('resetBtn').addEventListener('click', () => {
  setForm(DEFAULTS);
  clearParams();
  render(DEFAULTS);
});

// ── ResizeObserver for chart ──────────────────────────────────────
let resizeTimer;
const ro = new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const inputs = formValues();
    const r = calculate(inputs);
    drawChart(inputs, r);
  }, 60);
});
ro.observe(document.querySelector('.chart-wrapper'));

// ── Init ──────────────────────────────────────────────────────────
const initInputs = readParams();
setForm(initInputs);
render(initInputs);
