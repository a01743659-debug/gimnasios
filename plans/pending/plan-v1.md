# Plan v1 — App de rutinas para coaches

Estado: auditada (Fase 5 terminada, 12-dic-2026); lista para publicar con docs/despliegue.md
Fecha: 2026-12-11

## 1. Qué es

Web para celular (instalable en la pantalla de inicio) donde **varios coaches**, organizados
en **equipos** (cada equipo con su head coach), arman
cada semana las rutinas de sus 3 grupos y sus alumnos las siguen:

- **Grupo A — clase:** van al gimnasio con el coach. Si el coach no está, siguen la sesión en el celular.
- **Grupo B — gimnasio sin supervisión:** siempre siguen la rutina en la app.
- **Grupo C — en casa:** rutinas sin aparatos de gimnasio.

Todos los alumnos de un grupo (de un mismo coach) hacen la misma rutina ese día.
Las rutinas cambian cada semana; la app no repite nada en automático.

## 2. Funciones de la versión 1

1. **Cuentas, equipos y códigos.** Registro con correo y contraseña. Roles:
   - **Administrador (tú):** crea un equipo y genera el código de su **head coach**.
   - **Head coach:** genera códigos de coach para su equipo (un uso, vencen en 7 días),
     quita accesos de coach y ve la lista de alumnos de todo su equipo.
   - **Coach:** tiene sus propios grupos A/B/C, banco de ejercicios, rutinas y alumnos.
     Tiene **un código fijo por grupo** para compartir; puede regenerarlo (el viejo deja de servir).
   - **Alumno:** escribe el código del grupo y queda unido a ese coach y grupo.
   Los equipos no ven nada unos de otros.
2. **Banco de ejercicios con video propio.** El coach registra cada ejercicio una vez:
   nombre, cómo se mide, notas y un video grabado por él desde su celular (privado).
3. **Planeador semanal.** El coach elige grupo y semana y arma lunes a viernes con
   bloques (calentamiento, principal, etc.) y ejercicios del banco con series,
   repeticiones / tiempo / distancia y descanso. Puede copiar un día o una semana anterior.
4. **Mi rutina de hoy.** El alumno ve la sesión del día de su grupo, marca cada ejercicio,
   anota (si quiere) el peso y las repeticiones de cada serie y ve su historial.
5. **Vista del coach.** Lista de sus alumnos por grupo y quién completó la sesión de hoy.
   Al tocar un alumno, ve su historial: sesiones y pesos/reps anotados (solo lectura).
   Puede cambiar a un alumno de grupo o quitarlo.

## 3. Pantallas

**Sin sesión:** Entrar · Crear cuenta · Recuperar contraseña · Unirme con código
(aparece tras crear la cuenta si todavía no tiene coach).

**Alumno (barra inferior: Hoy · Historial · Perfil)**
- **Hoy:** título del día (p. ej. "Inferior"), bloques y ejercicios con casilla.
  Botón "Empezar sesión". En fin de semana: "Día de descanso" y vista previa del lunes.
- **Ejercicio (detalle):** video, notas, objetivo (3×10, 60 s de descanso), filas por
  serie para anotar peso/reps (opcional), "Última vez: 40 kg × 10".
- **Historial:** sesiones completadas por fecha; por ejercicio, los pesos anteriores.
- **Perfil:** nombre, grupo, coach, cerrar sesión.

**Coach (barra inferior: Semana · Ejercicios · Alumnos · Perfil)**
- **Semana:** selector de grupo A/B/C y de semana (◀ semana del 14 dic ▶); 5 tarjetas
  L–V con su título y número de ejercicios. Acción: copiar semana anterior.
- **Editar día:** título del día, bloques, añadir ejercicio desde el banco (buscador),
  series/reps/tiempo/distancia/descanso/nota, ordenar, copiar de otro día.
- **Ejercicios (banco):** lista con buscador; crear/editar; subir o cambiar video;
  medidor de espacio usado.
