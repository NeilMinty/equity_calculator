// calc.js
// Monetary inputs: market/start/stepUp in £k; targetExit/realisticExit in £m.
// equity and chance in % (0-100). All monetary outputs in £k.

export function calculate({
  market, start, stepUp, stepUpYears, vestYears,
  equity, targetExit, realisticExit, chance,
}) {
  const eq = equity / 100;
  const ch = chance / 100;
  const targetExitK    = targetExit    * 1000;
  const realisticExitK = realisticExit * 1000;

  const w        = Math.min(stepUpYears, vestYears);
  const sacrifice = Math.max(0, market - start)  * w
                  + Math.max(0, market - stepUp) * (vestYears - w);

  const impliedValuation      = eq > 0 ? sacrifice / eq  : Infinity;
  const riskAdjustedBreakEven = ch > 0 ? impliedValuation / ch : Infinity;
  const stakeAtTarget         = eq * targetExitK;
  const oddsNeeded            = sacrifice > 0 && stakeAtTarget > 0
                                  ? stakeAtTarget / sacrifice
                                  : Infinity;
  const stakeRealistic        = eq * realisticExitK * ch;
  const shortfall             = stakeRealistic - sacrifice;
  const baseNeededAtCurrentEquity = vestYears > 0
    ? market - (eq * realisticExitK * ch) / vestYears
    : market;
  const equityNeededAtCurrentOffer = ch > 0 && realisticExitK > 0
    ? (sacrifice / (realisticExitK * ch)) * 100
    : Infinity;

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
  };
}

// Counter ladder: flat-base rows (no step-up) for bases < market, plus the starting base.
export function counterLadder({ market, vestYears, equity, realisticExit, chance, start }) {
  const ch = chance / 100;
  const realisticExitK = realisticExit * 1000;

  const presets = [60, 75, 90, 100, 110, 120, 130, 140];
  const bases   = [...new Set([...presets, start])].sort((a, b) => a - b);

  return bases
    .filter(b => b < market)
    .map(b => {
      const givenUp = (market - b) * vestYears;
      const equityNeeded = ch > 0 && realisticExitK > 0
        ? (givenUp / (realisticExitK * ch)) * 100
        : Infinity;
      return { base: b, givenUp, equityNeeded };
    });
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
