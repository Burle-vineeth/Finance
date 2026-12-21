import { Component, EventEmitter, Input, OnChanges, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonItem, IonInput, IonButton, IonIcon, IonSpinner, IonModal } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, closeOutline } from 'ionicons/icons';
import { finalize } from 'rxjs/operators';
import { ApiService, SavingsGoal } from '../../services/api.service';
import { parseAmountText, planMilestones, evenMilestones, MAX_MILESTONES } from '../../utils/savings';

/**
 * The dialog that starts a savings goal, or changes one (goal set): its name, target, and the levels on the way.
 * Each amount is where a level ends; the target ends the last level.
 */
@Component({
  selector: 'app-savings-goal-form',
  standalone: true,
  imports: [CommonModule, FormsModule, IonItem, IonInput, IonButton, IonIcon, IonSpinner, IonModal],
  templateUrl: './savings-goal-form.component.html',
  styleUrls: ['./savings-goal-form.component.scss']
})
export class SavingsGoalFormComponent implements OnChanges {
  private api = inject(ApiService);

  @Input() open = false;
  /** The goal to change; null starts a new one */
  @Input() goal: SavingsGoal | null = null;
  @Output() closed = new EventEmitter<void>();
  /** The goal as saved, with its progress */
  @Output() saved = new EventEmitter<SavingsGoal>();
  @Output() failed = new EventEmitter<string>();

  readonly maxMilestones = MAX_MILESTONES;
  form = { name: '', target: '', milestones: [] as string[] };
  saving = false;
  hint = '';

  constructor() {
    addIcons({ 'add-outline': addOutline, 'close-outline': closeOutline });
  }

  ngOnChanges() {
    if (!this.open) return;
    this.hint = '';
    this.form = this.goal
      // The target is its own field, so it isn't listed with the levels before it
      ? { name: this.goal.name, target: String(this.goal.targetAmount), milestones: this.goal.milestones.slice(0, -1).map((m) => String(m.amount)) }
      : { name: '', target: '', milestones: [''] };
  }

  get plan() {
    return planMilestones(this.form.milestones, this.form.target);
  }

  get valid(): boolean {
    return !!this.form.name.trim() && !this.plan.error;
  }

  addField() {
    if (this.form.milestones.length < MAX_MILESTONES - 1) this.form.milestones = [...this.form.milestones, ''];
  }

  removeField(index: number) {
    this.form.milestones = this.form.milestones.filter((_, i) => i !== index);
  }

  /** Equal levels up to the target */
  splitEvenly(levels: number) {
    const target = parseAmountText(this.form.target);
    if (target === null) {
      this.hint = 'Enter the target first';
      return;
    }
    this.hint = '';
    this.form.milestones = evenMilestones(target, levels).slice(0, -1).map(String);
  }

  close() {
    this.closed.emit();
  }

  save() {
    if (!this.valid || this.saving) return;
    const milestones = this.plan.milestones;
    const body = { name: this.form.name.trim(), targetAmount: milestones[milestones.length - 1], milestones };
    const request = this.goal ? this.api.updateSavingsGoal(this.goal.id, body) : this.api.createSavingsGoal(body);
    this.saving = true;
    request.pipe(finalize(() => this.saving = false)).subscribe({
      next: (res) => this.saved.emit(res.data),
      error: (err) => {
        const error = err?.error?.error ?? err?.error?.message;
        this.failed.emit((Array.isArray(error) ? error[0] : error) || 'Could not save the goal');
      }
    });
  }
}
