import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Task, TaskPriority, TaskSavePayload } from '../../models/task.model';

@Component({
  selector: 'app-task-form',
  imports: [ReactiveFormsModule],
  templateUrl: './task-form.html',
  styleUrl: './task-form.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskForm {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly editingTask = input<Task | null>(null);
  readonly saveTask = output<TaskSavePayload>();
  readonly cancelEdit = output<void>();

  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');

  readonly isEditing = computed(() => this.editingTask() !== null);

  readonly form = this.fb.group({
    title: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    priority: this.fb.control<TaskPriority>('media'),
  });

  constructor() {
    effect(() => {
      const task = this.editingTask();
      if (task) {
        this.form.setValue({
          title: task.title,
          priority: task.priority,
        });
        queueMicrotask(() => this.titleInput()?.nativeElement.focus());
      } else {
        this.resetFields();
      }
    });
  }

  onSubmit(): void {
    const { title, priority } = this.form.getRawValue();
    if (!title.trim()) {
      return;
    }

    const currentEditing = this.editingTask();
    this.saveTask.emit({
      id: currentEditing ? currentEditing.id : null,
      title,
      priority,
    });

    this.resetFields();
  }

  onCancel(): void {
    this.resetFields();
    this.cancelEdit.emit();
  }

  private resetFields(): void {
    this.form.reset({
      title: '',
      priority: 'media',
    });
  }
}
