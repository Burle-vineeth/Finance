import { AfterViewInit, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { compactRupees } from '../../utils/money';
import { addDays, daysBetween, showDay } from '../../utils/periods';
import { BalancePoint } from '../../utils/savings';

/** A level to mark on the chart: a dashed line at its amount, and a dot on the day it was reached */
export interface ChartLevel { level: number; amount: number; reachedOn: string | null; target?: boolean }

const PAD = { top: 12, right: 8, bottom: 24, left: 46 };

// A round top for the y-axis, close above the highest value, whose half is round too (₹8k, ₹4k)
const niceMax = (value: number) => {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((m) => m * power).find((v) => v >= value) ?? value;
};

/**
 * Money saved over time: the balance as a step line (it holds between deposits), filled below,
 * with each level's amount as a dashed line. Tap, drag or hover for the day's balance; arrow keys work too.
 */
@Component({
  selector: 'app-savings-chart',
  standalone: true,
  imports: [CurrencyPipe],
  templateUrl: './savings-chart.component.html',
  styleUrls: ['./savings-chart.component.scss'],
})
export class SavingsChartComponent implements AfterViewInit {
  private destroyRef = inject(DestroyRef);
  private measure = viewChild.required<ElementRef<HTMLElement>>('measure');

  points = input<BalancePoint[]>([]);
  levels = input<ChartLevel[]>([]);
  height = input(190);
  /** Read out to screen readers before the points */
  label = input('Savings over time');

  width = signal(0);
  active = signal<number | null>(null);

  chart = computed(() => {
    const points = this.points();
    const width = this.width();
    const height = this.height();
    if (!points.length || width < 120) return null;

    const plotWidth = width - PAD.left - PAD.right;
    const plotHeight = height - PAD.top - PAD.bottom;
    const levels = this.levels();
    const top = niceMax(Math.max(1, ...points.map((p) => p.balance), ...levels.map((l) => l.amount)));
    // The line starts at ₹0 on the first day; a single day gets the day before as its left edge
    const first = points.length > 1 ? points[0].date : addDays(points[0].date, -1);
    const span = Math.max(1, daysBetween(first, points[points.length - 1].date));
    const x = (date: string) => PAD.left + (daysBetween(first, date) / span) * plotWidth;
    const y = (value: number) => PAD.top + plotHeight - (Math.max(0, value) / top) * plotHeight;
    const baseline = PAD.top + plotHeight;
    const xs = points.map((p) => x(p.date));
    const ys = points.map((p) => y(p.balance));

    // Step after each day: flat until the next day's change
    let line = `M${x(points[0].date).toFixed(1)},${baseline.toFixed(1)}V${ys[0].toFixed(1)}`;
    for (let i = 1; i < points.length; i++) line += `H${xs[i].toFixed(1)}V${ys[i].toFixed(1)}`;
    const area = `${line}V${baseline.toFixed(1)}Z`;

    // Level lines, labelled at the right end unless the label would sit on the one below it
    let lastLabelY = Infinity;
    const levelLines = [...levels].sort((a, b) => a.amount - b.amount).map((l) => {
      const ly = y(l.amount);
      const showLabel = lastLabelY - ly >= 13;
      if (showLabel) lastLabelY = ly;
      return {
        y: ly,
        reached: !!l.reachedOn,
        label: showLabel ? `${l.target ? 'Target' : 'L' + l.level} · ${compactRupees(l.amount)}` : '',
        // Where the balance first got there this time (the level's reached day)
        dot: l.reachedOn && l.reachedOn >= points[0].date ? { x: x(l.reachedOn), y: ly } : null,
      };
    });

    const last = points.length - 1;
    const xLabels = [{ x: PAD.left, label: showDay(first, 'd MMM'), anchor: 'start' }];
    if (plotWidth > 220 && span > 2) {
      const mid = addDays(first, Math.round(span / 2));
      xLabels.push({ x: x(mid), label: showDay(mid, 'd MMM'), anchor: 'middle' });
    }
    xLabels.push({ x: xs[last], label: showDay(points[last].date, 'd MMM'), anchor: 'end' });

    return {
      width, height, baseline, xs, ys, line, area, levelLines, xLabels,
      left: PAD.left,
      right: width - PAD.right,
      ticks: [0, top / 2, top].map((v) => ({ y: y(v), label: compactRupees(v) })),
    };
  });

  /** The readout for the point under the crosshair, kept inside the chart */
  tooltip = computed(() => {
    const i = this.active();
    const chart = this.chart();
    if (i === null || !chart) return null;
    const point = this.points()[i];
    const boxWidth = 150;
    return {
      point,
      title: showDay(point.date, 'EEE, d MMM y'),
      left: Math.min(Math.max(chart.xs[i] - boxWidth / 2, 0), chart.width - boxWidth),
      width: boxWidth,
    };
  });

  ngAfterViewInit() {
    const element = this.measure().nativeElement;
    const observer = new ResizeObserver(() => this.width.set(element.clientWidth));
    observer.observe(element);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  // The crosshair snaps to the nearest day under the finger or pointer
  track(event: PointerEvent) {
    const chart = this.chart();
    if (!chart) return;
    const px = event.clientX - (event.currentTarget as Element).getBoundingClientRect().left;
    let nearest = 0;
    chart.xs.forEach((x, i) => { if (Math.abs(x - px) < Math.abs(chart.xs[nearest] - px)) nearest = i; });
    this.active.set(nearest);
  }

  clearTrack(event: PointerEvent) {
    // A finger lifting keeps the readout on screen; a mouse leaving clears it
    if (event.pointerType === 'mouse') this.active.set(null);
  }

  moveWithKeys(event: KeyboardEvent) {
    const count = this.points().length;
    if (!count) return;
    const current = this.active();
    if (event.key === 'ArrowRight') this.active.set(current === null ? 0 : Math.min(count - 1, current + 1));
    else if (event.key === 'ArrowLeft') this.active.set(current === null ? count - 1 : Math.max(0, current - 1));
    else if (event.key === 'Escape') this.active.set(null);
    else return;
    event.preventDefault();
  }
}