- **Alumnos:** pestañas A/B/C; cada alumno con ✓ si completó hoy; cambiar grupo; quitar.
  Sección "Códigos de grupo": muestra el código fijo de A, B y C para copiar/compartir y
  un botón "Regenerar" por grupo.
- **Equipo (solo head coach):** coaches del equipo, "Generar código de coach", quitar acceso,
  y lista de alumnos de todo el equipo (solo lectura).
- **Perfil:** datos, cerrar sesión.

**Administrador:** pantalla simple "Equipos": crear equipo → código de head coach.

## 4. Datos (Supabase / Postgres)

Todas las tablas con seguridad por filas (RLS): cada quien solo ve lo suyo.

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| `teams` | `id`, `name`, `created_at` | Un equipo por head coach |
| `profiles` | `id` (= usuario), `full_name`, `role` (admin/head_coach/coach/student/pending), `team_id`, `coach_id`, `group_code` (A/B/C), `active`, `created_at` | Nace "pending" hasta canjear código. Quitar acceso = `active=false` |
| `staff_invites` | `code`, `team_id`, `role` (head_coach/coach), `created_by`, `expires_at`, `used_by`, `used_at`, `revoked` | Un uso, 7 días |
| `group_codes` | `coach_id`, `group_code`, `code` (único), `rotated_at` | Fijo por (coach, grupo), reutilizable; regenerar lo reemplaza |
| `exercises` | `id`, `coach_id`, `name`, `measure` (peso_reps / reps / tiempo / distancia), `notes`, `video_path`, `video_bytes`, `archived` | Banco propio de cada coach. Archivar en vez de borrar |
| `routine_days` | `id`, `coach_id`, `group_code`, `day` (fecha), `title`, `notes` | Único por (coach, grupo, fecha). La semana = agrupar por lunes |
| `routine_blocks` | `id`, `routine_day_id`, `name`, `position` | Calentamiento, principal, etc. |
| `routine_items` | `id`, `block_id`, `exercise_id`, `position`, `sets`, `reps` (texto, "8-10"), `duration_sec`, `distance_m`, `rest_sec`, `notes` | |
| `workout_sessions` | `id`, `student_id`, `routine_day_id`, `started_at`, `completed_at` | Única por (alumno, día) |
| `item_checks` | `session_id`, `routine_item_id`, `done_at` | Casillas marcadas |
| `set_logs` | `id`, `session_id`, `routine_item_id`, `set_number`, `weight_kg`, `reps`, `duration_sec`, `distance_m` | Opcional; alimenta "Última vez" e historial |

Funciones en la base: `redeem_code` (detecta si es código de equipo o de grupo), `create_team`,
`create_staff_invite`, `rotate_group_code`, `copy_day`, `copy_week`,
`today_status` (quién completó hoy).

**Videos:** bucket privado `exercise-videos/<coach_id>/<exercise_id>.mp4`. El coach solo
escribe en su carpeta; sus alumnos solo leen la de su coach (URL firmada temporal).

## 5. Tecnología y por qué

| Pieza | Elección | Por qué |
| --- | --- | --- |
| Interfaz | React + TypeScript + Vite | Rápido de construir; los tipos evitan errores |
| Estilos | Tailwind CSS | Diseño consistente sin CSS a mano |
| Instalable | vite-plugin-pwa | Se instala en la pantalla de inicio; guarda app y videos para no re-descargarlos |
| Datos, login, videos | Supabase (tu proyecto, plan gratis) | Base, cuentas y archivos en un servicio, con seguridad por filas |
| Publicación | Cloudflare Pages (gratis) | Permite uso comercial (Vercel Hobby no) |
| Pruebas | Vitest + Testing Library (interfaz), pruebas SQL contra Supabase local en Docker (seguridad), Playwright (flujos completos) | |

## 6. Límites del plan gratis (verificados 2026-12-11, revisar al publicar)

