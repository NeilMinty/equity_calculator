// main.js
import { calculate, counterLadder, validateSchedule, formatMoney, formatPercent, formatOdds } from './calc.js';

// ── Defaults ──────────────────────────────────────────────────────
const DEFAULTS = {
  market: 150, vestYears: 4, equity: 1,
  targetExit: 250, realisticExit: 30, chance: 25,
};

const DEFAULT_SCHEDULE = [
  { base: 90, startYear: 0,   label: '' },
  { base: 95, startYear: 0.5, label: 'After 6 months' },
];

const CLAMPS = {
  market:       [20, 1000],
  vestYears:    [0.5, 10],
  equity:       [0.01, 100],
  targetExit:   [0.1, 10000],
  realisticExit:[0.1, 10000],
  chance:       [1, 99],
};

const STAGE_CLAMPS = {
  base:      [0, 999],
  startYear: [0, 20],
};

// Module-level schedule state
let schedule = DEFAULT_SCHEDULE.map(s => ({ ...s }));

// ── URL param sync ────────────────────────────────────────────────
function encodeSchedule(sch) {
  return sch.map(s => {
    let part = `${s.base}@${s.startYear}`;
    if (s.label) part += `~${s.label}`;
    return part;
  }).join(',');
}

function decodeSchedule(str) {
  return str.split(',').map(part => {
    const tildeIdx = part.indexOf('~');
    const baseStart = tildeIdx === -1 ? part : part.slice(0, tildeIdx);
    const label     = tildeIdx === -1 ? '' : part.slice(tildeIdx + 1);
    const [base, startYear] = baseStart.split('@');
    return {
      base:      Math.max(0, Math.min(999, parseFloat(base)      || 0)),
      startYear: Math.max(0, Math.min(20,  parseFloat(startYear) || 0)),
      label,
    };
  });
}

function readParams() {
  const sp  = new URLSearchParams(location.search);
  const vals = { ...DEFAULTS };

  for (const k of Object.keys(DEFAULTS)) {
    if (sp.has(k)) {
      const n = parseFloat(sp.get(k));
      if (isFinite(n)) vals[k] = Math.min(CLAMPS[k][1], Math.max(CLAMPS[k][0], n));
    }
  }

  let sch = DEFAULT_SCHEDULE.map(s => ({ ...s }));

  if (sp.has('s')) {
    try { sch = decodeSchedule(sp.get('s')); } catch {}
  } else if (sp.has('start') || sp.has('stepUp') || sp.has('stepUpYears')) {
    // Backward compat with old links
    const start      = parseFloat(sp.get('start'))      || DEFAULT_SCHEDULE[0].base;
    const stepUp     = parseFloat(sp.get('stepUp'))      || DEFAULT_SCHEDULE[1].base;
    const stepUpYears = parseFloat(sp.get('stepUpYears')) || DEFAULT_SCHEDULE[1].startYear;
    sch = [
      { base: start, startYear: 0, label: '' },
      { base: stepUp, startYear: stepUpYears, label: '' },
    ];
  }

  return { inputs: vals, schedule: sch };
}

function writeParams(inputs, sch) {
  const sp = new URLSearchParams();
  for (const k of Object.keys(DEFAULTS)) sp.set(k, inputs[k]);
  sp.set('s', encodeSchedule(sch));
  history.replaceState(null, '', `?${sp}`);
}

function clearParams() {
  history.replaceState(null, '', location.pathname);
}

// ── Form helpers ──────────────────────────────────────────────────
function clamp(k, v) {
  const [lo, hi] = CLAMPS[k];
  return Math.min(hi, Math.max(lo, v));
}

function formValues() {
  const vals = {};
  for (const k of Object.keys(DEFAULTS)) {
    const el = document.getElementById(k);
    const n  = parseFloat(el.value);
    vals[k]  = isFinite(n) ? clamp(k, n) : DEFAULTS[k];
  }
  return vals;
}

function setForm(inputs) {
  for (const k of Object.keys(DEFAULTS)) {
    document.getElementById(k).value = inputs[k];
  }
}

