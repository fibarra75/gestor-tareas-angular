# Arquitectura y Tracking del Proyecto — Gestor de Tareas (Angular 21 LTS)

Este documento explica cómo está organizado el proyecto **Gestor de Tareas**, cómo se comunican sus componentes y servicio, y el **recorrido exacto (tracking)** desde que el navegador carga la página hasta cada acción del usuario.

---

## 1. Visión general y stack técnico

El proyecto migra la funcionalidad del prototipo original (`samples/Gestor-Tarea.html`) a una aplicación modular en **Angular 21 LTS** aplicando buenas prácticas modernas:

- **Componentes Standalone** (sin `NgModule`).
- **Zoneless + `ChangeDetectionStrategy.OnPush`** en todos los componentes.
- **Angular Signals** (`signal`, `computed`, `effect`, `input`, `output`, `viewChild`) para un flujo de estado reactivo y predecible.
- **Reactive Forms tipados** (`NonNullableFormBuilder`) en el formulario de tareas.
- **Persistencia local** mediante `localStorage` bajo la clave `angular_todo_tasks_v1`.
- **Pruebas unitarias** con `@angular/build:unit-test` y **Vitest** (`jsdom`).

### Mapa de archivos principales

```text
src/
├── index.html                           # Documento HTML raíz con <app-root>
├── main.ts                              # Arranque de la app (bootstrapApplication)
├── styles.css                           # Variables CSS globales, reset y layout base
└── app/
    ├── app.config.ts                    # Proveedores globales de la aplicación
    ├── app.ts / app.html / app.css      # Componente raíz (Smart / Coordinador)
    ├── app.spec.ts                      # Pruebas de integración de UI (App + hijos)
    ├── models/
    │   └── task.model.ts                # Tipos: Task, TaskPriority, TaskFilter, TaskSavePayload
    ├── services/
    │   ├── task.service.ts              # Estado global con Signals + CRUD + localStorage
    │   └── task.service.spec.ts         # Pruebas unitarias del servicio y persistencia
    └── components/
        ├── task-form/                   # Formulario reactivo de creación y edición
        │   └── task-form.{ts,html,css}
        ├── task-filters/                # Contador de pendientes y botones de filtro
        │   └── task-filters.{ts,html,css}
        └── task-list/                   # Listado de tareas, checkbox, badges y acciones
            └── task-list.{ts,html,css}
```

---

## 2. Arquitectura y relación entre componentes

La aplicación sigue el patrón **Contenedor / Presentacional (Smart / Dumb)** con **flujo de datos unidireccional**:

- **Los datos bajan** desde `App` hacia los componentes hijos mediante `input()`.
- **Los eventos suben** desde los componentes hijos hacia `App` mediante `output()`.
- **El estado persistente y derivado** vive centralizado en `TaskService` mediante `signal()` y `computed()`.
- **El estado temporal de UI** (`editingTask`, la tarea que se está editando en ese instante) vive en `App` porque solo coordina a `TaskList` con `TaskForm`.

```mermaid
flowchart TD
    HTML["index.html (app-root)"] --> MAIN["main.ts (bootstrapApplication)"]
    MAIN --> CFG["app.config.ts"]
    MAIN --> APP["App (src/app/app.ts) - Coordinador y signal editingTask"]

    APP <-->|"inject(TaskService) / CRUD"| SVC["TaskService (root) - _tasks, _filter, _storageError, filteredTasks, pendingCount"]
    SVC <-->|"JSON / key: angular_todo_tasks_v1"| LS[("localStorage")]

    APP -->|"[editingTask]"| FORM["TaskForm (Reactive Form + effect)"]
    FORM -->|"(saveTask), (cancelEdit)"| APP

    APP -->|"[pendingCount], [currentFilter]"| FILTERS["TaskFilters (Contador y filtros)"]
    FILTERS -->|"(filterChange)"| APP

    APP -->|"[tasks]"| LIST["TaskList (@for + @empty)"]
    LIST -->|"(toggleStatus), (editTask), (deleteTask)"| APP
```

### Contrato de cada pieza

