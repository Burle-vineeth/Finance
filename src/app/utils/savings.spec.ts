import { parseAmountText, planMilestones, evenMilestones, quickAmounts, balanceSeries, combinedSeries } from './savings';

describe('savings helpers', () => {
  it('reads typed amounts', () => {
    expect(parseAmountText('1,00,000')).toBe(100000);
    expect(parseAmountText('₹ 250.505')).toBe(250.51);
    expect(parseAmountText('.5')).toBe(0.5);
    expect(parseAmountText('')).toBeNull();
    expect(parseAmountText('0')).toBeNull();
    expect(parseAmountText('-5')).toBeNull();
    expect(parseAmountText('12abc')).toBeNull();
    expect(parseAmountText('1.2.3')).toBeNull();
  });

  it('plans milestones like the server: sorted, ending at the target', () => {
    expect(planMilestones(['80', '10', '50'], '100')).toEqual({ milestones: [10, 50, 80, 100], error: null });
    expect(planMilestones(['', ' '], '100')).toEqual({ milestones: [100], error: null });
    expect(planMilestones(['10', '100'], '100').milestones).toEqual([10, 100]);
  });

  it('says what is wrong with the milestones', () => {
    expect(planMilestones([], '')).toEqual({ milestones: [], error: 'Enter the amount you want to save' });
    expect(planMilestones(['150'], '100').error).toContain('more than the target');
    expect(planMilestones(['50', '50'], '100').error).toContain('same amount');
    expect(planMilestones(['abc'], '100').error).toContain("isn't an amount");
  });

  it('splits a target into equal steps', () => {
    expect(evenMilestones(100000, 4)).toEqual([25000, 50000, 75000, 100000]);
    expect(evenMilestones(100, 10)).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(evenMilestones(1000, 3)).toEqual([333, 667, 1000]);
    expect(evenMilestones(1, 4)).toEqual([0.25, 0.5, 0.75, 1]);
    expect(evenMilestones(100, 1)).toEqual([100]);
    expect(evenMilestones(0, 4)).toEqual([]);
  });

  it('sizes the shortcut amounts to the goal', () => {
    expect(quickAmounts(100)).toEqual([10, 50, 100]);
    expect(quickAmounts(10000)).toEqual([100, 500, 1000]);
    expect(quickAmounts(100000)).toEqual([500, 1000, 5000]);
    expect(quickAmounts(1000000)).toEqual([1000, 5000, 10000]);
    expect(quickAmounts(50000000)).toEqual([10000, 50000, 100000]);
  });

  it('turns entries into a running balance per day, oldest first, carried on to today', () => {
    const entries = [
      { type: 'DEPOSIT' as const, amount: 40, date: '2026-01-05' },
      { type: 'DEPOSIT' as const, amount: 10, date: '2026-01-01' },
      { type: 'WITHDRAWAL' as const, amount: 5, date: '2026-01-05' },
      { type: 'DEPOSIT' as const, amount: 0.1, date: '2026-01-09' },
      { type: 'DEPOSIT' as const, amount: 0.2, date: '2026-01-09' },
    ];
    expect(balanceSeries(entries, '2026-01-20')).toEqual([
      { date: '2026-01-01', balance: 10, change: 10 },
      { date: '2026-01-05', balance: 45, change: 35 },
      { date: '2026-01-09', balance: 45.3, change: 0.3 },
      { date: '2026-01-20', balance: 45.3, change: 0 },
    ]);
    // No extra point when the last entry is today, and nothing for no entries
    expect(balanceSeries(entries, '2026-01-09').length).toBe(3);
    expect(balanceSeries([], '2026-01-09')).toEqual([]);
  });

  it('adds all goals together', () => {
    const goals = [
      { entries: [{ type: 'DEPOSIT' as const, amount: 100, date: '2026-01-01' }] },
      { entries: [{ type: 'DEPOSIT' as const, amount: 50, date: '2026-01-03' }, { type: 'WITHDRAWAL' as const, amount: 20, date: '2026-01-04' }] },
    ];
    expect(combinedSeries(goals).map((p) => p.balance)).toEqual([100, 150, 130]);
  });
});
