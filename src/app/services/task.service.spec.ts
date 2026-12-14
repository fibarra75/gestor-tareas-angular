import { TestBed } from '@angular/core/testing';
import { TASKS_STORAGE_KEY, TaskService } from './task.service';

describe('TaskService', () => {
  let service: TaskService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(TaskService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('starts empty when localStorage has no tasks', () => {
    expect(service.tasks()).toEqual([]);
    expect(service.pendingCount()).toBe(0);
    expect(service.filteredTasks()).toEqual([]);
  });

  it('creates a task, prepends it, and persists to localStorage', () => {
    const first = service.createTask('  Primera tarea  ', 'alta');
    const second = service.createTask('Segunda tarea', 'baja');

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(service.tasks().length).toBe(2);
    expect(service.tasks()[0].title).toBe('Segunda tarea');
    expect(service.tasks()[1].title).toBe('Primera tarea');
    expect(service.tasks()[1].priority).toBe('alta');
    expect(service.pendingCount()).toBe(2);

    const saved = JSON.parse(localStorage.getItem(TASKS_STORAGE_KEY) ?? '[]');
    expect(saved.length).toBe(2);
    expect(saved[0].title).toBe('Segunda tarea');
  });

  it('ignores empty or whitespace-only titles on create', () => {
    expect(service.createTask('   ', 'media')).toBeNull();
    expect(service.tasks()).toEqual([]);
  });

  it('updates title and priority of an existing task', () => {
    const task = service.createTask('Original', 'baja')!;
    service.updateTask(task.id, '  Actualizada  ', 'alta');

    expect(service.tasks()[0].title).toBe('Actualizada');
    expect(service.tasks()[0].priority).toBe('alta');
  });

  it('toggles completion status and filters correctly', () => {
    const first = service.createTask('Pendiente', 'media')!;
    const second = service.createTask('Completada', 'alta')!;

    service.toggleTaskStatus(second.id);

    expect(service.pendingCount()).toBe(1);

    service.setFilter('pending');
    expect(service.filteredTasks().map((t) => t.id)).toEqual([first.id]);

    service.setFilter('completed');
    expect(service.filteredTasks().map((t) => t.id)).toEqual([second.id]);

    service.setFilter('all');
    expect(service.filteredTasks().length).toBe(2);
  });

  it('deletes a task and updates localStorage', () => {
    const task = service.createTask('Eliminarme', 'media')!;
    service.deleteTask(task.id);

    expect(service.tasks()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(TASKS_STORAGE_KEY) ?? '[]')).toEqual([]);
  });

  it('loads persisted tasks on initialization', () => {
    localStorage.setItem(
      TASKS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'persisted-1',
          title: 'Tarea guardada',
          priority: 'alta',
          completed: false,
          createdAt: '14-12-2026 12:00',
        },
      ]),
    );

    TestBed.resetTestingModule();
    const reloadedService = TestBed.inject(TaskService);
    expect(reloadedService.tasks().length).toBe(1);
    expect(reloadedService.tasks()[0].title).toBe('Tarea guardada');
  });
});
