# Explicación del Proyecto Angular 21 y Comparativa con `Gestor-Tarea.html` (HTML5 + Vanilla JS)

Este documento explica en detalle cómo está construido el proyecto **Gestor de Tareas** en **Angular 21 LTS** (`src/`) y lo compara punto por punto con el prototipo original desarrollado en un único archivo **HTML5 + CSS + JavaScript puro** ([samples/Gestor-Tarea.html](./samples/Gestor-Tarea.html)).

Ambos proyectos implementan **exactamente la misma funcionalidad de negocio**:
- Crear, editar, marcar como completada y eliminar tareas.
- Asignar prioridad (`baja`, `media`, `alta`) y registrar fecha/hora de creación (`es-CL`).
- Filtrar la vista (`Todas`, `Pendientes`, `Completadas`) y mostrar el contador dinámico de pendientes.
- Persistir los datos en `localStorage` del navegador sin servidor.

La diferencia radica en **cómo se estructura, mantiene, tipa, renderiza y prueba el código**.

---

## 1. Tabla Comparativa General

| Dimensión | `samples/Gestor-Tarea.html` (HTML5 + Vanilla JS) | Proyecto Angular 21 (`src/`) |
| :--- | :--- | :--- |
| **Estructura** | 1 archivo monolítico de **563 líneas** (CSS + HTML + JS mezclados). | Arquitectura modular por capas: modelo, servicio, 4 componentes, CSS encapsulado y pruebas. |
| **Tipado** | JavaScript dinámico (errores de estructura solo visibles en tiempo de ejecución). | TypeScript `~5.9` con tipos explícitos (`Task`, `TaskPriority`, `TaskFilter`, `TaskSavePayload`). |
| **Gestión de estado** | Variables globales mutables (`let tasks = []`, `let currentFilter = 'all'`). | `TaskService` singleton con **Angular Signals** (`signal`, `computed`, `.asReadonly()`) y actualizaciones inmutables. |
| **Renderizado del DOM** | **Imperativo**: limpia `taskListEl.innerHTML = ''` y reconstruye todos los nodos `<li>` en cada cambio. | **Declarativo**: plantillas con `@for (...; track task.id)`, `@empty`, `@if` y `ChangeDetectionStrategy.OnPush` (modo zoneless). |
| **Formularios** | Lectura/escritura manual del DOM (`getElementById`) + `<input type="hidden" id="task-id">` para saber si edita. | `ReactiveFormsModule` + `NonNullableFormBuilder` + `Validators` + `effect()` + `viewChild()` para el foco. |
| **Comunicación y eventos** | `addEventListener` y delegación de eventos sobre `<ul>` buscando `.closest('.task-item')` y `dataset.id`. | Patrón **Smart / Dumb** con flujo unidireccional: `input()` hacia abajo y `output()` tipados hacia arriba. |
| **Estilos CSS** | Un único bloque `<style>` global (~245 líneas). | `src/styles.css` para variables/reset global + hojas CSS encapsuladas por componente. |
| **Persistencia (`localStorage`)** | Clave `vanilla_todo_tasks_v1`. Si falla al guardar usa `alert()` bloqueante. | Clave `angular_todo_tasks_v1`. Valida `typeof localStorage` y `Array.isArray()`. Si falla muestra un banner reactivo (`role="alert"`). |
| **Seguridad XSS** | Manual: el desarrollador debe recordar usar `textContent` en lugar de `innerHTML`. | Automática por defecto mediante interpolación `{{ task.title }}` de Angular. |
| **Pruebas automatizadas** | Ninguna. Verificación solo manual en navegador. | 10 pruebas unitarias y de integración con **Vitest**, `TestBed` y `jsdom`. |
| **Toolchain / Ejecución** | Cero configuración: se abre directo en el navegador (~18 KB). | Requiere Node.js y Angular CLI (`npm install`, `npm start`, `npm run build`, `npm test`). |

---

## 2. Explicación Detallada del Proyecto Fuente Angular

### 2.1 Arranque y configuración global

El punto de entrada ya no utiliza `NgModule` (arquitectura clásica de Angular), sino **Componentes Standalone** y detección de cambios moderna:

