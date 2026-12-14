# Gestor de Tareas (Angular 21 LTS)

Aplicación CRUD de tareas desarrollada con **Angular 21 (LTS)** y persistencia en `localStorage`, creada a partir de la referencia en `samples/Gestor-Tarea.html`.

## Requisitos

- **Node.js**: `^20.19.0`, `^22.12.0` o `>=24.0.0` (en este equipo está disponible `v22.24.0` vía `nvm`).

Si usas `nvm`, activa Node 22 antes de ejecutar comandos:

```powershell
nvm use 22.24.0
```

## Comandos principales

```powershell
# Instalar dependencias
npm install

# Servidor de desarrollo (http://localhost:4200/)
npm start

# Compilación de producción
npm run build

# Ejecutar pruebas unitarias (Vitest)
npm test
```

## Estructura principal

- `src/app/models/task.model.ts`: Tipos `Task`, `TaskPriority`, `TaskFilter` y `TaskSavePayload`.
- `src/app/services/task.service.ts`: Estado reactivo con Angular Signals y persistencia en `localStorage`.
- `src/app/components/task-form/`: Formulario reactivo para crear y editar tareas.
- `src/app/components/task-filters/`: Contador de pendientes y filtros (`Todas`, `Pendientes`, `Completadas`).
- `src/app/components/task-list/`: Listado de tareas con prioridad, estado completado y acciones.
- `src/app/app.*`: Contenedor principal que coordina formulario, filtros y listado.

Para ver el detalle completo de arquitectura, diagramas y el seguimiento paso a paso desde la carga inicial hasta cada acción, consulta [ARQUITECTURA.md](./ARQUITECTURA.md).
