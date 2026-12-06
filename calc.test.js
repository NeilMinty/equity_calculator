// calc.test.js  --  node --test calc.test.js
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { calculate, formatMoney, formatPercent, formatOdds } from './calc.js';

const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

// Case 1: defaults
// Expected: sacrifice £270k, implied valuation £27m, risk-adjusted break-even £108m,
//           odds 1 in 9, base needed ~£131k at 1%, equity needed ~3.6% at current salary.
test('case 1 - defaults', () => {
  const r = calculate({
    market: 150, start: 75, stepUp: 90, stepUpYears: 2,
    vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
  });
  assert.ok(near(r.sacrifice, 270),                     `sacrifice: ${r.sacrifice}`);
  assert.ok(near(r.impliedValuation, 27000, 1),         `impliedValuation: ${r.impliedValuation}`);
  assert.ok(near(r.riskAdjustedBreakEven, 108000, 1),   `riskAdjBreakEven: ${r.riskAdjustedBreakEven}`);
  assert.equal(Math.floor(r.oddsNeeded), 9,             `oddsNeeded: ${r.oddsNeeded}`);
  assert.ok(near(r.baseNeededAtCurrentEquity, 131.25),  `baseNeeded: ${r.baseNeededAtCurrentEquity}`);
  assert.ok(near(r.equityNeededAtCurrentOffer, 3.6),    `equityNeeded: ${r.equityNeededAtCurrentOffer}`);
});

test('case 2', () => {
  const r = calculate({
    market: 120, start: 80, stepUp: 95, stepUpYears: 2,
    vestYears: 4, equity: 0.5, targetExit: 100, realisticExit: 20, chance: 25,
  });
  assert.ok(near(r.sacrifice, 130),                `sacrifice: ${r.sacrifice}`);
  assert.ok(near(r.impliedValuation, 26000, 1),    `impliedValuation: ${r.impliedValuation}`);
});

test('zero sacrifice when market <= start', () => {
  const r = calculate({
    market: 80, start: 80, stepUp: 90, stepUpYears: 2,
    vestYears: 4, equity: 1, targetExit: 100, realisticExit: 30, chance: 25,
  });
  assert.equal(r.sacrifice, 0);
});

test('vestYears < stepUpYears uses min()', () => {
  // vest 2, step-up after 3 -> w=2, sacrifice only at start rate
  const r = calculate({
    market: 100, start: 60, stepUp: 80, stepUpYears: 3,
    vestYears: 2, equity: 1, targetExit: 100, realisticExit: 30, chance: 25,
  });
  // w=2: (100-60)*2 + (100-80)*(2-2) = 80+0 = 80
  assert.ok(near(r.sacrifice, 80));
});

// --- formatMoney ---
test('formatMoney: £k under £1m', () => {
  assert.equal(formatMoney(270),   '£270k');
  assert.equal(formatMoney(10),    '£10k');
  assert.equal(formatMoney(999),   '£999k');
});

test('formatMoney: £m with one decimal under £10m', () => {
  assert.equal(formatMoney(2500),  '£2.5m');
  assert.equal(formatMoney(1000),  '£1m');   // 1.0 -> no decimal
  assert.equal(formatMoney(9500),  '£9.5m');
});

test('formatMoney: £m rounded above £10m', () => {
  assert.equal(formatMoney(27000),  '£27m');
  assert.equal(formatMoney(108000), '£108m');
  assert.equal(formatMoney(10000),  '£10m');
});

test('formatMoney: negative', () => {
  assert.equal(formatMoney(-270), '-£270k');
});

// --- formatPercent ---
test('formatPercent: one decimal under 10%', () => {
  assert.equal(formatPercent(1),   '1%');
  assert.equal(formatPercent(3.6), '3.6%');
  assert.equal(formatPercent(1.5), '1.5%');
});