- **[src/index.html](./src/index.html)**: Contiene únicamente el documento base y la etiqueta raíz `<app-root></app-root>`.
- **[src/main.ts](./src/main.ts)**: Arranca la aplicación mediante `bootstrapApplication(App, appConfig)`.
- **[src/app/app.config.ts](./src/app/app.config.ts)**: Define los proveedores globales (`provideBrowserGlobalErrorListeners()`).
- **[src/styles.css](./src/styles.css)**: Conserva las variables CSS (`:root`), el reset global (`*`), el centrado de `body` / `app-root` y los estilos base de `<button>`.

### 2.2 Capa de Modelo (`src/app/models/task.model.ts`)

Define los contratos de datos compartidos entre el servicio y los componentes:

```ts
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
```

A diferencia de `Gestor-Tarea.html`, donde `'all'`, `'pending'` o `'media'` eran simples cadenas sin validación, aquí el compilador impide errores tipográficos o estructuras incompatibles.

### 2.3 Capa de Estado y Persistencia (`src/app/services/task.service.ts`)

`TaskService` (`@Injectable({ providedIn: 'root' })`) centraliza toda la lógica de negocio y el estado reactivo:

1. **Estado encapsulado (escritura privada, lectura pública)**:
   - `_tasks = signal<Task[]>(this.loadTasksFromStorage())`
   - `_filter = signal<TaskFilter>('all')`
   - `_storageError = signal<string | null>(null)`
   - Se exponen hacia fuera con `.asReadonly()` para que ningún componente pueda mutar el estado directamente.
2. **Estado derivado automático (`computed`)**:
   - `filteredTasks`: recalcula la lista filtrada cada vez que cambia `_tasks` o `_filter`.
   - `pendingCount`: cuenta las tareas con `!task.completed` automáticamente.
3. **Operaciones CRUD inmutables**:
   - `createTask`: valida `title.trim()`, genera ID y fecha `es-CL`, antepone la tarea con `[newTask, ...current]` y guarda.
   - `updateTask` y `toggleTaskStatus`: usan `.map(...)` creando nuevos objetos (`{ ...task, ... }`) en vez de mutar propiedades en sitio, y solo escriben en `localStorage` si realmente hubo un cambio.
   - `deleteTask`: filtra con `.filter(...)` y persiste.
4. **Persistencia defensiva**:
   - Verifica `typeof localStorage === 'undefined'` (útil en SSR o entornos sin navegador).
   - Comprueba `Array.isArray(parsed)` al leer JSON.
   - Ante error de escritura (p. ej. cuota excedida), asigna un mensaje al signal `_storageError` en lugar de bloquear el hilo con `window.alert()`.

### 2.4 Patrón Smart / Dumb (Componentes)

La interfaz se divide en **1 componente coordinador (Smart)** y **3 componentes presentacionales (Dumb)** con `ChangeDetectionStrategy.OnPush`:

```mermaid
flowchart TD
    SVC["TaskService (Signals + CRUD + localStorage)"] <--> APP["App (Smart / Coordinador)<br/>signal editingTask"]
    APP -->|"[editingTask]"| FORM["TaskForm<br/>Reactive Form + effect + viewChild"]
    FORM -->|"(saveTask), (cancelEdit)"| APP
    APP -->|"[pendingCount], [currentFilter]"| FILTERS["TaskFilters<br/>Contador y botones"]
    FILTERS -->|"(filterChange)"| APP
    APP -->|"[tasks]"| LIST["TaskList<br/>@for + @empty"]
    LIST -->|"(toggleStatus), (editTask), (deleteTask)"| APP
```

- **`App` ([src/app/app.ts](./src/app/app.ts), [app.html](./src/app/app.html), [app.css](./src/app/app.css))**:
  - Inyecta `TaskService` mediante `inject(TaskService)`.
  - Mantiene el estado efímero de UI `editingTask = signal<Task | null>(null)` porque solo interesa a la interacción entre la lista y el formulario.
  - En `onStartEdit(task)` hace `this.editingTask.set({ ...task })` (copia superficial) para asegurar una nueva referencia y volver a disparar el `effect()` en `TaskForm` aunque el usuario presione *Editar* dos veces seguidas sobre la misma tarea.
  - Renderiza el banner de error (`@if (taskService.storageError(); as error)`) y gestiona la confirmación `window.confirm(...)` al eliminar, limpiando `editingTask` si la tarea borrada estaba en edición.
