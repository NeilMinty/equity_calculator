// calc.js
// Monetary inputs: market in £k; targetExit/realisticExit in £m.
// equity and chance in % (0-100). All monetary outputs in £k.
//
// schedule: Array<{ base: number (£k), startYear: number, label?: string }>
//           Stage 1 must have startYear === 0; subsequent years must strictly increase.

export function validateSchedule(schedule) {
  if (!Array.isArray(schedule) || schedule.length === 0) {
    return 'Schedule must have at least one stage.';
  }
  for (let i = 1; i < schedule.length; i++) {
    if (schedule[i].startYear <= schedule[i - 1].startYear) {
      return `Stage ${i + 1} must start strictly after stage ${i}.`;
    }
  }
  return null;
}

function computeBreakdown(schedule, market, vestYears) {
  return schedule.map((stage, i) => {
    const startYear  = stage.startYear;
    const endYear    = i + 1 < schedule.length ? schedule[i + 1].startYear : vestYears;
    const afterVesting = startYear >= vestYears;
    const clippedStart = Math.min(Math.max(startYear, 0), vestYears);
    const clippedEnd   = Math.min(Math.max(endYear,   0), vestYears);
    const duration     = Math.max(0, clippedEnd - clippedStart);
    const givenUp      = afterVesting ? 0 : Math.max(0, market - stage.base) * duration;
    return {
      stageIndex: i,
      label: stage.label || null,
      base: stage.base,
      startYear,
      endYear,
      clippedStart,
      clippedEnd,
      duration,
      givenUp,
      afterVesting,
    };
  });
}

export function calculate(opts) {
  let { market, vestYears, equity, targetExit, realisticExit, chance, schedule } = opts;

  // Backward compat: build a schedule from old start/stepUp/stepUpYears params.
  if (!schedule) {
    const start = opts.start !== undefined ? opts.start : market;
    const { stepUp, stepUpYears } = opts;
    if (stepUp !== undefined && stepUpYears !== undefined && stepUpYears < vestYears) {
      schedule = [
        { base: start, startYear: 0 },
        { base: stepUp, startYear: stepUpYears },
      ];
    } else {
      schedule = [{ base: start, startYear: 0 }];
    }
  }

  const error = validateSchedule(schedule);
  if (error) return { error };

  const eq = equity / 100;
  const ch = chance / 100;
  const targetExitK    = targetExit    * 1000;
  const realisticExitK = realisticExit * 1000;

  const breakdown = computeBreakdown(schedule, market, vestYears);
  const sacrifice  = breakdown.reduce((sum, s) => sum + s.givenUp, 0);

  const impliedValuation      = eq > 0 ? sacrifice / eq  : Infinity;
  const riskAdjustedBreakEven = ch > 0 ? impliedValuation / ch : Infinity;
  const stakeAtTarget         = eq * targetExitK;
  const oddsNeeded            = sacrifice > 0 && stakeAtTarget > 0
                                  ? stakeAtTarget / sacrifice : Infinity;
  const stakeRealistic        = eq * realisticExitK * ch;
  const shortfall             = stakeRealistic - sacrifice;
  const baseNeededAtCurrentEquity = vestYears > 0
    ? market - (eq * realisticExitK * ch) / vestYears : market;
  const equityNeededAtCurrentOffer = ch > 0 && realisticExitK > 0
    ? (sacrifice / (realisticExitK * ch)) * 100 : Infinity;

  return {
    sacrifice,
    impliedValuation,
    riskAdjustedBreakEven,
    stakeAtTarget,
    oddsNeeded,
    stakeRealistic,
    shortfall,
    baseNeededAtCurrentEquity,
    equityNeededAtCurrentOffer,
    breakdown,
  };
}

// Counter ladder: flat-base rows for bases < market, plus a "current schedule" row.
// sacrifice must be pre-computed from calculate().
export function counterLadder({ market, vestYears, equity, realisticExit, chance, schedule, sacrifice }) {
  const ch = chance / 100;
  const realisticExitK = realisticExit * 1000;

  const scheduleEquityNeeded = ch > 0 && realisticExitK > 0
    ? (sacrifice / (realisticExitK * ch)) * 100 : Infinity;
  const scheduleRow = { givenUp: sacrifice, equityNeeded: scheduleEquityNeeded };

  const startBase = schedule[0].base;
  const presets   = [60, 75, 90, 100, 110, 120, 130, 140];
  const bases     = [...new Set([...presets, startBase])].sort((a, b) => a - b);

  const flatRows = bases
    .filter(b => b < market)
    .map(b => {
      const givenUp = (market - b) * vestYears;
      const equityNeeded = ch > 0 && realisticExitK > 0
        ? (givenUp / (realisticExitK * ch)) * 100 : Infinity;
      return { base: b, givenUp, equityNeeded };
    });

  return { scheduleRow, flatRows };
}

// --- Formatting helpers ---

export function formatMoney(k) {
  if (!isFinite(k)) return '--';
  if (k < 0) return `-${formatMoney(-k)}`;
  if (k < 1000) return `\u00A3${Math.round(k)}k`;
  const m = k / 1000;
  if (m < 10) {
    const v = Math.round(m * 10) / 10;
    return `\u00A3${Number.isInteger(v) ? Math.round(v) : v.toFixed(1)}m`;
  }
  return `\u00A3${Math.round(m)}m`;
}

export function formatPercent(pct) {
  if (!isFinite(pct)) return '--';
  if (pct < 10) {
    const v = Math.round(pct * 10) / 10;
    return `${Number.isInteger(v) ? Math.round(v) : v.toFixed(1)}%`;
  }
  return `${Math.round(pct)}%`;
}

export function formatOdds(n) {
  if (!isFinite(n) || n < 1) return 'Never';
  return `1 in ${Math.floor(n)}`;
}
