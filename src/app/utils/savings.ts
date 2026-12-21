// Savings goals in the app: reading amounts typed into the goal form, and the milestones that will be saved.
// The server does the same checks (finance-backend services/savings); these let the form show them as you type.

const EPSILON = 0.005;
export const MAX_MILESTONES = 20;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** An amount typed by hand ("1,00,000", "₹ 250.5"), or null when it isn't one above zero */
export const parseAmountText = (text: string | number | null | undefined): number | null => {
  if (text === null || text === undefined) return null;
  const cleaned = String(text).replace(/[₹,\s]/g, '');
  if (!/^\d*\.?\d+$/.test(cleaned)) return null;
  const value = round2(Number(cleaned));
  return Number.isFinite(value) && value > 0 ? value : null;
};

/** Milestones as the goal will have them: sorted, ending at the target; with what is wrong, if anything */
export const planMilestones = (texts: string[], targetText: string): { milestones: number[]; error: string | null } => {
  const target = parseAmountText(targetText);
  if (target === null) return { milestones: [], error: 'Enter the amount you want to save' };
  const filled = texts.map((t) => (t ?? '').trim()).filter(Boolean);
  const amounts: number[] = [];
  for (const text of filled) {
    const amount = parseAmountText(text);
    if (amount === null) return { milestones: [], error: `"${text}" isn't an amount` };
    if (amount > target + EPSILON) return { milestones: [], error: `A milestone can't be more than the target` };
    amounts.push(amount);
  }
  const sorted = [...amounts].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i] - sorted[i - 1]) < EPSILON) return { milestones: [], error: 'Two milestones have the same amount' };
  }
  if (!sorted.length || Math.abs(sorted[sorted.length - 1] - target) >= EPSILON) sorted.push(target);
  else sorted[sorted.length - 1] = target;
  if (sorted.length > MAX_MILESTONES) return { milestones: [], error: `At most ${MAX_MILESTONES} milestones, the target included` };
  return { milestones: sorted, error: null };
};

/**
 * Equal steps up to the target, rounded to a whole rupee where that keeps them apart:
 * ₹1,00,000 in 4 steps is 25,000 / 50,000 / 75,000 / 1,00,000. The target is the last.
 */
export const evenMilestones = (target: number, steps: number): number[] => {
  if (!(target > 0) || steps < 1) return [];
  const count = Math.min(Math.floor(steps), MAX_MILESTONES);
  const whole = target / count >= 1;
  const out: number[] = [];
  for (let i = 1; i < count; i++) {
    const value = whole ? Math.round((target * i) / count) : round2((target * i) / count);
    if (value > 0 && (!out.length || value - out[out.length - 1] >= 0.01) && value < target) out.push(value);
  }
  out.push(round2(target));
  return out;
};

/** Shortcut amounts for adding money, sized to the goal: ₹100 for a ₹1,000 goal would be too much clicking at ₹10 */
export const quickAmounts = (target: number): number[] => {
  if (target <= 1000) return [10, 50, 100];
  if (target <= 20000) return [100, 500, 1000];
  if (target <= 200000) return [500, 1000, 5000];
  if (target <= 2000000) return [1000, 5000, 10000];
  return [10000, 50000, 100000];
};

/** One day on a savings chart: the balance at the end of the day, and how much it changed that day */
export interface BalancePoint { date: string; balance: number; change: number }

interface DatedChange { type: 'DEPOSIT' | 'WITHDRAWAL'; amount: number; date: string }

/**
 * The running balance, one point per day that had an entry, oldest first, carried on flat to `today`
 * (so the line reaches the right edge even when nothing was added lately).
 */
export const balanceSeries = (entries: DatedChange[], today?: string): BalancePoint[] => {
  const byDay = new Map<string, number>();
  for (const e of entries) {
    const signed = e.type === 'WITHDRAWAL' ? -e.amount : e.amount;
    byDay.set(e.date, round2((byDay.get(e.date) || 0) + signed));
  }
  let balance = 0;
  const points = [...byDay.keys()].sort().map((date) => {
    const change = byDay.get(date)!;
    balance = round2(balance + change);
    return { date, balance, change };
  });
  const last = points[points.length - 1];
  if (last && today && today > last.date) points.push({ date: today, balance: last.balance, change: 0 });
  return points;
};

/** All goals' money together: every goal's entries in one running balance */
export const combinedSeries = (goals: { entries: DatedChange[] }[], today?: string): BalancePoint[] =>
  balanceSeries(([] as DatedChange[]).concat(...goals.map((g) => g.entries)), today);