- **`TaskForm` ([src/app/components/task-form/](./src/app/components/task-form/task-form.ts))**:
  - Usa `NonNullableFormBuilder` con `Validators.required` y `Validators.maxLength(120)`.
  - `isEditing = computed(() => this.editingTask() !== null)` controla dinámicamente el texto del botón (`"Guardar Cambios"` vs `"Agregar Tarea"`) y la visibilidad del botón `"Cancelar Edición"`.
  - Un `effect()` sincroniza el formulario cada vez que cambia `editingTask()`, usando `queueMicrotask(() => this.titleInput()?.nativeElement.focus())` para enfocar el input.
- **`TaskFilters` ([src/app/components/task-filters/](./src/app/components/task-filters/task-filters.ts))**:
  - Recibe `pendingCount` y `currentFilter` como `input.required(...)`.
  - Genera los tres botones declarativamente con `@for (option of options; track option.value)` y aplica `[class.active]` según el filtro activo.
- **`TaskList` ([src/app/components/task-list/](./src/app/components/task-list/task-list.ts))**:
  - Componente puramente visual (solo 15 líneas en TypeScript).
  - Recibe `tasks` y renderiza cada fila con `@for (task of tasks(); track task.id)` o el mensaje vacío mediante `@empty`.
  - Emite eventos semánticos (`toggleStatus`, `editTask`, `deleteTask`) sin saber nada de `TaskService` ni de `localStorage`.

### 2.5 Pruebas Automatizadas

- **[src/app/services/task.service.spec.ts](./src/app/services/task.service.spec.ts)** (7 pruebas): verifica estado inicial vacío, creación con `trim()` y orden prepended, rechazo de espacios en blanco, edición, toggle + filtros, eliminación y recarga desde `localStorage`.
- **[src/app/app.spec.ts](./src/app/app.spec.ts)** (3 pruebas): verifica render inicial y el ciclo completo de UI (crear → editar → completar → filtrar → confirmar eliminación → cancelar edición automática al borrar la tarea activa).

---

## 3. Mapeo Directo: ¿Dónde quedó cada parte de `Gestor-Tarea.html`?

El archivo [samples/Gestor-Tarea.html](./samples/Gestor-Tarea.html) está organizado internamente en CSS, HTML y 8 bloques de JavaScript. Así se distribuyó cada bloque en Angular:

| Bloque en `Gestor-Tarea.html` | Líneas aprox. | Equivalente en el proyecto Angular |
| :--- | :---: | :--- |
| `<style>` (CSS global completo) | 7–254 | Dividido en `src/styles.css` (base/variables) + `app.css`, `task-form.css`, `task-filters.css`, `task-list.css`. |
| `<main>` + `<header>` | 258–262 | `src/app/app.html` (`App`). |
| `<form id="task-form">` + `<input type="hidden" id="task-id">` | 265–279 | `src/app/components/task-form/task-form.html` (el input oculto desaparece; lo reemplaza el signal `editingTask`). |
| `<section class="controls">` (contador y filtros) | 282–289 | `src/app/components/task-filters/task-filters.html`. |
| `<ul id="task-list">` | 292 | `src/app/components/task-list/task-list.html`. |
| **1. Constantes y estado** (`STORAGE_KEY`, `tasks`, `currentFilter`) | 296–302 | `TASKS_STORAGE_KEY`, `_tasks`, `_filter` en `TaskService` + `editingTask` en `App`. |
| **2. Referencias al DOM** (`getElementById`, `querySelectorAll`) | 303–315 | Eliminadas por el enlace declarativo. Solo queda `viewChild('titleInput')` para `focus()`. |
| **3. Persistencia** (`loadTasksFromStorage`, `saveTasksToStorage`) | 316–336 | Métodos privados equivalentes en `TaskService`, con validaciones adicionales y `_storageError`. |
| **4. Operaciones CRUD** (`createTask`, `updateTask`, `toggleTaskStatus`, `deleteTask`) | 338–393 | Métodos públicos en `TaskService` (inmutables) + confirmación/limpieza en `App.onDeleteTask()`. |
| **5. Gestión del formulario** (`startEditMode`, `resetForm`) | 395–416 | `effect()`, `isEditing`, `onCancel()` y `resetFields()` en `TaskForm`. |
| **6. Renderizado de interfaz** (`renderTasks`) | 418–501 | `filteredTasks` + `pendingCount` (`computed`) en `TaskService` + plantillas de `TaskFilters` y `TaskList`. |
| **7. Event listeners y delegación** (`submit`, `click` en `<ul>` y filtros) | 503–552 | `(ngSubmit)`, `(click)`, `(change)` en las plantillas + `output()` hacia `App`. |
| **8. Inicialización** (`DOMContentLoaded`) | 554–560 | `bootstrapApplication()` en `main.ts` + carga inicial en el signal `_tasks` de `TaskService`. |

