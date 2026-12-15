# Lillo Life

Lillo Life organiza misiones diarias y semanales, registra sus etapas y asigna XP por cada etapa completada.

## Desarrollo local

```sh
npm ci
npm run dev
```

Para revisar la compilación de producción y la PWA en localhost:

```sh
npm run build
npm run preview
```

En Android, Chrome puede instalar la compilación de producción desde una dirección HTTPS. Después de la primera visita en línea, el service worker permite volver a abrir la app sin conexión. Los datos quedan en el almacenamiento del navegador para ese origen.

## Planes y progreso

- Las semanas empiezan el lunes según la fecha local. Una misión diaria tiene progreso independiente por día, y una semanal comparte su progreso durante toda la semana.
- Las misiones programadas se repiten en los días elegidos y tienen progreso por fecha. Entregan todo su XP al completar la última etapa. Desmarcar una etapa revierte el premio de esa fecha.
- En las misiones diarias y semanales, cada etapa entrega una parte del XP y desmarcarla revierte su parte. Cada 250 XP acumulas un nivel.
- Las semanas sin plan propio heredan el último plan disponible. Registrar progreso fija el plan de esa semana. Duplicar una semana crea un plan independiente para la siguiente, sin copiar progreso. La aplicación protege los planes y registros que ya existen en el destino.
- Reiniciar una semana elimina sus etapas registradas y su XP. Eliminar una misión del plan conserva el historial de las etapas registradas.

## Almacenamiento y futura sincronización

`src/domain.ts` define los planes, etapas y registros de actividad con identificadores independientes y un formato versionado. `src/repository.ts` define el contrato asíncrono `ProgressRepository` y su implementación con `localStorage`. La integración con Supabase puede implementar ese contrato. La autenticación, los permisos por usuario y la resolución de cambios entre dispositivos quedan para esa integración.

## Planificación

- En **Weekly → Editar semana**, elige un día para editar la plantilla recurrente. Elige **Plantilla recurrente** para cambiar las próximas semanas o **Semana específica** para editar solo la semana que selecciones. Las copias guardadas se administran en el mismo editor. Cada fecha tiene su propio progreso: al registrar una etapa, se guarda una copia de la definición usada en esa fecha.
- Las tareas con fecha se pueden reprogramar individualmente. La opción «Cada semana» crea una ocurrencia por semana desde la fecha inicial. El XP se registra al completar la tarea, con las subtareas como requisito si existen.
- Academy permite organizar programas por meses, módulos, unidades y semanas. Una sesión se mueve cambiando su fecha o su ubicación. Al completarla quedan registrados sus minutos, XP y fecha en History.
- Calendario combina las tres fuentes. El menú **Datos** exporta un respaldo JSON y valida el archivo antes de solicitar confirmación para restaurarlo.
- El esquema mantiene los registros y planes anteriores bajo la misma clave de LocalStorage. Las revisiones de rutina, excepciones, tareas, nodos educativos y registros de finalización tienen estructuras independientes para una futura integración con Supabase.

## Contenido inicial

Puedes configurar hábitos diarios con registros por fecha, objetivos semanales flexibles y actividades en días concretos. El XP de un hábito marcado se conserva al avanzar la semana y al reiniciar la rutina. Una actividad opcional sigue disponible aunque no se marque.

Academy incluye el programa de Desarrollo de Software, IA y Emprendimiento con 6 meses y 26 unidades. La primera unidad se programa desde el lunes en curso si la instalación ocurre ese día, o desde el próximo lunes. Cada unidad parte con 45 minutos el lunes, 45 el jueves y 150 el domingo. Completar sesiones registra tiempo de estudio. La aprobación requiere los ejercicios, el trabajo práctico y la evaluación de la unidad.

Puedes crear o restaurar tu propio plan de conducción desde Academy y organizar sus actividades en el calendario.

La carga inicial conserva los datos existentes y registra qué contenido se importó para evitar duplicados al recargar o volver a abrir la app.

Los bloques de programación y conducción del editor semanal ajustan el horario que se muestra en el calendario. Las sesiones, la asistencia y los ejercicios se siguen registrando en Academy. Las sesiones recurrentes de programación que se crean desde el editor se añaden al programa «Práctica adicional de programación».

## Supabase y Vercel

La aplicación mantiene su almacenamiento local. Con un proyecto Supabase configurado, **Datos** permite guardar copias manuales y restaurarlas después de confirmar. Cada copia es un registro independiente.

1. Aplica la migración de `supabase/migrations` en el proyecto dedicado de Lillo Life. La tabla permite que un usuario autenticado agregue sus propias copias y lea las suyas. El cliente carece de permisos de actualización y borrado.
2. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en `.env.local` y en el entorno **Preview** de Vercel. Usa la URL HTTPS del proyecto y su clave publicable. No uses la contraseña de la base de datos ni credenciales de servicio en Vite.
3. Provisiona la cuenta de prueba en Supabase Auth y añade local y la URL exacta de la vista previa a sus URL de redirección permitidas. El inicio de sesión por correo requiere una cuenta existente y abrir el enlace en el mismo navegador que lo solicitó.
4. Comprueba primero `npm run build` y `npm run preview`. Configura una vista previa de Vercel sin importar mediante una acción que despliegue la rama de producción. La configuración de compilación usa Vite y `dist`. Reserva el despliegue de producción para después de la revisión.

**Datos → Importar rutina personal** agrega una rutina y su agenda de conducción al almacenamiento del navegador. La importación conserva los registros previos y las copias se pueden restaurar desde el editor.

## Lillo Life 2.0

Los registros diarios de hábitos, los horarios configurados y el libro de XP se añaden al respaldo JSON existente como campos opcionales. Los respaldos anteriores siguen siendo válidos. El modo pareja usa cuentas de Supabase Auth y guarda sus datos en un esquema privado. La función `lillo_partner` autoriza cada operación con la sesión activa y solo devuelve las misiones y notificaciones del usuario. El historial de pareja tiene su propia exportación.

### Despliegue

1. En el proyecto Supabase de Lillo Life, aplica las migraciones de `supabase/migrations` que falten, en orden. Prueba la migración social en un entorno de prueba antes de producción.
2. Configura Supabase Auth para el acceso por correo y autoriza las URL de la app. Añade a Vercel `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Usa únicamente la clave publicable.
3. Prepara la copia pública del código y conserva los datos y las plantillas personales en respaldos privados. Ejecuta `npm ci` y `npm run build`. Vercel usa el preset Vite y el directorio `dist`.
4. Prueba primero un despliegue de vista previa. Comprueba la apertura de sesión, el flujo de invitación con dos cuentas y el aislamiento de los datos con una tercera. Después promueve la versión verificada.