| Pieza | Archivo | Recibe (`input` / inyección) | Emite / Expone (`output` / API) | Responsabilidad |
| :--- | :--- | :--- | :--- | :--- |
| **`TaskService`** | `src/app/services/task.service.ts` | `localStorage` del navegador | Signals: `tasks`, `filter`, `filteredTasks`, `pendingCount`, `storageError`<br/>Métodos: `createTask`, `updateTask`, `toggleTaskStatus`, `deleteTask`, `setFilter`, `clearStorageError` | Fuente única de verdad de las tareas, cálculos derivados y sincronización segura con `localStorage`. |
| **`App`** | `src/app/app.ts` | Inyecta `TaskService` | Mantiene `editingTask = signal<Task \| null>(null)` | Coordina los 3 componentes hijos, confirma eliminaciones (`window.confirm`) y muestra alertas de error de almacenamiento. |
| **`TaskForm`** | `src/app/components/task-form/task-form.ts` | `editingTask: Task \| null` | `saveTask: TaskSavePayload`<br/>`cancelEdit: void` | Maneja el formulario reactivo (`title`, `priority`), cambia entre modo creación/edición y enfoca el campo de texto al editar. |
| **`TaskFilters`** | `src/app/components/task-filters/task-filters.ts` | `pendingCount: number`<br/>`currentFilter: TaskFilter` | `filterChange: TaskFilter` | Renderiza el texto singular/plural (`1 pendiente` / `N pendientes`) y los botones `Todas`, `Pendientes`, `Completadas`. |
| **`TaskList`** | `src/app/components/task-list/task-list.ts` | `tasks: readonly Task[]` | `toggleStatus: string`<br/>`editTask: Task`<br/>`deleteTask: string` | Renderiza cada tarea con checkbox, título escapado, badge de prioridad, fecha de creación y botones `Editar` / `Eliminar`, o el estado vacío. |

---

## 3. Tracking completo: desde la carga inicial y en cada acción

### Flujo 0 — Carga inicial de la página (Bootstrap)

```mermaid
sequenceDiagram
    participant Browser as Navegador
    participant Main as main.ts / app.config.ts
    participant App as App (app-root)
    participant Svc as TaskService
    participant LS as localStorage
    participant Children as TaskForm / TaskFilters / TaskList

    Browser->>Browser: Carga index.html y styles.css
    Browser->>Main: Ejecuta main.ts
    Main->>App: bootstrapApplication(App, appConfig)
    App->>Svc: inject(TaskService)
    Svc->>LS: loadTasksFromStorage() -> getItem('angular_todo_tasks_v1')
    LS-->>Svc: JSON string o null
    Svc->>Svc: Inicializa _tasks, _filter='all', _storageError=null
    App->>Children: Pasa inputs: editingTask=null, pendingCount(), filter(), filteredTasks()
    Children->>Children: TaskForm effect() resetea form (title='', priority='media')
    Children-->>Browser: Render inicial en DOM (lista de tareas o estado vacío)
```

**Paso a paso:**
1. El navegador carga `src/index.html` (`<html lang="es">`), aplica `src/styles.css` y encuentra el selector `<app-root></app-root>`.
2. `src/main.ts` ejecuta `bootstrapApplication(App, appConfig)`, registrando `provideBrowserGlobalErrorListeners()` desde `src/app/app.config.ts`.
3. Angular instancia el componente raíz `App` (`src/app/app.ts`) e inyecta el singleton `TaskService`.
4. Al construirse `TaskService`, se inicializa `_tasks` llamando a `loadTasksFromStorage()`:
   - Lee `localStorage.getItem('angular_todo_tasks_v1')`.
   - Parsea el JSON y verifica `Array.isArray(parsed)`. Si no hay datos o el JSON está corrupto, devuelve `[]` y registra el error en consola sin romper la aplicación.
5. Se inicializan `_filter` en `'all'` y `_storageError` en `null`.
6. Los `computed()` `filteredTasks` y `pendingCount` calculan su valor inicial a partir de `_tasks` y `_filter`.
7. `App` renderiza `src/app/app.html`, pasando los valores reactivos a:
   - `<app-task-form [editingTask]="editingTask()" />` (`null` inicialmente).
   - `<app-task-filters [pendingCount]="..." [currentFilter]="..." />`.
   - `<app-task-list [tasks]="taskService.filteredTasks()" />`.
8. En `TaskForm`, el `effect()` observa `editingTask() === null` y llama a `resetFields()` (`title: ''`, `priority: 'media'`).
9. En `TaskList`, `@for (task of tasks(); track task.id)` dibuja las tareas guardadas; si la lista está vacía, entra al bloque `@empty` y muestra `"No hay tareas para mostrar en esta vista."`.