- Supabase Free: **1 GB** de archivos, **50 MB** por archivo, **5 GB/mes** de descarga
  (más 5 GB en caché), base de 500 MB. El proyecto se pausa tras 7 días sin uso.
- Ese 1 GB es **compartido por todos los coaches**. A 10 MB por video caben ~100 videos;
  a ~3 MB caben ~300.
- La descarga es el riesgo mayor: 30 alumnos viendo 6 videos nuevos de 10 MB por semana
  ≈ 7 GB/mes → se pasa. Por eso: (a) comprimir el video en el celular del coach antes de
  subirlo, (b) guardar cada video en el celular del alumno tras verlo una vez,
  (c) límite duro por video.
- Vercel Hobby es solo para uso no comercial → se publica en **Cloudflare Pages** (gratis, comercial permitido).
- Un código de grupo fijo puede filtrarse: el coach lo regenera y ve en su lista a cualquier
  alumno extraño para quitarlo.

## 7. Tareas en orden (con criterio de "terminado")

Tamaño: S = pocas horas, M = una sesión. Lo más riesgoso va primero.

### Fase A — Base y seguridad
**A1. Proyecto base (S).** Vite + React + TS + Tailwind + Vitest + Playwright; Supabase local en Docker.
- Terminado cuando: `npm test` y `npm run build` pasan; `supabase start` levanta local.
- Bloqueado por: nada.

**A2. Esquema + seguridad por filas (M).** Migración con tablas, RLS y funciones.
- Terminado cuando: pruebas SQL demuestran que (1) un alumno no ve datos de otro coach ni
  de otro grupo, (2) un alumno no puede escribir rutinas, (3) un coach no ve alumnos de
  otro coach ni un equipo ve a otro, (4) un código de staff usado/vencido/revocado y un
  código de grupo regenerado no funcionan, (5) nadie se vuelve coach o head coach sin
  código, (6) un alumno no puede cambiarse de grupo ni de rol solo, (7) un coach
  desactivado ya no puede editar.
- Verificación: `npm run test:db`.
- Bloqueado por: A1.

### Fase B — Riesgo de video (primero, porque puede cambiar el plan)
**B1. Compresión y subida (M).** Comprimir en el navegador a ~480p (máx. 60 s), subir al
bucket privado, leer con URL firmada desde una cuenta de alumno.
- Terminado cuando: un video de 30 s queda ≤ 5 MB y se reproduce; si la compresión no
  funciona en algún navegador, se sube sin comprimir con tope de 20 MB y aviso.
- Bloqueado por: A2.

### Fase C — Flujos completos (cada uno de punta a punta)
**C1. Cuentas + canje de código (M).**
- Terminado cuando: prueba Playwright: admin crea equipo → head coach canjea su código →
  genera código de coach → coach lo canjea → alumno usa el código del grupo B y ve "Grupo B".
- Bloqueado por: A2.

**C2. Banco de ejercicios (M).** Lista, crear/editar/archivar, subir video, medidor de espacio.
- Terminado cuando: crea ejercicio con video y aparece; otro coach no lo ve.
- Bloqueado por: B1, C1.

**C3. Planeador semanal (M).**
- Terminado cuando: el coach arma el lunes del grupo A y el alumno A lo ve; el alumno B no.
- Bloqueado por: C2.

**C4. Copiar día / semana (S).**
- Terminado cuando: copiar la semana pasada crea días independientes (editar la copia no cambia el original).
- Bloqueado por: C3.

**C5. Mi rutina de hoy + marcar (M).**
- Terminado cuando: el alumno marca todo y la sesión queda completada; al recargar se conservan las marcas.
- Bloqueado por: C3.

**C6. Registro de peso + historial (M).**
- Terminado cuando: anotar 40 kg × 10 hoy hace que la próxima vez muestre "Última vez: 40 kg × 10".
- Bloqueado por: C5.