---

## 4. Comparación Código a Código

### 4.1 Estado y actualización de la interfaz (Imperativo vs. Reactivo)

En **Vanilla JS** (`Gestor-Tarea.html`), cada operación muta el arreglo global y **debe acordarse manualmente** de guardar y volver a renderizar toda la UI:

```js
// samples/Gestor-Tarea.html
function toggleTaskStatus(id) {
    const task = tasks.find(t => t.id === id);
    if (task) {
        task.completed = !task.completed; // Mutación directa
        saveTasksToStorage();
        renderTasks();                    // Llamada manual obligatoria
    }
}
```

En **Angular 21** (`TaskService`), se actualiza un `signal` de forma inmutable y Angular propaga los cambios automáticamente a `filteredTasks()`, `pendingCount()`, `TaskFilters` y `TaskList`:

```ts
// src/app/services/task.service.ts
toggleTaskStatus(id: string): void {
  let toggled = false;
  this._tasks.update((current) =>
    current.map((task) => {
      if (task.id === id) {
        toggled = true;
        return { ...task, completed: !task.completed }; // Inmutable
      }
      return task;
    }),
  );

  if (toggled) {
    this.saveTasksToStorage();
  }
}
```

### 4.2 Renderizado de la lista de tareas

En **Vanilla JS**, el renderizado borra todo el contenido del `<ul>` y reconstruye nodo por nodo (~65 líneas de código imperativo):

```js
// samples/Gestor-Tarea.html (resumido)
taskListEl.innerHTML = '';

if (filteredTasks.length === 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'empty-state';
    emptyLi.textContent = 'No hay tareas para mostrar en esta vista.';
    taskListEl.appendChild(emptyLi);
    return;
}

filteredTasks.forEach(task => {
    const li = document.createElement('li');
    li.className = `task-item ${task.completed ? 'completed' : ''}`;
    li.dataset.id = task.id;
    // ... ~45 líneas creando div, input, span, button y append()
    taskListEl.appendChild(li);
});
```

En **Angular 21**, la estructura se declara directamente en HTML y `track task.id` permite reconciliar únicamente los elementos que cambiaron sin destruir los demás nodos DOM:

```html
<!-- src/app/components/task-list/task-list.html -->
<ul id="task-list" class="task-list">
  @for (task of tasks(); track task.id) {
    <li class="task-item" [class.completed]="task.completed" [attr.data-id]="task.id">
      <div class="task-info">
        <input type="checkbox" [checked]="task.completed" (change)="toggleStatus.emit(task.id)" />
        <div class="task-details">
          <span class="task-text">{{ task.title }}</span>
          <div class="task-meta">
            <span [class]="'badge badge-' + task.priority">{{ task.priority }}</span>
            <span>Creada: {{ task.createdAt }}</span>
          </div>
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn-edit" (click)="editTask.emit(task)">Editar</button>
        <button type="button" class="btn-delete" (click)="deleteTask.emit(task.id)">Eliminar</button>
      </div>
    </li>
  } @empty {
    <li class="empty-state">No hay tareas para mostrar en esta vista.</li>
  }
</ul>
```

### 4.3 Gestión del modo edición en el formulario

En **Vanilla JS**, el estado de edición se guarda en un `<input type="hidden" id="task-id">` dentro del DOM y se manipulan clases y textos manualmente:

```js
// samples/Gestor-Tarea.html
function startEditMode(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    taskIdInput.value = task.id;
    taskTitleInput.value = task.title;
    taskPriorityInput.value = task.priority;

    submitBtn.textContent = 'Guardar Cambios';
    cancelBtn.classList.remove('hidden');
    taskTitleInput.focus();
}
```

