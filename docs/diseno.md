# Diseño v1 (Fase 3)

Lienzo con las pantallas: https://claude.ai/artifact/3dci8eJidsW3CNYMbKcxEZ

## Idea central
"Tu coach arma la semana; tú sigues la rutina de hoy desde el celular."

## Pantallas y su único trabajo
| Pantalla | Quién | Trabajo | Siguiente paso |
| --- | --- | --- | --- |
| Hoy | Alumno | Seguir la sesión del día y marcar cada ejercicio | Abrir ejercicio · Terminar sesión |
| Ejercicio | Alumno | Ver video/indicaciones y anotar peso por serie | "Hecho · siguiente" |
| Unirme con código | Alumno nuevo | Unirse a coach + grupo | Hoy |
| Historial | Alumno | Ver sesiones y pesos anteriores | Detalle de sesión |
| Semana (planeador) | Coach | Ver/armar L–V de un grupo | Editar día · Copiar semana |
| Editar día | Coach | Armar bloques con ejercicios del banco | Listo → Semana |
| Alumnos | Coach | Quién entrenó hoy, códigos de grupo, historial | Ver historial · Más |
| Equipo | Head coach | Códigos de coach, quitar accesos | — |

Navegación: alumno con barra inferior (Hoy · Historial · Perfil); coach con menú lateral
(Semana · Ejercicios · Alumnos · Equipo · Perfil) que se apila en celular.

## Vocabulario fijo
Rutina de hoy · sesión · bloque · ejercicio · serie · banco de ejercicios · grupo A (Clase) /
B (Gimnasio) / C (En casa) · código de grupo · head coach.

## Guía visual
- Tipos: Space Grotesk (títulos), Inter (texto); texto base ≥ 15 px, mínimo 12 px en etiquetas.
- Colores: fondo #F6F7F9, superficie #FFFFFF, texto #0F172A, secundario #475569, borde #E2E8F0.
  Acción principal #C2410C (texto blanco, 5.2:1).
- Grupos (siempre con texto): A azul #1E40AF/#DBEAFE, B naranja #9A3412/#FFEDD5, C morado #5B21B6/#EDE9FE.
- Estados (pastilla suave + texto): éxito verde #166534/#DCFCE7, parcial ámbar #92400E/#FEF3C7,
  error rojo #991B1B/#FEE2E2, neutro gris #475569/#F1F5F9.
- Botones táctiles ≥ 44 px; radio 10–16 px; espaciado en múltiplos de 4.
- Estados de pantalla obligatorios: cargando (esqueleto), vacío (explica y da siguiente paso),
  error (mensaje + Reintentar, nunca pantalla vacía), sin conexión (aviso + "pendiente de guardar").
- Borrar/quitar siempre pide confirmación con botón rojo.
- Modo oscuro: fuera de v1.