test('formatPercent: no decimal at 10%+', () => {
  assert.equal(formatPercent(25),  '25%');
  assert.equal(formatPercent(10),  '10%');
});

// --- formatOdds ---
test('formatOdds', () => {
  assert.equal(formatOdds(9.26),    '1 in 9');
  assert.equal(formatOdds(1),       '1 in 1');
  assert.equal(formatOdds(0.5),     'Never');
  assert.equal(formatOdds(Infinity),'Never');
});

// --- schedule-based calculate() ---

test('schedule: 75@0,90@2 gives sacrifice £270k, implied £27m', () => {
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 75, startYear: 0 }, { base: 90, startYear: 2 }],
  });
  assert.ok(!r.error,                             `unexpected error: ${r.error}`);
  assert.ok(near(r.sacrifice, 270),               `sacrifice: ${r.sacrifice}`);
  assert.ok(near(r.impliedValuation, 27000, 1),   `impliedValuation: ${r.impliedValuation}`);
});

test('schedule: new defaults 90@0,95@0.5 give sacrifice £222.5k, implied £22.25m', () => {
  // Stage 0: (150-90)*0.5=30, Stage 1: (150-95)*3.5=192.5 -> 222.5k; implied=222.5/0.01=22250k
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 90, startYear: 0 }, { base: 95, startYear: 0.5 }],
  });
  assert.ok(!r.error,                             `unexpected error: ${r.error}`);
  assert.ok(near(r.sacrifice, 222.5),             `sacrifice: ${r.sacrifice}`);
  assert.ok(near(r.impliedValuation, 22250, 1),   `impliedValuation: ${r.impliedValuation}`);
});

test('schedule: three stages', () => {
  // Stage 0: (150-75)*2=150, Stage 1: (150-90)*1=60, Stage 2: (150-110)*1=40 -> 250k
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 75, startYear: 0 }, { base: 90, startYear: 2 }, { base: 110, startYear: 3 }],
  });
  assert.ok(near(r.sacrifice, 250),               `sacrifice: ${r.sacrifice}`);
  assert.ok(near(r.impliedValuation, 25000, 1),   `impliedValuation: ${r.impliedValuation}`);
});

test('schedule: stage after vesting contributes nothing', () => {
  // Stage 2 starts at year 5, vest=4 -> Stage 1 clips to [2,4]; Stage 2 is after vesting
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 75, startYear: 0 }, { base: 90, startYear: 2 }, { base: 120, startYear: 5 }],
  });
  assert.ok(near(r.sacrifice, 270),               `sacrifice: ${r.sacrifice}`);
  assert.ok(r.breakdown[2].afterVesting,          'stage 3 should be marked afterVesting');
});

test('schedule: stage base above market rate gives zero sacrifice for that period', () => {
  // Stage 1: (150-75)*2=150, Stage 2: max(0, 150-160)*2=0 -> 150k
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 75, startYear: 0 }, { base: 160, startYear: 2 }],
  });
  assert.ok(near(r.sacrifice, 150),               `sacrifice: ${r.sacrifice}`);
});

test('plug row: (market - baseNeeded) * vestYears = £75k', () => {
  // baseNeeded = 150 - (0.01 * 30000 * 0.25) / 4 = 131.25; (150-131.25)*4 = 75
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 90, startYear: 0 }, { base: 95, startYear: 0.5 }],
  });
  const givenUp = (150 - r.baseNeededAtCurrentEquity) * 4;
  assert.ok(near(givenUp, 75), `expected 75, got ${givenUp}`);
});

test('schedule: non-increasing start years returns validation error', () => {
  const r = calculate({
    market: 150, vestYears: 4, equity: 1, targetExit: 250, realisticExit: 30, chance: 25,
    schedule: [{ base: 75, startYear: 0 }, { base: 90, startYear: 0 }],
  });
  assert.ok(r.error,                              `expected an error, got: ${JSON.stringify(r)}`);
  assert.ok(typeof r.error === 'string');
});