**C7. Vista de alumnos del coach + regenerar código (S).**
- Terminado cuando: el ✓ aparece al completar la sesión; cambiar de grupo cambia lo que ve
  el alumno; tras regenerar, el código viejo es rechazado.
- Bloqueado por: C5.

**C9. Historial del alumno visto por el coach (S).**
- Terminado cuando: el coach abre a un alumno suyo y ve sus sesiones y pesos; no puede ver
  los de alumnos de otro coach (prueba SQL) ni modificarlos.
- Bloqueado por: C6.

**C8. Pantalla de equipo (head coach) y de administrador (S).**
- Terminado cuando: el head coach genera y revoca códigos de coach, desactiva a un coach y ve
  los alumnos de su equipo; el administrador crea equipos.
- Bloqueado por: C1.

### Fase D — Instalable
**D1. PWA (S).** Ícono, instalar en inicio, rutina de hoy visible sin red (solo lectura),
videos guardados en el celular tras verlos.
- Terminado cuando: Lighthouse la marca instalable; en modo avión se ve la rutina ya cargada.
- Bloqueado por: C5.

### Fase E — Auditoría y entrega
**E1.** Revisión de calidad, seguridad y "intentar romperla". **E2.** Guía para publicar en tu
Supabase y en el hosting elegido, e instrucciones para cambiar el entorno de esta sesión.

## 8. Registro de decisiones

| # | Decisión | Elegido | Por qué |
| --- | --- | --- | --- |
| D1 | Dónde publicar | Cloudflare Pages | Gratis y permite uso comercial |
| D2 | Quién crea coaches | Admin → head coach → coaches | Lo pediste; nadie se hace coach sin código |
| D3 | Código de alumno | Uno fijo por grupo, regenerable | Más cómodo; si se filtra, se regenera |
| D4 | Videos | Comprimir en el celular a ~480p, máx. 60 s | Caben ~300 videos en 1 GB y se gasta menos descarga |
| D10 | Equipos | Varios equipos aislados, cada coach con sus alumnos | Lo pediste; preparado para otros gimnasios |
| D11 | Pesos de alumnos | El coach ve (solo lectura) el historial de sus propios alumnos | Lo pediste |
| D5 | Rutinas por fecha real, no "semana 1–4" | Fecha | El patrón 1–4 es guía del coach; la app no lo automatiza |
| D6 | Borrar ejercicios | Archivar | No romper el historial de los alumnos |
| D7 | Unidades | kg | Uso en México |
| D8 | Días | Lunes a viernes | Sábado/domingo = descanso |
| D9 | Sin red | Solo lectura | Guardar marcas sin red agrega mucha complejidad; v2 |

## 9. Siempre / Nunca

- **Siempre:** seguridad por filas en cada tabla; cada coach separado de los demás;
  videos privados; pruebas antes de dar algo por terminado; todo en plan gratis.
- **Nunca (v1):** pagos, chat, notificaciones, rutinas individuales, gráficas, app en
  tiendas, links de YouTube, rutinas automáticas.

## 10. Lo que todavía no está definido

- Fase 3 (diseño): nombre de la app e ícono.
- E2: tus llaves de Supabase y el cambio de entorno (al final, como pediste).

## 11. Progreso

| Paso | Estado |
| --- | --- |
| A1–A2 | hecho (46 pruebas de seguridad en base local) |
| B1 | hecho (probado en iPhone del usuario) |
| C1–C9 | hecho (92 pruebas unitarias + 6 recorridos de punta a punta) |
| D1 | hecho (instalable, rutina y videos sin señal) |
| E1 | hecho (calidad, seguridad e "intentar romperla"; ver sección 12) |
| E2 | hecho (docs/despliegue.md, respaldo semanal en .github/workflows/respaldo.yml) |

## 12. Auditoría (Fase 5, 12-dic-2026)

Corregido (cada uno con una prueba que fallaba antes y pasa después):