// ── Schedule UI ───────────────────────────────────────────────────
function renderScheduleUI() {
  const container = document.getElementById('scheduleContainer');
  let html = '';

  for (let i = 0; i < schedule.length; i++) {
    const s = schedule[i];
    const isFirst = i === 0;
    html += `
      <div class="schedule-stage" data-idx="${i}">
        <div class="stage-header">
          <span class="stage-title">Stage ${i + 1}</span>
          ${!isFirst ? `<button type="button" class="btn-remove-stage" data-idx="${i}" aria-label="Remove stage ${i + 1}">Remove</button>` : ''}
        </div>
        <div class="stage-fields">
          <div>
            <label for="s${i}-base">Base <span class="unit">£k</span></label>
            <input type="number" id="s${i}-base" class="stage-base" data-idx="${i}"
              value="${s.base}" min="0" max="999" step="1">
          </div>
          <div>
            <label for="s${i}-start">Starts after <span class="unit">years</span></label>
            <input type="number" id="s${i}-start" class="stage-start" data-idx="${i}"
              value="${s.startYear}" min="0" max="20" step="0.5" ${isFirst ? 'disabled' : ''}>
          </div>
          <div class="field-full">
            <label for="s${i}-label">Label <span class="unit">optional</span></label>
            <input type="text" id="s${i}-label" class="stage-label" data-idx="${i}"
              value="${escapeAttr(s.label || '')}" placeholder="e.g. Profitability" maxlength="40">
          </div>
        </div>
      </div>`;
  }

  if (schedule.length < 5) {
    html += `<button type="button" id="addStageBtn" class="btn-add-stage">+ Add stage</button>`;
  }

  container.innerHTML = html;
}

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function updateScheduleFromForm() {
  const container = document.getElementById('scheduleContainer');
  container.querySelectorAll('.schedule-stage').forEach((row, i) => {
    const base      = parseFloat(row.querySelector('.stage-base').value);
    const startYear = i === 0 ? 0 : parseFloat(row.querySelector('.stage-start').value);
    const label     = row.querySelector('.stage-label').value.trim();
    schedule[i] = {
      base:      isFinite(base)      ? Math.min(STAGE_CLAMPS.base[1],      Math.max(0, base))      : (schedule[i]?.base ?? 0),
      startYear: isFinite(startYear) ? Math.min(STAGE_CLAMPS.startYear[1], Math.max(0, startYear)) : (schedule[i]?.startYear ?? 0),
      label,
    };
  });
}

// ── Trigger render ────────────────────────────────────────────────
function triggerRender() {
  const inputs = formValues();
  writeParams(inputs, schedule);
  render(inputs);
}

// ── Render ────────────────────────────────────────────────────────
function render(inputs) {
  const r   = calculate({ ...inputs, schedule });
  const errorEl = document.getElementById('scheduleError');

  if (r.error) {
    errorEl.textContent = r.error;
    return;
  }
  errorEl.textContent = '';

  const eq = formatPercent(inputs.equity);
  const vy = inputs.vestYears;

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
    const coverAmt = formatMoney(Math.abs(r.shortfall));
    const cls      = r.shortfall >= 0 ? 'cover' : 'short';
    const sentence = r.shortfall >= 0 ? `That covers it by ${coverAmt}.` : `That falls short by ${coverAmt}.`;
    summary.innerHTML =
      `Giving up ${formatMoney(r.sacrifice)} over ${vy} years. ` +
      `At ${formatMoney(inputs.realisticExit * 1000)} (${formatPercent(inputs.chance)} odds), ` +
      `${eq} is worth ${formatMoney(r.stakeRealistic)} risk-adjusted. ` +
      `<span class="${cls}">${sentence}</span>`;
  }

  renderKeyFigures(r, inputs);
  renderBreakdown(r, inputs);
  drawChart(inputs, r);
  renderLadder(inputs, r);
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

// ── Breakdown table ───────────────────────────────────────────────
function renderBreakdown(r, inputs) {
  const wrap = document.getElementById('breakdownWrap');
  let html = `<table>
    <thead><tr><th>Stage</th><th>Years</th><th>Base</th><th>Given up</th></tr></thead>
    <tbody>`;

  for (const s of r.breakdown) {
    const name = s.label ? s.label : `Stage ${s.stageIndex + 1}`;
    if (s.afterVesting) {
      html += `<tr class="stage-after-vesting">
        <td>${name}</td><td>--</td><td>${formatMoney(s.base)}</td>
        <td style="color:rgba(255,255,255,0.3)">After vesting</td>
      </tr>`;
    } else {
      html += `<tr>
        <td>${name}</td><td>${s.duration}</td>
        <td>${formatMoney(s.base)}</td><td>${formatMoney(s.givenUp)}</td>
      </tr>`;
    }
  }

  html += `</tbody><tfoot><tr>
    <td>Total</td><td>${inputs.vestYears}</td><td></td>
    <td style="color:var(--red)">${formatMoney(r.sacrifice)}</td>
  </tr></tfoot></table>`;

  wrap.innerHTML = html;
}