En **Angular 21**, el estado de edición es un valor tipado (`editingTask = input<Task | null>(null)`), no un campo oculto en el DOM:

```ts
// src/app/components/task-form/task-form.ts
readonly isEditing = computed(() => this.editingTask() !== null);

constructor() {
  effect(() => {
    const task = this.editingTask();
    if (task) {
      this.form.setValue({ title: task.title, priority: task.priority });
      queueMicrotask(() => this.titleInput()?.nativeElement.focus());
    } else {
      this.resetFields();
    }
  });
}
```

Y la plantilla reacciona sola sin clases `.hidden`:

```html
<button type="submit" id="submit-btn" class="btn-primary">
  {{ isEditing() ? 'Guardar Cambios' : 'Agregar Tarea' }}
</button>
@if (isEditing()) {
  <button type="button" id="cancel-btn" class="btn-secondary" (click)="onCancel()">
    Cancelar Edición
  </button>
}
```

### 4.4 Manejo de eventos en la lista

En **Vanilla JS**, se utiliza delegación de eventos inspeccionando clases CSS y atributos `data-*`:

```js
// samples/Gestor-Tarea.html
taskListEl.addEventListener('click', (e) => {
    const taskItem = e.target.closest('.task-item');
    if (!taskItem) return;
    const id = taskItem.dataset.id;

    if (e.target.type === 'checkbox') toggleTaskStatus(id);
    else if (e.target.classList.contains('btn-edit')) startEditMode(id);
    else if (e.target.classList.contains('btn-delete')) deleteTask(id);
});
```

> **Nota sutil**: si alguien renombra `.btn-edit` en el CSS de Vanilla JS, rompe la lógica de JavaScript porque el listener depende del nombre de clase. En Angular, `(click)="editTask.emit(task)"` desacopla por completo el comportamiento de los nombres de clases CSS.

### 4.5 Manejo de errores de almacenamiento

- **Vanilla JS**: lanza `alert('No se pudo guardar la tarea...')`, que congela la pestaña del navegador y dificulta automatizar pruebas.
- **Angular 21**: guarda el mensaje en `_storageError` y `App` renderiza un banner inline accesible (`<div class="alert-error" role="alert">`) con botón para cerrarlo (`clearStorageError()`).

---

## 5. Conceptos Clave de Angular Moderno Aplicados en el Proyecto

Esta sección explica los conceptos fundamentales de **Angular 21** que aparecen en el código fuente, qué problema resuelven y en qué se diferencian tanto del enfoque de Vanilla JS como de versiones anteriores de Angular.

### 5.1 `signal()` — Estado reactivo granular

Un **Signal** es un contenedor alrededor de un valor que notifica automáticamente a quien lo consume (plantillas, `computed` o `effect`) cada vez que dicho valor cambia.

- **Lectura**: se invoca como función (`this._tasks()`, `editingTask()`).
- **Escritura**:
  - `.set(nuevoValor)`: reemplaza el valor directamente (`this._filter.set(filter)`).
  - `.update(actual => nuevoValor)`: calcula el nuevo valor a partir del anterior (`this._tasks.update(current => [newTask, ...current])`).
- **Encapsulación con `.asReadonly()`**: en [task.service.ts](./src/app/services/task.service.ts), las señales escribibles (`_tasks`, `_filter`, `_storageError`) son `private` y se exponen como solo lectura (`readonly tasks = this._tasks.asReadonly()`). Así ningún componente puede alterar el estado saltándose las validaciones ni la persistencia en `localStorage`.

> **Contraste con `Gestor-Tarea.html`**: en Vanilla JS una variable `let tasks = []` no avisa a nadie cuando cambia; el programador debe recordar llamar a `renderTasks()` en cada función. Con `signal()`, la vista se actualiza sola.

### 5.2 `computed()` — Estado derivado y memorizado

Un **`computed()`** define un valor de **solo lectura** calculado automáticamente a partir de uno o más Signals.