| Hallazgo | Arreglo |
| --- | --- |
| Al cambiar a un alumno de grupo (o de coach) dejaba de ver su propio historial | El alumno siempre ve los días y ejercicios en los que entrenó |
| Un coach nuevo veía el historial del alumno con su coach anterior | El coach solo ve sesiones hechas con sus propias rutinas |
| El tope de 300 MB por coach solo se revisaba al ligar el video, no al subirlo | También se revisa al subir |
| "Cerrar sesión" sin señal no cerraba la sesión (celular compartido) | Se cierra en el aparato aunque no haya señal; paso 7 del recorrido "instalable" |
| La sesión cerrada por otra vía dejaba datos en el celular | Se borran al recibir el aviso de sesión cerrada |
| Un dato rechazado por el servidor se mostraba como "Sin conexión" para siempre | Se distingue "sin señal" de "rechazado", con el motivo |
| Pesos inválidos (negativos, 1500 kg, "abc") se descartaban sin avisar | Aviso en la misma serie; no se guarda hasta corregirlo |
| En el editor del día, un cambio fallido quedaba oculto si el siguiente sí se guardaba | Mismo guardado que la rutina del alumno |
| Errores técnicos de la base aparecían en pantalla | Mensajes en español entendibles |
| Un nombre o enlace largo sin espacios ensanchaba la pantalla del celular | Todo cabe en 320 px |
| La hora de "terminada" podía quedar en el futuro; una función interna era llamable | Cerrados en la base |
| D14: reps prellenadas con el objetivo | Hecho |

Pendiente para v2 (anotado, no bloquea la v1):

- Guardar en el celular los pesos escritos sin señal para que sobrevivan si se cierra la app (hoy se avisa antes de cerrar la pestaña, pero un celular puede cerrar la app sin avisar).
- Abrir la app sin señal tarda 4–10 s en mostrar la rutina guardada.
- Dos pestañas abiertas en la misma sesión pueden pisarse una serie.
- CAPTCHA en el registro (Turnstile) contra creación masiva de cuentas para adivinar códigos.
- Respaldo de los videos (hoy solo se respalda la base).
- Avisar cuando un alumno tiene más de 60 sesiones (el historial muestra las 60 más recientes).
- Limpiar intentos de canje viejos; cambiar los cuadros de texto del navegador del editor por ventanas propias.
- Partir Exercises.tsx y DayEditor.tsx (unas 210 líneas cada uno) en piezas más chicas.

## Revisión 1 (2026-12-11) — tras la revisión adversarial

Revisiones: [review-verificador.md](review-verificador.md) y [review-contrarian.md](review-contrarian.md)
(dos familias de modelo, solo lectura). Brief: [review-brief.md](review-brief.md).

### Fallas que encontraron (y el moderador verificó)
1. **Correo:** el SMTP por defecto de Supabase solo envía a miembros de la organización, 2/h
   (VERIFICADO, docs Supabase). Registro y recuperación de contraseña estaban rotos.
2. **Autopromoción:** con un UPDATE "propio" en `profiles`, un alumno podía hacerse coach.
3. **"Hoy" en UTC:** a las 19:00 en CDMX ya es mañana en UTC → rutina equivocada.
4. **Borrado en cascada:** quitar un ejercicio de un día ya hecho borraba el historial.
5. **Quitar alumno** no servía con un código de grupo fijo (volvía a entrar).
6. **Caché de video:** la URL firmada cambia cada vez → el ahorro de descarga no ocurría.
7. **Compresión de video** no se puede verificar sin teléfonos reales; era el paso más riesgoso y estaba después de A2.
8. **Pausa a los 7 días y sin respaldos** en el plan gratis.
9. **Escrituras fallidas en silencio** con mala señal en el gimnasio.

