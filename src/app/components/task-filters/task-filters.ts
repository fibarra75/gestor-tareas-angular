import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TaskFilter } from '../../models/task.model';

interface FilterOption {
  value: TaskFilter;
  label: string;
}

@Component({
  selector: 'app-task-filters',
  templateUrl: './task-filters.html',
  styleUrl: './task-filters.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskFilters {
  readonly pendingCount = input.required<number>();
  readonly currentFilter = input.required<TaskFilter>();
  readonly filterChange = output<TaskFilter>();

  protected readonly options: readonly FilterOption[] = [
    { value: 'all', label: 'Todas' },
    { value: 'pending', label: 'Pendientes' },
    { value: 'completed', label: 'Completadas' },
  ];

  selectFilter(filter: TaskFilter): void {
    this.filterChange.emit(filter);
  }
}
