import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { App } from './app';
import { TaskService } from './services/task.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('creates the app and renders the header and empty state', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Gestor de Tareas');
    expect(el.querySelector('#task-counter')?.textContent?.trim()).toBe('0 pendientes');
    expect(el.querySelector('.empty-state')?.textContent).toContain(
      'No hay tareas para mostrar en esta vista.',
    );
  });

  it('creates, edits, toggles, filters, and deletes tasks through the UI', async () => {
    const fixture = TestBed.createComponent(App);
    const service = TestBed.inject(TaskService);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const titleInput = el.querySelector<HTMLInputElement>('#task-title')!;
    const prioritySelect = el.querySelector<HTMLSelectElement>('#task-priority')!;
    const form = el.querySelector<HTMLFormElement>('form')!;

    // Create task
    titleInput.value = 'Configurar proyecto Angular 21';
    titleInput.dispatchEvent(new Event('input'));
    prioritySelect.value = 'alta';
    prioritySelect.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(service.tasks().length).toBe(1);
    expect(el.querySelector('#task-counter')?.textContent?.trim()).toBe('1 pendiente');
    expect(el.querySelector('.task-text')?.textContent).toBe('Configurar proyecto Angular 21');
    expect(el.querySelector('.badge-alta')?.textContent?.trim()).toBe('alta');

    // Start edit mode
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    await fixture.whenStable();

    expect(el.querySelector('#submit-btn')?.textContent?.trim()).toBe('Guardar Cambios');
    expect(el.querySelector('#cancel-btn')).not.toBeNull();

    // Save edited task
    titleInput.value = 'Proyecto Angular 21 LTS listo';
    titleInput.dispatchEvent(new Event('input'));
    prioritySelect.value = 'baja';
    prioritySelect.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(el.querySelector('.task-text')?.textContent).toBe('Proyecto Angular 21 LTS listo');
    expect(el.querySelector('.badge-baja')?.textContent?.trim()).toBe('baja');
    expect(el.querySelector('#submit-btn')?.textContent?.trim()).toBe('Agregar Tarea');

    // Toggle completed
    const checkbox = el.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    checkbox.click();
    await fixture.whenStable();

    expect(el.querySelector('#task-counter')?.textContent?.trim()).toBe('0 pendientes');
    expect(el.querySelector('.task-item')?.classList.contains('completed')).toBe(true);

    // Filter pending -> empty
    el.querySelector<HTMLButtonElement>('[data-filter="pending"]')!.click();
    await fixture.whenStable();
    expect(el.querySelector('.empty-state')).not.toBeNull();

    // Filter completed -> shows task
    el.querySelector<HTMLButtonElement>('[data-filter="completed"]')!.click();
    await fixture.whenStable();
    expect(el.querySelectorAll('.task-item').length).toBe(1);

    // Delete task with confirmation
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    el.querySelector<HTMLButtonElement>('.btn-delete')!.click();
    await fixture.whenStable();

    expect(service.tasks().length).toBe(0);
    expect(el.querySelector('.empty-state')).not.toBeNull();
  });

  it('resets edit mode if the task currently being edited is deleted', async () => {
    const fixture = TestBed.createComponent(App);
    const service = TestBed.inject(TaskService);
    service.createTask('Tarea en edición', 'media');
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    el.querySelector<HTMLButtonElement>('.btn-edit')!.click();
    await fixture.whenStable();
    expect(el.querySelector('#cancel-btn')).not.toBeNull();

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    el.querySelector<HTMLButtonElement>('.btn-delete')!.click();
    await fixture.whenStable();

    expect(el.querySelector('#cancel-btn')).toBeNull();
    expect(el.querySelector('#submit-btn')?.textContent?.trim()).toBe('Agregar Tarea');
  });
});