```ts
// src/app/services/task.service.ts
readonly filteredTasks = computed(() => {
  const currentFilter = this._filter();
  const allTasks = this._tasks();

  if (currentFilter === 'pending') return allTasks.filter((task) => !task.completed);
  if (currentFilter === 'completed') return allTasks.filter((task) => task.completed);
  return allTasks;
});

readonly pendingCount = computed(
  () => this._tasks().filter((task) => !task.completed).length,
);
```

**Propiedades importantes:**
1. **Rastreo automático de dependencias**: Angular detecta qué señales se leyeron dentro de la función (`_filter()` y `_tasks()`).
2. **Evaluación perezosa (*lazy*)**: no se calcula hasta que alguien lo lee.
3. **Memorización (*memoized*)**: guarda en caché el resultado; si se lee 10 veces sin que cambien sus dependencias, devuelve el valor en caché sin volver a filtrar el arreglo.
4. **Puro y sin efectos secundarios**: no debe modificar otros Signals ni hacer llamadas HTTP; solo transforma datos.

También se usa en [task-form.ts](./src/app/components/task-form/task-form.ts) (`readonly isEditing = computed(() => this.editingTask() !== null)`).

### 5.3 `effect()` — Efectos secundarios reactivos

Un **`effect()`** ejecuta código cada vez que cambia algún Signal leído dentro de su callback. Está pensado para **efectos secundarios** (sincronizar APIs externas, manipular un formulario reactivo, enfocar un elemento del DOM o registrar logs), **no** para calcular estado derivado (para eso existe `computed()`).

```ts
// src/app/components/task-form/task-form.ts
constructor() {
  effect(() => {
    const task = this.editingTask();
    if (task) {
      this.form.setValue({ title: task.title, priority: task.priority });
      queueMicrotask(() => this.titleInput()?.nativeElement.focus());
    } else {
      this.resetFields();
    }
  });
}
```

- Debe crearse en un **contexto de inyección** (como el `constructor` del componente) para que Angular lo destruya automáticamente cuando el componente se desmonta, evitando fugas de memoria.
- En este proyecto se usa `queueMicrotask(...)` dentro del efecto para garantizar que el foco al input ocurra justo después de sincronizar el valor del formulario.

### 5.4 `input()`, `input.required()` y `output()` — Comunicación tipada padre ↔ hijo

Reemplazan los antiguos decoradores `@Input()` y `@Output() = new EventEmitter()` por una API basada en funciones y Signals:

| Primitiva | Dirección | Qué hace | Ejemplo en el proyecto |
| :--- | :--- | :--- | :--- |
| `input<T>(default)` | Padre → Hijo | Recibe un dato opcional como **Signal de solo lectura**. | `editingTask = input<Task \| null>(null)` en `TaskForm`. |
| `input.required<T>()` | Padre → Hijo | Igual que `input()`, pero el compilador exige que el padre pase el atributo obligatoriamente. | `pendingCount = input.required<number>()` en `TaskFilters`; `tasks = input.required<readonly Task[]>()` en `TaskList`. |
| `output<T>()` | Hijo → Padre | Emite eventos tipados hacia el padre sin depender de RxJS. | `saveTask = output<TaskSavePayload>()` en `TaskForm`; `deleteTask = output<string>()` en `TaskList`. |

### 5.5 `viewChild()` — Referencias reactivas al DOM sin `getElementById`

En lugar de consultar el documento global con `document.getElementById('task-title')`, Angular permite marcar un elemento en la plantilla con una variable de plantilla (`#titleInput`) y consultarlo como Signal:

```ts
// src/app/components/task-form/task-form.ts
private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');
```

Esto restringe la búsqueda únicamente al árbol DOM del propio componente y evita colisiones de `id` si el componente se reutiliza varias veces en una misma página.

### 5.6 Componentes Standalone y `bootstrapApplication()`

En versiones antiguas de Angular era obligatorio declarar cada componente en un `NgModule` (`AppModule`). En Angular moderno todos los componentes son **Standalone** por defecto:

- Cada componente declara sus dependencias directas en `imports: [...]` (por ejemplo, `App` importa `[TaskForm, TaskFilters, TaskList]`, y `TaskForm` importa `[ReactiveFormsModule]`).
- La app arranca con una función simple en [src/main.ts](./src/main.ts): `bootstrapApplication(App, appConfig)`.
- Beneficios: menos boilerplate, árbol de dependencias explícito y mejor *tree-shaking* (código muerto eliminado al compilar).

