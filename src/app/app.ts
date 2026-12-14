import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TaskFilters } from './components/task-filters/task-filters';
import { TaskForm } from './components/task-form/task-form';
import { TaskList } from './components/task-list/task-list';
import { Task, TaskFilter, TaskSavePayload } from './models/task.model';
import { TaskService } from './services/task.service';

@Component({
  selector: 'app-root',
  imports: [TaskForm, TaskFilters, TaskList],
  templateUrl: './app.html',
  styleUrl: './app.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly taskService = inject(TaskService);
  protected readonly editingTask = signal<Task | null>(null);

  protected onSaveTask(payload: TaskSavePayload): void {
    if (payload.id) {
      this.taskService.updateTask(payload.id, payload.title, payload.priority);
      this.editingTask.set(null);
    } else {
      this.taskService.createTask(payload.title, payload.priority);
    }
  }

  protected onStartEdit(task: Task): void {
    this.editingTask.set({ ...task });
  }

  protected onCancelEdit(): void {
    this.editingTask.set(null);
  }

  protected onToggleStatus(id: string): void {
    this.taskService.toggleTaskStatus(id);
  }

  protected onDeleteTask(id: string): void {
    if (!window.confirm('¿Estás seguro de eliminar esta tarea?')) {
      return;
    }

    this.taskService.deleteTask(id);

    if (this.editingTask()?.id === id) {
      this.editingTask.set(null);
    }
  }

  protected onFilterChange(filter: TaskFilter): void {
    this.taskService.setFilter(filter);
  }
}