### Decisiones del usuario
| # | Pregunta | Respuesta |
| --- | --- | --- |
| D12 | Correo | Brevo (gratis) como SMTP para "recuperar contraseña"; sin confirmación de correo al registrarse |
| D13 | Prueba de video | El usuario prueba en iPhone y Android reales con una página de prueba; si falla, subir sin comprimir con tope 15 MB / 30 s |
| D14 | Pesos | Por serie: "Press de pecho 3×4 → Serie 1 __ kg · Serie 2 __ kg · Serie 3 __ kg" (reps prellenadas con el objetivo, editables) |
| D15 | Planeador | Computadora primero (también funciona en celular); alumno en celular |
| D16 | Respaldos | Repo privado en GitHub + tarea semanal: `pg_dump` y ping que evita la pausa |
| — | Multi-equipo / head coach | Se mantiene (lo pidió el usuario dos veces); el contrarian sugería recortarlo — anotado |

### Puntos técnicos fijados (L)
| # | Fijado |
| --- | --- |
| L1 | Columnas `role/team_id/coach_id/group_code/active` de `profiles` solo cambian por funciones; el usuario solo puede editar `full_name`. El trigger de alta crea siempre `pending` (nunca lee rol de metadatos). |
| L2 | Funciones auxiliares en esquema `private`; toda función SECURITY DEFINER con `search_path=''`, `REVOKE EXECUTE` de `public/anon` y validación de `auth.uid()`, rol, `active` y equipo dentro. |
| L3 | `teams.timezone` (por defecto `America/Mexico_City`); "hoy" se calcula en la base con esa zona. |
| L4 | Canje: solo usuarios `pending`; atómico; prefijo `E-` (staff) / `G-` (grupo); ≥8 caracteres sin O/0/I/1; máximo 5 intentos fallidos por hora por usuario. |
| L5 | Alumno quitado = bloqueado con ese coach hasta que lo readmita. Coach desactivado → sus alumnos pasan a `pending` con mensaje. Las políticas leen `active` en la base (no del token). |
| L6 | Inserciones del alumno validan: día de su coach y grupo, fecha ≤ hoy, ítem pertenece al día. |
| L7 | Ítems de rutina con registros no se borran: se archivan (FK RESTRICT). `copy_week` rechaza destino con contenido. |
| L8 | Video: tamaño leído de `storage.objects`, ruta versionada `<id>-<n>`, bucket con `file_size_limit` y tipos permitidos, tope 300 MB por coach. Video **opcional** por ejercicio. |
| L9 | Caché de videos con clave sin el token y soporte de peticiones Range; si iOS la borra, se vuelve a descargar. |
| L10 | Cada marca/peso muestra "guardado ✓" o "sin conexión — reintentar"; reintento automático al volver la señal. |
| L11 | Primer administrador: comando SQL documentado en la guía. |
| L12 | Pruebas de seguridad con tokens reales en Supabase local (incluye storage). E1 corre el linter de Supabase. |
| L13 | Aviso al registrarse: "tu coach puede ver tu historial de entrenamiento"; opción de borrar cuenta (Perfil). |
| L14 | Guía de despliegue incluye Site URL / Redirect URLs y `_redirects` para Cloudflare Pages. |
| L15 | Esquema permite cualquier fecha; la interfaz muestra lunes a viernes (fin de semana = descanso). |

### Orden revisado
1. **B0** Página de prueba de compresión de video (sin base de datos) → el usuario la prueba en sus teléfonos. *Corre en paralelo.*
2. **A1** Proyecto base · **A2** Esquema + seguridad (con L1–L8, L12 y la prueba de C9).
3. **C1** Cuentas + canje · **C8** Equipo y admin.
4. **C2** Banco de ejercicios (video opcional; usa el resultado de B0).
5. **C3** Planeador (computadora primero) · **C4** Copiar día/semana.
6. **C5** Mi rutina de hoy (con L10) · **C6** Pesos por serie + historial · **C7** Alumnos del coach · **C9** Historial visto por el coach.
7. **D1** PWA instalable (con L9).
8. **E1** Auditoría · **E2** Entrega: Supabase, Brevo, Cloudflare Pages, GitHub + respaldo semanal, cambio de entorno.