---

### Flujo 1 — Crear una nueva tarea

```mermaid
sequenceDiagram
    participant User as Usuario
    participant Form as TaskForm
    participant App as App
    participant Svc as TaskService
    participant LS as localStorage
    participant UI as TaskFilters & TaskList

    User->>Form: Escribe título, elige prioridad y pulsa "Agregar Tarea"
    Form->>Form: onSubmit() valida title.trim() !== ''
    Form->>App: saveTask.emit({ id: null, title, priority })
    Form->>Form: resetFields() -> limpia título y vuelve prioridad a 'media'
    App->>Svc: onSaveTask() -> createTask(title, priority)
    Svc->>Svc: Genera id único + fecha es-CL + agrega al inicio de _tasks
    Svc->>LS: saveTasksToStorage() -> setItem('angular_todo_tasks_v1', ...)
    Svc-->>UI: Signals actualizan filteredTasks() y pendingCount()
    UI-->>User: Aparece nueva tarea arriba y sube contador de pendientes
```

**Paso a paso:**
1. El usuario completa `#task-title` (máximo 120 caracteres) y `#task-priority`, y envía el formulario (`(ngSubmit)="onSubmit()"`).
2. `TaskForm.onSubmit()` obtiene los valores tipados con `this.form.getRawValue()`. Si `title.trim()` está vacío, detiene la ejecución.
3. Como `editingTask()` es `null`, emite `saveTask` con `{ id: null, title, priority }` y ejecuta `resetFields()`.
4. `App.onSaveTask(payload)` detecta que `payload.id` es `null` y llama a `taskService.createTask(payload.title, payload.priority)`.
5. `TaskService.createTask(...)`:
   - Crea el objeto `Task` con `id` único (`Date.now().toString(36) + Math.random().toString(36).substring(2, 6)`), `completed: false` y `createdAt` formateado en `es-CL`.
   - Actualiza `_tasks` de forma inmutable colocando la nueva tarea al inicio: `[newTask, ...current]`.
   - Ejecuta `saveTasksToStorage()` para persistir en `localStorage`.
6. Los `computed()` `filteredTasks` y `pendingCount` se recalculan automáticamente y Angular actualiza solo los nodos afectados en `TaskFilters` y `TaskList`.

---

### Flujo 2 — Editar una tarea y guardar (o cancelar)

```mermaid
sequenceDiagram
    participant User as Usuario
    participant List as TaskList
    participant App as App
    participant Form as TaskForm
    participant Svc as TaskService
    participant LS as localStorage

    User->>List: Clic en botón "Editar"
    List->>App: editTask.emit(task)
    App->>App: onStartEdit(task) -> editingTask.set({ ...task })
    App->>Form: Actualiza input [editingTask]
    Form->>Form: isEditing()=true, effect() carga título/prioridad y enfoca #task-title

    alt Usuario guarda cambios
        User->>Form: Modifica datos y pulsa "Guardar Cambios"
        Form->>App: saveTask.emit({ id, title, priority }) + resetFields()
        App->>Svc: updateTask(id, title, priority)
        Svc->>Svc: Reemplaza inmutablemente título y prioridad en _tasks
        Svc->>LS: saveTasksToStorage()
        App->>App: editingTask.set(null)
        App->>Form: Vuelve a modo creación ("Agregar Tarea")
    else Usuario cancela edición
        User->>Form: Pulsa "Cancelar Edición"
        Form->>Form: onCancel() -> resetFields()
        Form->>App: cancelEdit.emit()
        App->>App: onCancelEdit() -> editingTask.set(null)
    end
```

**Detalles clave del tracking:**
- En `App.onStartEdit(task)` se guarda una copia (`{ ...task }`) en `editingTask` para garantizar que la señal cambie de referencia y vuelva a disparar el `effect()` en `TaskForm` incluso si el usuario presiona **Editar** dos veces seguidas sobre la misma tarea.
- `TaskForm` usa `queueMicrotask(() => this.titleInput()?.nativeElement.focus())` para enfocar el campo de texto una vez sincronizado el valor del formulario.
- El botón principal cambia dinámicamente de `"Agregar Tarea"` a `"Guardar Cambios"` mediante `isEditing()`, y `@if (isEditing())` muestra el botón `"Cancelar Edición"`.