// ── Chart ─────────────────────────────────────────────────────────
const X_MIN_M = 1, X_MAX_M = 500;
const Y_MIN_K = 10, Y_MAX_K = 100000;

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

  const ptsC = [], ptsR = [];
  for (let i = 0; i <= 200; i++) {
    const m  = Math.pow(10, Math.log10(X_MIN_M) + i / 200 * Math.log10(X_MAX_M / X_MIN_M));
    const sk = eq * m * 1000;
    const rk = sk * ch;
    if (sk >= Y_MIN_K && sk <= Y_MAX_K * 2) ptsC.push([xPx(m), yPx(Math.min(sk, Y_MAX_K))]);
    if (rk >= Y_MIN_K && rk <= Y_MAX_K * 2) ptsR.push([xPx(m), yPx(Math.min(rk, Y_MAX_K))]);
  }

  const toPolyline = pts => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const sacK      = Math.max(Y_MIN_K, Math.min(r.sacrifice, Y_MAX_K));
  const sacY      = r.sacrifice > 0 ? yPx(sacK) : null;
  const beM       = r.riskAdjustedBreakEven / 1000;
  const beInRange = isFinite(beM) && beM > X_MIN_M && beM < X_MAX_M && r.sacrifice > 0;
  const beX       = beInRange ? xPx(beM) : null;
  const beY       = beInRange ? yPx(r.sacrifice) : null;

  const realM = inputs.realisticExit;
  const targM = inputs.targetExit;
  const realInRange = realM > X_MIN_M && realM < X_MAX_M;
  const targInRange = targM > X_MIN_M && targM < X_MAX_M;

  const xTicks = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const yTicks = [10, 50, 100, 500, 1000, 5000, 10000, 50000, 100000];
  const minTickSpacingX = W < 480 ? 40 : 28;

  const xTickLabel = m  => m >= 1000 ? `£${m/1000}bn` : `£${m}m`;
  const yTickLabel = k  => k >= 1000 ? `£${k/1000}m`  : `£${k}k`;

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
  svg += `<defs><clipPath id="plot"><rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/></clipPath></defs>`;
  svg += `<rect x="${ml}" y="${mt}" width="${pw}" height="${ph}" fill="rgba(255,255,255,0.025)" rx="2"/>`;

  for (const k of yTicks) {
    const y = yPx(k);
    if (y < mt || y > mt + ph) continue;
    svg += `<line x1="${ml}" y1="${y.toFixed(1)}" x2="${ml+pw}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.07)" stroke-width="1"/>`;
  }

  if (realInRange) {
    const rx = xPx(realM);
    svg += `<line x1="${rx.toFixed(1)}" y1="${mt}" x2="${rx.toFixed(1)}" y2="${mt+ph}" stroke="#f7e463" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" clip-path="url(#plot)"/>`;
    svg += `<text x="${(rx+4).toFixed(1)}" y="${(mt+12).toFixed(1)}" font-size="${fontSize}" fill="#f7e463" opacity="0.85">${formatMoney(realM*1000)} realistic</text>`;
  }
  if (targInRange && Math.abs(xPx(targM) - xPx(realM)) > 30) {
    const tx = xPx(targM);
    svg += `<line x1="${tx.toFixed(1)}" y1="${mt}" x2="${tx.toFixed(1)}" y2="${mt+ph}" stroke="#f7e463" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.7" clip-path="url(#plot)"/>`;
    svg += `<text x="${(tx+4).toFixed(1)}" y="${(mt+24).toFixed(1)}" font-size="${fontSize}" fill="#f7e463" opacity="0.85">${formatMoney(targM*1000)} target</text>`;
  }

  if (sacY !== null) {
    svg += `<line x1="${ml}" y1="${sacY.toFixed(1)}" x2="${ml+pw}" y2="${sacY.toFixed(1)}" stroke="#e8452c" stroke-width="1.5" clip-path="url(#plot)"/>`;
    svg += `<text x="${(ml+4).toFixed(1)}" y="${(sacY-4).toFixed(1)}" font-size="${fontSize}" fill="#e8452c">Salary given up</text>`;
  }

  if (ptsC.length > 1) svg += `<polyline points="${toPolyline(ptsC)}" fill="none" stroke="#4fc1c6" stroke-width="1.5" stroke-opacity="0.3" clip-path="url(#plot)"/>`;
  if (ptsR.length > 1) svg += `<polyline points="${toPolyline(ptsR)}" fill="none" stroke="#4fc1c6" stroke-width="2" clip-path="url(#plot)"/>`;

  if (beX !== null && beY !== null) {
    svg += `<circle cx="${beX.toFixed(1)}" cy="${beY.toFixed(1)}" r="5" fill="#4fc1c6" stroke="#0b1433" stroke-width="1.5"/>`;
    const anchor    = beX + 88 > ml + pw ? 'end' : 'start';
    const labelXAdj = anchor === 'end' ? beX - 8 : beX + 8;
    svg += `<text x="${labelXAdj.toFixed(1)}" y="${(beY-7).toFixed(1)}" font-size="${fontSize}" fill="#4fc1c6" text-anchor="${anchor}">Break-even ${formatMoney(beM*1000)}</text>`;
  }

  const ly = mt + ph + 36;
  svg += `<line x1="${ml}" y1="${ly}" x2="${ml+18}" y2="${ly}" stroke="#e8452c" stroke-width="1.5"/>`;
  svg += `<text x="${ml+22}" y="${ly+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Salary given up</text>`;
  const leg2x = W < 480 ? ml : ml + 130, leg2y = W < 480 ? ly + 14 : ly;
  svg += `<line x1="${leg2x}" y1="${leg2y}" x2="${leg2x+18}" y2="${leg2y}" stroke="#4fc1c6" stroke-width="2"/>`;
  svg += `<text x="${leg2x+22}" y="${leg2y+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Stake (risk-adjusted)</text>`;
  const leg3x = W < 480 ? ml : ml + 290, leg3y = W < 480 ? ly + 28 : ly;
  if (leg3x < W - 60) {
    svg += `<line x1="${leg3x}" y1="${leg3y}" x2="${leg3x+18}" y2="${leg3y}" stroke="#4fc1c6" stroke-width="1.5" stroke-opacity="0.3"/>`;
    svg += `<text x="${leg3x+22}" y="${leg3y+4}" font-size="${fontSize}" fill="rgba(255,255,255,0.55)">Stake (certain)</text>`;
  }

  svg += `<line x1="${ml}" y1="${mt+ph}" x2="${ml+pw}" y2="${mt+ph}" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>`;
  for (const m of visXTicks) {
    const x = xPx(m);
    svg += `<line x1="${x.toFixed(1)}" y1="${mt+ph}" x2="${x.toFixed(1)}" y2="${mt+ph+4}" stroke="rgba(255,255,255,0.3)" stroke-width="1"/>`;
    svg += `<text x="${x.toFixed(1)}" y="${mt+ph+14}" font-size="${fontSize}" text-anchor="middle" fill="rgba(255,255,255,0.5)">${xTickLabel(m)}</text>`;
  }
  svg += `<text x="${(ml+pw/2).toFixed(1)}" y="${mt+ph+30}" font-size="${fontSize}" text-anchor="middle" fill="rgba(255,255,255,0.4)">Exit value</text>`;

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
  document.querySelector('.chart-wrapper svg').id = 'chart';
}

