import { Component, Input } from '@angular/core';

/** A circular progress ring with whatever is put inside it in the middle */
@Component({
  selector: 'app-progress-ring',
  standalone: true,
  template: `
    <svg [attr.width]="size" [attr.height]="size" [attr.viewBox]="'0 0 ' + size + ' ' + size" aria-hidden="true">
      <circle class="track" [attr.cx]="size / 2" [attr.cy]="size / 2" [attr.r]="radius" [attr.stroke-width]="stroke" fill="none" />
      <circle class="fill" [attr.cx]="size / 2" [attr.cy]="size / 2" [attr.r]="radius" [attr.stroke-width]="stroke" fill="none"
        stroke-linecap="round" [attr.stroke-dasharray]="circumference" [attr.stroke-dashoffset]="offset"
        [attr.transform]="'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')'" />
    </svg>
    <div class="center"><ng-content></ng-content></div>
  `,
  styles: [`
    :host { position: relative; display: inline-grid; place-items: center; flex: none; }
    svg { display: block; }
    .track { stroke: var(--ring-track, var(--app-surface-2)); }
    .fill { stroke: var(--ring-color, var(--ion-color-primary)); transition: stroke-dashoffset 0.6s ease; }
    .center { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; }
  `]
})
export class ProgressRingComponent {
  /** 0 to 100 */
  @Input() percent = 0;
  @Input() size = 64;
  @Input() stroke = 7;

  get radius() { return (this.size - this.stroke) / 2; }
  get circumference() { return 2 * Math.PI * this.radius; }
  get offset() { return this.circumference * (1 - Math.min(100, Math.max(0, this.percent || 0)) / 100); }
}
