import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonIcon, IonToast, IonButtons, IonBackButton,
  IonSpinner, IonRefresher, IonRefresherContent
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, chevronForward, trophy, walletOutline } from 'ionicons/icons';
import { finalize } from 'rxjs/operators';
import { ApiService, SavingsGoal } from '../services/api.service';
import { EmptyStateComponent } from '../components/empty-state/empty-state.component';
import { ProgressRingComponent } from '../components/progress-ring/progress-ring.component';
import { SavingsGoalFormComponent } from '../components/savings-goal-form/savings-goal-form.component';
import { SavingsChartComponent } from '../components/savings-chart/savings-chart.component';
import { combinedSeries, BalancePoint } from '../utils/savings';
import { localToday } from '../utils/dates';

/** Every savings goal at a glance; a goal opens on its own screen, where money is added */
@Component({
  selector: 'app-savings',
  standalone: true,
  imports: [
    CommonModule, EmptyStateComponent, ProgressRingComponent, SavingsGoalFormComponent, SavingsChartComponent,
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonIcon, IonToast, IonButtons, IonBackButton,
    IonSpinner, IonRefresher, IonRefresherContent
  ],
  templateUrl: './savings.page.html',
  styleUrls: ['./savings.page.scss']
})
export class SavingsPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  goals: SavingsGoal[] = [];
  // All goals' money over time, worked out when the goals arrive
  series: BalancePoint[] = [];
  loading = true;
  loadError = false;
  formOpen = false;

  showToast = false;
  toastMessage = '';
  toastColor = 'success';

  constructor() {
    addIcons({ 'add-outline': addOutline, 'chevron-forward': chevronForward, trophy, 'wallet-outline': walletOutline });
  }

  ngOnInit() {
    this.load();
    this.api.refresh$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  load(refresher?: { complete: () => void }) {
    this.api.getSavingsGoals().pipe(finalize(() => { this.loading = false; refresher?.complete(); })).subscribe({
      next: (res) => {
        this.goals = res.data;
        this.series = combinedSeries(this.goals, localToday());
        this.loadError = false;
      },
      error: () => { this.loadError = true; }
    });
  }

  get totalSaved(): number {
    return this.goals.reduce((sum, g) => sum + g.saved, 0);
  }

  get completedCount(): number {
    return this.goals.filter((g) => g.completed).length;
  }

  open(goal: SavingsGoal) {
    this.router.navigate(['/settings/savings', goal.id]);
  }

  // A goal just started, opened once its dialog has closed (navigating first leaves the dialog over the next screen)
  private openAfterClose: string | null = null;

  onCreated(goal: SavingsGoal) {
    this.openAfterClose = goal.id;
    this.formOpen = false;
  }

  onFormClosed() {
    this.formOpen = false;
    const id = this.openAfterClose;
    this.openAfterClose = null;
    // Straight to the new goal, where the first money goes in
    if (id) this.router.navigate(['/settings/savings', id]);
  }

  onFailed(message: string) {
    this.toastMessage = message;
    this.toastColor = 'danger';
    this.showToast = true;
  }
}
