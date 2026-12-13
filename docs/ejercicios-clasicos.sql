-- Banco de ejercicios clásicos. Pégalo en Supabase → SQL Editor y presiona Run.
-- Cambia el correo de abajo por el del COACH que recibirá los ejercicios (debe tener rol coach o head_coach).
-- Se puede correr varias veces: no duplica ejercicios que ya tengan el mismo nombre.
with coach as (
  select p.id from public.profiles p join auth.users u on u.id = p.id
  where lower(u.email) = lower('CORREO_DEL_COACH@ejemplo.com')
), lista(name, measure) as (values
  -- Pecho
  ('Press de banca con barra', 'weight_reps'),
  ('Press de banca inclinado con barra', 'weight_reps'),
  ('Press con mancuernas plano', 'weight_reps'),
  ('Press con mancuernas inclinado', 'weight_reps'),
  ('Aperturas con mancuernas', 'weight_reps'),
  ('Cruce de poleas', 'weight_reps'),
  ('Press en máquina de pecho', 'weight_reps'),
  ('Fondos en paralelas', 'reps'),
  ('Lagartijas', 'reps'),
  -- Espalda
  ('Dominadas', 'reps'),
  ('Jalón al pecho', 'weight_reps'),
  ('Remo con barra', 'weight_reps'),
  ('Remo con mancuerna a una mano', 'weight_reps'),
  ('Remo en polea baja', 'weight_reps'),
  ('Remo en máquina', 'weight_reps'),
  ('Peso muerto', 'weight_reps'),
  ('Pullover en polea', 'weight_reps'),
  ('Hiperextensiones', 'reps'),
  -- Hombro
  ('Press militar con barra', 'weight_reps'),
  ('Press de hombro con mancuernas', 'weight_reps'),
  ('Elevaciones laterales', 'weight_reps'),
  ('Elevaciones frontales', 'weight_reps'),
  ('Pájaros (deltoide posterior)', 'weight_reps'),
  ('Face pull', 'weight_reps'),
  ('Encogimientos (trapecio)', 'weight_reps'),
  -- Brazos
  ('Curl con barra', 'weight_reps'),
  ('Curl con mancuernas', 'weight_reps'),
  ('Curl martillo', 'weight_reps'),
  ('Curl predicador', 'weight_reps'),
  ('Curl en polea', 'weight_reps'),
  ('Extensión de tríceps en polea', 'weight_reps'),
  ('Press francés', 'weight_reps'),
  ('Extensión de tríceps tras nuca', 'weight_reps'),
  ('Patada de tríceps', 'weight_reps'),
  ('Fondos en banco', 'reps'),
  -- Pierna
  ('Sentadilla con barra', 'weight_reps'),
  ('Sentadilla frontal', 'weight_reps'),
  ('Sentadilla goblet', 'weight_reps'),
  ('Sentadilla libre', 'reps'),
  ('Prensa de piernas', 'weight_reps'),
  ('Zancadas', 'weight_reps'),
  ('Sentadilla búlgara', 'weight_reps'),
  ('Peso muerto rumano', 'weight_reps'),
  ('Extensión de cuádriceps', 'weight_reps'),
  ('Curl femoral acostado', 'weight_reps'),
  ('Curl femoral sentado', 'weight_reps'),
  ('Hip thrust', 'weight_reps'),
  ('Puente de glúteo', 'reps'),
  ('Patada de glúteo en polea', 'weight_reps'),
  ('Abductores en máquina', 'weight_reps'),
  ('Aductores en máquina', 'weight_reps'),
  ('Elevación de talones de pie', 'weight_reps'),
  ('Elevación de talones sentado', 'weight_reps'),
  ('Step up al cajón', 'reps'),
  -- Abdomen
  ('Plancha', 'time'),
  ('Plancha lateral', 'time'),
  ('Crunch abdominal', 'reps'),
  ('Elevación de piernas', 'reps'),
  ('Russian twist', 'reps'),
  ('Bicicleta abdominal', 'reps'),
  ('Rueda abdominal', 'reps'),
  ('Mountain climbers', 'time'),
  ('Dead bug', 'reps'),
  -- Cardio y funcional
  ('Burpees', 'reps'),
  ('Jumping jacks', 'time'),
  ('Saltar la cuerda', 'time'),
  ('Sentadilla con salto', 'reps'),
  ('Kettlebell swing', 'weight_reps'),
  ('Box jump', 'reps'),
  ('Caminadora', 'time'),
  ('Bicicleta estática', 'time'),
  ('Remo en ergómetro', 'distance'),
  ('Correr', 'distance'),
  ('Elíptica', 'time'),
  -- De las rutinas del coach (con sus nombres)
  ('Desplante estático', 'reps'),
  ('Desplante corto', 'reps'),
  ('Joggings B', 'time'),
  ('PA salto PT', 'reps'),
  ('Cangrejo toco pie', 'reps'),
  ('Prensa abierta', 'weight_reps'),
  ('Salto escuadra', 'reps'),
  ('Silla eléctrica', 'time'),
  ('Changos', 'reps'),
  ('Abs elevo rodillas', 'reps'),
  ('Rusos', 'reps'),
  ('Bíceps pared', 'weight_reps'),
  ('Bíceps 21', 'weight_reps'),
  ('Pecho negativo polea', 'weight_reps'),
  ('Abducción frontal alternada', 'weight_reps'),
  ('Curl concentrado', 'weight_reps'),
  ('Plancha invertida', 'time'),
  ('2 desplantes + sentadilla', 'weight_reps'),
  ('Sentadilla sumo', 'weight_reps'),
  ('Pelvis una pierna', 'reps')
)
insert into public.exercises (coach_id, name, measure)
select coach.id, l.name, l.measure::public.measure
from coach, lista l
where not exists (
  select 1 from public.exercises e
  where e.coach_id = coach.id and lower(e.name) = lower(l.name)
);