### 5.7 Inyección de Dependencias (DI) con `inject()` y `providedIn: 'root'`

Angular incluye un sistema de **Inyección de Dependencias** para desacoplar la creación de servicios de su consumo:

- `@Injectable({ providedIn: 'root' })` en [task.service.ts](./src/app/services/task.service.ts) registra `TaskService` como un **singleton global** (una única instancia compartida por toda la aplicación, creada de forma perezosa solo si se usa).
- `inject(TaskService)` en [app.ts](./src/app/app.ts) e `inject(NonNullableFormBuilder)` en [task-form.ts](./src/app/components/task-form/task-form.ts) reemplazan la inyección clásica por parámetros del `constructor(...)`, ofreciendo inferencia de tipos directa, código más limpio y facilidad para pruebas con `TestBed.inject(...)`.

### 5.8 `ChangeDetectionStrategy.OnPush` y modo Zoneless

Todos los componentes del proyecto configuran `changeDetection: ChangeDetectionStrategy.OnPush`:

- **Estrategia `Default` (legado)**: tras cualquier evento del navegador, Angular recorría todo el árbol de componentes comparando expresiones para detectar cambios (apoyado en `zone.js`).
- **Estrategia `OnPush` + Signals (Angular 21 Zoneless)**: un componente solo se vuelve a verificar cuando cambia uno de sus `input()`, se dispara un evento en su propia plantilla o cambia un **Signal** leído en ella. Combinado con la ausencia de `zone.js` en Angular 21, el rendimiento es mayor, el bundle es más liviano y el stack de errores es más limpio.

### 5.9 Nuevo Control Flow nativo (`@if`, `@for`, `@empty`)

Angular incorporó sintaxis de control de flujo nativa en el compilador de plantillas (reemplazando `*ngIf` y `*ngFor`, que además requerían importar `CommonModule`):

- **`@if (condición; as alias)`**: renderiza condicionalmente un bloque y puede guardar el resultado en una variable local. Ejemplo en [app.html](./src/app/app.html):
  ```html
  @if (taskService.storageError(); as error) {
    <div class="alert-error" role="alert">{{ error }}</div>
  }
  ```
- **`@for (item of lista(); track item.id)`**: itera listas exigiendo siempre una clave `track`. Gracias a `track task.id`, Angular sabe exactamente qué `<li>` se agregó, movió o eliminó sin destruir los elementos intactos.
- **`@empty`**: bloque integrado de `@for` que se muestra automáticamente cuando la colección está vacía (reemplaza el `if (filteredTasks.length === 0)` de `Gestor-Tarea.html`).

### 5.10 Data Binding declarativo y protección XSS

Angular vincula el estado de TypeScript con el DOM mediante cuatro sintaxis claras:

| Sintaxis | Nombre | Uso en el proyecto |
| :--- | :--- | :--- |
| `{{ expresion }}` | **Interpolación** | `{{ task.title }}` — escapa HTML automáticamente, previniendo ataques **XSS** sin depender de recordar `textContent`. |
| `[propiedad]="expr"` | **Property Binding** | `[checked]="task.completed"`, `[editingTask]="editingTask()"` — pasa valores tipados a propiedades del DOM o inputs de componentes. |
| `[class.nombre]` / `[attr.nombre]` | **Class / Attribute Binding** | `[class.completed]="task.completed"`, `[class.active]="..."`, `[attr.data-id]="task.id"` — alterna clases CSS o atributos HTML de forma declarativa. |
| `(evento)="handler($event)"` | **Event Binding** | `(ngSubmit)="onSubmit()"`, `(click)="deleteTask.emit(task.id)"`, `(change)="..."` — escucha eventos del DOM o `output()` de hijos. |

### 5.11 Reactive Forms tipados (`NonNullableFormBuilder` y `Validators`)

En [task-form.ts](./src/app/components/task-form/task-form.ts) se emplean **Reactive Forms** estrictamente tipados:

- **`NonNullableFormBuilder`**: a diferencia del `FormBuilder` tradicional (donde `form.reset()` convierte los campos a `null`), garantiza que al resetear el formulario los controles vuelvan a su valor inicial (`title: ''`, `priority: 'media'`) manteniendo el tipo `string` y `TaskPriority`.
- **`Validators`**: reglas declarativas como `Validators.required` y `Validators.maxLength(120)` acopladas al modelo del formulario.
- **`form.getRawValue()`**: devuelve el objeto `{ title: string; priority: TaskPriority }` completamente tipado.

