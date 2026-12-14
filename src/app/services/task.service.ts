import { Injectable, computed, signal } from '@angular/core';
import { Task, TaskFilter, TaskPriority } from '../models/task.model';

export const TASKS_STORAGE_KEY = 'angular_todo_tasks_v1';

@Injectable({
  providedIn: 'root',
})
export class TaskService {
  private readonly _tasks = signal<Task[]>(this.loadTasksFromStorage());
  private readonly _filter = signal<TaskFilter>('all');
  private readonly _storageError = signal<string | null>(null);

  readonly tasks = this._tasks.asReadonly();
  readonly filter = this._filter.asReadonly();
  readonly storageError = this._storageError.asReadonly();

  readonly filteredTasks = computed(() => {
    const currentFilter = this._filter();
    const allTasks = this._tasks();

    if (currentFilter === 'pending') {
      return allTasks.filter((task) => !task.completed);
    }
    if (currentFilter === 'completed') {
      return allTasks.filter((task) => task.completed);
    }
    return allTasks;
  });

  readonly pendingCount = computed(
    () => this._tasks().filter((task) => !task.completed).length,
  );

  createTask(title: string, priority: TaskPriority): Task | null {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return null;
    }

    const newTask: Task = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
      title: trimmedTitle,
      priority,
      completed: false,
      createdAt: new Date().toLocaleDateString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    this._tasks.update((current) => [newTask, ...current]);
    this.saveTasksToStorage();
    return newTask;
  }

  updateTask(id: string, newTitle: string, newPriority: TaskPriority): void {
    const trimmedTitle = newTitle.trim();
    if (!trimmedTitle) {
      return;
    }

    let updated = false;
    this._tasks.update((current) =>
      current.map((task) => {
        if (task.id === id) {
          updated = true;
          return {
            ...task,
            title: trimmedTitle,
            priority: newPriority,
          };
        }
        return task;
      }),
    );

    if (updated) {
      this.saveTasksToStorage();
    }
  }

  toggleTaskStatus(id: string): void {
    let toggled = false;
    this._tasks.update((current) =>
      current.map((task) => {
        if (task.id === id) {
          toggled = true;
          return { ...task, completed: !task.completed };
        }
        return task;
      }),
    );

    if (toggled) {
      this.saveTasksToStorage();
    }
  }

  deleteTask(id: string): void {
    this._tasks.update((current) => current.filter((task) => task.id !== id));
    this.saveTasksToStorage();
  }

  setFilter(filter: TaskFilter): void {
    this._filter.set(filter);
  }

  clearStorageError(): void {
    this._storageError.set(null);
  }

  private loadTasksFromStorage(): Task[] {
    try {
      if (typeof localStorage === 'undefined') {
        return [];
      }
      const rawData = localStorage.getItem(TASKS_STORAGE_KEY);
      if (!rawData) {
        return [];
      }
      const parsed: unknown = JSON.parse(rawData);
      return Array.isArray(parsed) ? (parsed as Task[]) : [];
    } catch (error) {
      console.error('Error leyendo localStorage:', error);
      return [];
    }
  }

  private saveTasksToStorage(): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(this._tasks()));
      this._storageError.set(null);
    } catch (error) {
      console.error('Error guardando en localStorage:', error);
      this._storageError.set(
        'No se pudo guardar la tarea. Es posible que el almacenamiento esté lleno.',
      );
    }
  }
}
