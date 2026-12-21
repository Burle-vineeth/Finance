import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonItem, IonInput, IonButton, IonIcon, IonToast, IonButtons, IonBackButton,
  IonSpinner, IonModal, IonDatetime, IonRefresher, IonRefresherContent, AlertController, ActionSheetController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline, ellipsisHorizontal, checkmark, lockClosed, trophy, calendarOutline, trashOutline, arrowDownOutline,
  arrowUpOutline, sparkles, flag
} from 'ionicons/icons';
import { finalize } from 'rxjs/operators';
import { ApiService, SavingsGoal, SavingsEntry, SavingsMilestone } from '../services/api.service';
import { ProgressRingComponent } from '../components/progress-ring/progress-ring.component';
import { SavingsChartComponent, ChartLevel } from '../components/savings-chart/savings-chart.component';
import { SavingsGoalFormComponent } from '../components/savings-goal-form/savings-goal-form.component';
import { localToday } from '../utils/dates';
import { parseAmountText, quickAmounts, balanceSeries, BalancePoint } from '../utils/savings';

const EPSILON = 0.005;
const round2 = (value: number) => Math.round(value * 100) / 100;
const inr = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** One savings goal: where its level stands, adding money to it, its levels and history */
@Component({
  selector: 'app-savings-goal',
  standalone: true,
  imports: [
    CommonModule, FormsModule, ProgressRingComponent, SavingsGoalFormComponent, SavingsChartComponent,
    IonHeader, IonToolbar, IonTitle, IonContent, IonItem, IonInput, IonButton, IonIcon, IonToast, IonButtons, IonBackButton,
    IonSpinner, IonModal, IonDatetime, IonRefresher, IonRefresherContent
  ],
  templateUrl: './savings-goal.page.html',
  styleUrls: ['./savings-goal.page.scss']
})
export class SavingsGoalPage implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private alertController = inject(AlertController);
  private actionSheetController = inject(ActionSheetController);
  private destroyRef = inject(DestroyRef);

  private id = '';
  // The goal, and its chart worked out once each time it arrives rather than on every redraw
  private current: SavingsGoal | null = null;
  series: BalancePoint[] = [];
  chartLevels: ChartLevel[] = [];

  get goal(): SavingsGoal | null {
    return this.current;
  }

  set goal(goal: SavingsGoal | null) {
    this.current = goal;
    this.series = goal ? balanceSeries(goal.entries, localToday()) : [];
    this.chartLevels = goal
      ? goal.milestones.map((m, i) => ({ level: m.level, amount: m.amount, reachedOn: m.reachedOn, target: i === goal.milestones.length - 1 }))
      : [];
  }
  loading = true;
  notFound = false;
  loadError = false;

  // Adding money
  amount = '';
  date = localToday();
  note = '';
  saving = false;
  readonly maxDate = localToday();

  // Shown on the hero for a moment after money completes a level
  celebrate: string | null = null;
  private celebrateTimer: any = null;

  formOpen = false;

  showToast = false;
  toastMessage = '';
  toastColor = 'success';

  constructor() {
    addIcons({
      'add-outline': addOutline, 'ellipsis-horizontal': ellipsisHorizontal, checkmark, 'lock-closed': lockClosed, trophy,
      'calendar-outline': calendarOutline, 'trash-outline': trashOutline, 'arrow-down-outline': arrowDownOutline,
      'arrow-up-outline': arrowUpOutline, sparkles, flag
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.celebrateTimer));
  }

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    this.load();
    this.api.refresh$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(refresher?: { complete: () => void }) {
    this.api.getSavingsGoal(this.id).pipe(finalize(() => { this.loading = false; refresher?.complete(); })).subscribe({
      next: (res) => { this.goal = res.data; this.loadError = false; this.notFound = false; },
      error: (err) => {
        if (err?.status === 404) this.notFound = true;
        else this.loadError = true;
      }
    });
  }

  displayToast(message: string, color: string = 'success') {
    this.toastMessage = message;
    this.toastColor = color;
    this.showToast = true;
  }

  // --- Levels ---

  levelState(m: SavingsMilestone): 'done' | 'current' | 'locked' {
    if (m.reached) return 'done';
    return this.goal?.currentLevel?.level === m.level ? 'current' : 'locked';
  }

  // --- Adding money ---

  get quick(): number[] {
    return this.goal ? quickAmounts(this.goal.targetAmount) : [];
  }

  get amountValue(): number | null {
    return parseAmountText(this.amount);
  }

  /** Adds a shortcut amount to what is typed */
  bump(value: number) {
    this.amount = String(round2((this.amountValue || 0) + value));
  }

  /** Exactly what finishes the current level */
  finishLevel() {
    if (this.goal?.currentLevel) this.amount = String(this.goal.currentLevel.remaining);
  }

  /** What this amount would do: the levels it completes, or how far into the current level it gets */
  get preview(): { completes: number[]; level: number | null; percent: number } | null {
    const goal = this.goal;
    const amount = this.amountValue;
    if (!goal || amount === null) return null;
    const after = goal.saved + amount;
    const completes = goal.milestones.filter((m) => !m.reached && after + EPSILON >= m.amount).map((m) => m.level);
    const next = goal.milestones.find((m) => after + EPSILON < m.amount);
    return {
      completes,
      level: next ? next.level : null,
      percent: next ? Math.max(0, Math.min(100, round2(((after - next.from) / next.step) * 100))) : 100,
    };
  }

  completesText(levels: number[]): string {
    if (levels.length === 1) return `Completes Level ${levels[0]}`;
    return `Completes Levels ${levels.slice(0, -1).join(', ')} and ${levels[levels.length - 1]}`;
  }

  onDate(value: string | string[] | null | undefined) {
    if (typeof value === 'string') this.date = value.slice(0, 10);
  }

  add() {
    const goal = this.goal;
    const amount = this.amountValue;
    if (!goal || amount === null || this.saving) return;
    const before = goal.milestonesReached;
    this.saving = true;
    this.api.addSavingsEntry(goal.id, { type: 'DEPOSIT', amount, date: this.date, note: this.note.trim() || undefined })
      .pipe(finalize(() => this.saving = false))
      .subscribe({
        next: (res) => {
          const updated: SavingsGoal = res.data;
          this.goal = updated;
          this.amount = '';
          this.note = '';
          this.date = localToday();
          if (updated.completed && updated.milestonesReached > before) this.cheer('Goal reached!', `You saved ${inr(updated.targetAmount)} for ${updated.name}`);
          else if (updated.milestonesReached > before) this.cheer(`Level ${updated.milestonesReached} complete!`, `${inr(amount)} added`);
          else {
            this.celebrate = null;
            this.displayToast(`${inr(amount)} added`);
          }
        },
        error: (err) => this.displayToast(this.errorText(err, 'Could not add the money'), 'danger')
      });
  }

  private cheer(title: string, toast: string) {
    this.celebrate = title;
    this.displayToast(toast);
    clearTimeout(this.celebrateTimer);
    this.celebrateTimer = setTimeout(() => this.celebrate = null, 4000);
  }

  // --- Goal menu ---

  async menu() {
    const goal = this.goal;
    if (!goal) return;
    const sheet = await this.actionSheetController.create({
      header: goal.name,
      buttons: [
        { text: 'Edit goal and levels', handler: () => { this.formOpen = true; } },
        ...(goal.saved > 0 ? [{ text: 'Take money out', handler: () => { this.takeOut(); } }] : []),
        { text: 'Delete goal', role: 'destructive', handler: () => { this.confirmDelete(); } },
        { text: 'Cancel', role: 'cancel' },
      ]
    });
    await sheet.present();
  }

  onSaved(goal: SavingsGoal) {
    this.formOpen = false;
    this.goal = goal;
    this.displayToast('Goal updated');
  }

  private async takeOut() {
    const goal = this.goal;
    if (!goal) return;
    const alert = await this.alertController.create({
      header: 'Take money out',
      message: `${inr(goal.saved)} is saved. Levels above what's left go back to not reached.`,
      inputs: [
        { name: 'amount', type: 'text', placeholder: 'Amount', attributes: { inputmode: 'decimal' } },
        { name: 'note', type: 'text', placeholder: 'What for? (optional)', attributes: { maxlength: 200 } },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Take out',
          handler: (data) => {
            const amount = parseAmountText(data?.amount);
            if (amount === null) {
              this.displayToast('Enter an amount', 'warning');
              return false;
            }
            if (amount > goal.saved + EPSILON) {
              this.displayToast(`Only ${inr(goal.saved)} is saved in this goal`, 'warning');
              return false;
            }
            this.api.addSavingsEntry(goal.id, { type: 'WITHDRAWAL', amount, date: localToday(), note: data?.note?.trim() || undefined }).subscribe({
              next: (res) => { this.goal = res.data; this.displayToast(`${inr(amount)} taken out`, 'medium'); },
              error: (err) => this.displayToast(this.errorText(err, 'Could not take the money out'), 'danger')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  private async confirmDelete() {
    const goal = this.goal;
    if (!goal) return;
    const alert = await this.alertController.create({
      header: `Delete "${goal.name}"?`,
      message: 'Its levels and history are removed. Your business ledger is not affected.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete', role: 'destructive', handler: () => {
            this.api.deleteSavingsGoal(goal.id).subscribe({
              next: () => this.router.navigateByUrl('/settings/savings', { replaceUrl: true }),
              error: (err) => this.displayToast(this.errorText(err, 'Could not delete the goal'), 'danger')
            });
          }
        }
      ]
    });
    await alert.present();
  }

  async confirmRemoveEntry(e: SavingsEntry) {
    const goal = this.goal;
    if (!goal) return;
    const alert = await this.alertController.create({
      header: 'Remove this entry?',
      message: `${e.type === 'DEPOSIT' ? 'Added' : 'Taken out'} ${inr(e.amount)} on ${e.date}.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Remove', role: 'destructive', handler: () => {
            this.api.removeSavingsEntry(goal.id, e.id).subscribe({
              next: (res) => { this.goal = res.data; this.displayToast('Entry removed', 'medium'); },
              error: (err) => this.displayToast(this.errorText(err, 'Could not remove the entry'), 'danger')
            });
          }
        }
      ]
    });
    await alert.present();
  }

  private errorText(err: any, fallback: string): string {
    const error = err?.error?.error ?? err?.error?.message;
    return (Array.isArray(error) ? error[0] : error) || fallback;
  }
}