### 5.12 Encapsulación de estilos y `:host`

Por defecto, Angular aplica **Encapsulación Emulada (`ViewEncapsulation.Emulated`)**: añade atributos únicos a los elementos de cada componente para que los estilos de `task-list.css` no afecten a `task-form.css` ni viceversa.

- **`:host`** (usado en [app.css](./src/app/app.css)): selecciona el propio elemento anfitrión del componente (`<app-root>`).
- **[src/styles.css](./src/styles.css)**: se reserva para variables globales (`:root`), reset (`*`) y estilos compartidos entre todos los componentes.

### 5.13 Pruebas con `TestBed` y `Vitest`

Angular provee **`TestBed`** para levantar un entorno de pruebas aislado que reproduce la inyección de dependencias y el ciclo de vida real de los componentes:

- `TestBed.inject(TaskService)` permite probar el servicio y sus Signals directamente sin renderizar UI ([task.service.spec.ts](./src/app/services/task.service.spec.ts)).
- `TestBed.createComponent(App)` + `await fixture.whenStable()` renderiza el árbol completo de componentes en `jsdom` (ejecutado por **Vitest**), permitiendo simular clics, envíos de formulario y verificar el DOM resultante ([app.spec.ts](./src/app/app.spec.ts)).

---

## 6. Mejoras Concretas Introducidas en la Versión Angular

Además de migrar la arquitectura, la implementación Angular añade varias mejoras de robustez y calidad:

1. **Validación en doble capa**: `TaskForm` valida en la UI (`Validators.required`, `maxLength(120)`), y `TaskService` también rechaza títulos vacíos o con solo espacios en `createTask()` y `updateTask()`.
2. **Deserialización segura**: valida `Array.isArray(parsed)` y `typeof localStorage !== 'undefined'` para evitar fallos ante datos corruptos o ejecución fuera del navegador.
3. **Actualización selectiva del DOM**: gracias a `track task.id` y `OnPush`, cambiar un filtro o marcar una tarea no destruye ni recrea los demás elementos de la lista.
4. **Encapsulación de CSS**: cada componente controla únicamente sus estilos, evitando colisiones conforme crezca la aplicación.
5. **Testabilidad real**: al separar lógica (`TaskService`) de presentación (`TaskForm`, `TaskFilters`, `TaskList`), cada pieza se puede probar de forma aislada y en integración con `npm test`.
6. **Detalles visuales adicionales**: se añadió estado `:hover` para `.btn-secondary` y colores explícitos de fondo/texto en `input` y `select`.

---

## 7. Trade-offs: ¿Cuándo conviene cada enfoque?

| Escenario | Recomendación | Motivo |
| :--- | :--- | :--- |
| Prototipo rápido, demo educativa o herramienta personal de una sola vista | **HTML5 + Vanilla JS (`Gestor-Tarea.html`)** | Un solo archivo (~18 KB), sin dependencias ni paso de compilación, fácil de abrir y compartir al instante. |
| Aplicación empresarial o evolutiva (múltiples vistas, API REST, autenticación, equipo de desarrollo, pruebas continuas) | **Angular 21 (`CRUD-Angular`)** | Separación de responsabilidades, tipado estático, reactividad escalable con Signals, encapsulación de estilos y suite de tests automatizados. |

---

## 8. Resumen Visual de Evolución

```mermaid
flowchart LR
    A["Gestor-Tarea.html<br/>1 archivo (563 líneas)<br/>Estado global mutable<br/>DOM imperativo<br/>Sin tests"] -->|"Migración a Angular 21 LTS"| B["src/ (Modular)<br/>Models + TaskService (Signals)<br/>4 Componentes Standalone OnPush<br/>DOM declarativo (@for / @if)<br/>10 tests Vitest"]
```

> Para revisar los diagramas de secuencia paso a paso de cada flujo (carga inicial, crear, editar, completar, filtrar, eliminar y errores), consulta también [ARQUITECTURA.md](./ARQUITECTURA.md).