// ── Counter ladder ────────────────────────────────────────────────
function renderLadder(inputs, r) {
  const { scheduleRow, flatRows } = counterLadder({
    market:       inputs.market,
    vestYears:    inputs.vestYears,
    equity:       inputs.equity,
    realisticExit:inputs.realisticExit,
    chance:       inputs.chance,
    schedule,
    sacrifice:    r.sacrifice,
  });

  const tbody = document.getElementById('ladderBody');
  let html = '';

  // Current schedule row
  const schedImpossible = scheduleRow.equityNeeded > 100;
  const schedEqCell = schedImpossible
    ? `<span class="impossible">Not possible</span>`
    : formatPercent(scheduleRow.equityNeeded);
  html += `<tr class="row-schedule-current">
    <td>Current schedule</td>
    <td>${formatMoney(scheduleRow.givenUp)}</td>
    <td>${schedEqCell}</td>
  </tr>`;

  // Flat rows
  for (const row of flatRows) {
    const impossible = row.equityNeeded > 100;
    const eqCell = impossible
      ? `<span class="impossible">Not possible</span>`
      : formatPercent(row.equityNeeded);
    html += `<tr>
      <td>${formatMoney(row.base)}</td>
      <td>${formatMoney(row.givenUp)}</td>
      <td>${eqCell}</td>
    </tr>`;
  }

  // Plug row: base needed at current equity
  const plugBase    = r.baseNeededAtCurrentEquity;
  const plugGivenUp = isFinite(plugBase) ? (inputs.market - plugBase) * inputs.vestYears : 0;
  html += `<tr class="row-plug">
    <td>${isFinite(plugBase) ? formatMoney(plugBase) : ''} needed</td>
    <td>${formatMoney(plugGivenUp)}</td>
    <td>${formatPercent(inputs.equity)} (current)</td>
  </tr>`;

  tbody.innerHTML = html;
}