---

### Flujo 3 — Marcar o desmarcar tarea como completada

1. El usuario hace clic en el checkbox de una tarea en `TaskList` (`(change)="toggleStatus.emit(task.id)"`).
2. `App.onToggleStatus(id)` delega en `taskService.toggleTaskStatus(id)`.
3. `TaskService.toggleTaskStatus(id)` recorre `_tasks` con `.map(...)` e invierte `completed` únicamente en la tarea coincidente.
4. Si la tarea existía, ejecuta `saveTasksToStorage()` para guardar el cambio en `localStorage`.
5. Efectos reactivos automáticos:
   - `pendingCount()` suma o resta `1`, actualizando `#task-counter` en `TaskFilters`.
   - `TaskList` aplica o quita la clase `[class.completed]="task.completed"` (tachado y opacidad reducida).
   - Si el filtro activo es `Pendientes` o `Completadas`, `filteredTasks()` recalcula la lista y la tarea desaparece de esa vista automáticamente.

---

### Flujo 4 — Filtrar tareas (`Todas`, `Pendientes`, `Completadas`)

1. El usuario hace clic en uno de los tres botones en `TaskFilters`.
2. `TaskFilters.selectFilter(value)` emite `filterChange` con `'all' | 'pending' | 'completed'`.
3. `App.onFilterChange(filter)` llama a `taskService.setFilter(filter)`.
4. `TaskService` actualiza `_filter.set(filter)`.
5. Reactividad automática:
   - `TaskFilters` recibe el nuevo `currentFilter()` y mueve la clase `.active` al botón correspondiente.
   - `filteredTasks()` se recalcula aplicando el filtro sobre `_tasks()` sin modificar el arreglo original ni reescribir `localStorage`.
   - `TaskList` actualiza la vista (mostrando las tareas filtradas o el bloque `@empty` si no hay coincidencias).

---

### Flujo 5 — Eliminar una tarea (y protección de edición activa)

1. El usuario pulsa **Eliminar** en una fila de `TaskList` (`(click)="deleteTask.emit(task.id)"`).
2. `App.onDeleteTask(id)` solicita confirmación mediante `window.confirm('¿Estás seguro de eliminar esta tarea?')`.
   - Si el usuario cancela, el flujo termina inmediatamente sin alterar estado ni `localStorage`.
3. Si confirma:
   - Llama a `taskService.deleteTask(id)`, que filtra `_tasks` excluyendo ese `id` y actualiza `localStorage`.
   - **Caso borde contemplado**: `App` verifica `if (this.editingTask()?.id === id)`. Si la tarea eliminada era la misma que estaba cargada en el formulario de edición, ejecuta `this.editingTask.set(null)`, lo cual dispara el `effect()` en `TaskForm` para limpiar el formulario y salir del modo edición.
4. `filteredTasks()` y `pendingCount()` se actualizan, reflejando la eliminación en `TaskFilters` y `TaskList`.

---

### Flujo 6 — Manejo de errores de `localStorage`

1. Si `localStorage.setItem(...)` lanza una excepción (por ejemplo, almacenamiento lleno o restringido), `TaskService.saveTasksToStorage()` la captura en `catch`.
2. Registra el error técnico en `console.error` y asigna el mensaje legible al signal `_storageError`.
3. En `App` (`src/app/app.html`), el bloque `@if (taskService.storageError(); as error)` muestra el banner de alerta (`role="alert"`).
4. Al hacer clic en el botón `×`, se llama a `taskService.clearStorageError()`, que devuelve `_storageError` a `null` y oculta el banner.

---

## 4. Verificación mediante pruebas unitarias

Los flujos anteriores están respaldados por dos suites ejecutables con `npm test`:

- **`src/app/services/task.service.spec.ts` (7 pruebas):** valida inicialización vacía, creación con `trim` y orden descendente, rechazo de títulos en blanco, edición, cambio de estado + filtros, eliminación y recarga desde `localStorage`.
- **`src/app/app.spec.ts` (3 pruebas):** valida el flujo completo desde el DOM (render inicial, crear → editar → completar → filtrar → eliminar con confirmación y reseteo del modo edición al eliminar la tarea en curso).
