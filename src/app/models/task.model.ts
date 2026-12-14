export type TaskPriority = 'baja' | 'media' | 'alta';

export type TaskFilter = 'all' | 'pending' | 'completed';

export interface Task {
  id: string;
  title: string;
  priority: TaskPriority;
  completed: boolean;
  createdAt: string;
}

export interface TaskSavePayload {
  id: string | null;
  title: string;
  priority: TaskPriority;
}