// ── Case paragraph ────────────────────────────────────────────────
function describeSchedule(sch) {
  if (sch.length === 1) {
    return `at ${formatMoney(sch[0].base)}`;
  }
  const subsequent = sch.slice(1).map(s => {
    const when = s.label
      ? `at ${s.label.toLowerCase()}`
      : `after ${s.startYear} year${s.startYear === 1 ? '' : 's'}`;
    return `${formatMoney(s.base)} ${when}`;
  });
  const last   = subsequent.pop();
  const joined = subsequent.length > 0 ? `${subsequent.join(', ')} and ${last}` : last;
  return `at ${formatMoney(sch[0].base)}, rising to ${joined}`;
}

function renderParagraph(inputs, r) {
  const eq   = formatPercent(inputs.equity);
  const odds = formatOdds(r.oddsNeeded);
  const vy   = inputs.vestYears;

  let text;
  if (r.sacrifice <= 0) {
    text = `My market rate is ${formatMoney(inputs.market)} without equity. ` +
      `The current salary schedule matches or exceeds that, so the ${eq} equity is a pure bonus.`;
  } else {
    const schedDesc  = describeSchedule(schedule);
    const sentenceStart = schedDesc.charAt(0).toUpperCase() + schedDesc.slice(1);
    const baseNeeded = isFinite(r.baseNeededAtCurrentEquity)
      ? formatMoney(r.baseNeededAtCurrentEquity) : '--';
    const eqNeeded   = isFinite(r.equityNeededAtCurrentOffer)
      ? formatPercent(r.equityNeededAtCurrentOffer) : '--';
    const oddsLine   = odds === 'Never'
      ? `the target is never worth reaching at this equity stake`
      : `the chance of reaching ${formatMoney(inputs.targetExit * 1000)} is better than ${odds}`;

    text =
      `My market rate is ${formatMoney(inputs.market)} without equity. ` +
      `${sentenceStart}, I would be giving up ${formatMoney(r.sacrifice)} over ${vy} years. ` +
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

// ── Form input events ─────────────────────────────────────────────
document.getElementById('form').addEventListener('input', e => {
  if (e.target.closest('.schedule-container')) {
    updateScheduleFromForm();
  }
  triggerRender();
});

// ── Schedule click events (add / remove) ──────────────────────────
document.getElementById('scheduleContainer').addEventListener('click', e => {
  if (e.target.classList.contains('btn-remove-stage')) {
    const idx = parseInt(e.target.dataset.idx);
    schedule.splice(idx, 1);
    renderScheduleUI();
    triggerRender();
    return;
  }
  if (e.target.id === 'addStageBtn') {
    const last = schedule[schedule.length - 1];
    schedule.push({ base: last.base + 10, startYear: last.startYear + 1, label: '' });
    renderScheduleUI();
    triggerRender();
  }
});

// ── Reset ─────────────────────────────────────────────────────────
document.getElementById('resetBtn').addEventListener('click', () => {
  schedule = DEFAULT_SCHEDULE.map(s => ({ ...s }));
  setForm(DEFAULTS);
  renderScheduleUI();
  clearParams();
  render(DEFAULTS);
});

// ── ResizeObserver for chart ──────────────────────────────────────
let resizeTimer;
const ro = new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const inputs = formValues();
    const r = calculate({ ...inputs, schedule });
    if (!r.error) drawChart(inputs, r);
  }, 60);
});
ro.observe(document.querySelector('.chart-wrapper'));

// ── Init ──────────────────────────────────────────────────────────
const { inputs: initInputs, schedule: initSchedule } = readParams();
schedule = initSchedule;
setForm(initInputs);
renderScheduleUI();
render(initInputs);
