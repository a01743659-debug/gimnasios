-- Ejercicios de inicio: todo coach o head coach recibe su propia copia del banco clásico
-- (más los de las rutinas del coach) en cuanto su cuenta pasa a ser de staff.
create table private.default_exercises (
  name text primary key,
  measure public.measure not null
);

insert into private.default_exercises (name, measure) values
  ('Press de banca con barra', 'weight_reps'),
  ('Press de banca inclinado con barra', 'weight_reps'),
  ('Press con mancuernas plano', 'weight_reps'),
  ('Press con mancuernas inclinado', 'weight_reps'),
  ('Aperturas con mancuernas', 'weight_reps'),
  ('Cruce de poleas', 'weight_reps'),
  ('Press en máquina de pecho', 'weight_reps'),
  ('Fondos en paralelas', 'reps'),
  ('Lagartijas', 'reps'),
  ('Dominadas', 'reps'),
  ('Jalón al pecho', 'weight_reps'),
  ('Remo con barra', 'weight_reps'),
  ('Remo con mancuerna a una mano', 'weight_reps'),
  ('Remo en polea baja', 'weight_reps'),
  ('Remo en máquina', 'weight_reps'),
  ('Peso muerto', 'weight_reps'),
  ('Pullover en polea', 'weight_reps'),
  ('Hiperextensiones', 'reps'),
  ('Press militar con barra', 'weight_reps'),
  ('Press de hombro con mancuernas', 'weight_reps'),
  ('Elevaciones laterales', 'weight_reps'),
  ('Elevaciones frontales', 'weight_reps'),
  ('Pájaros (deltoide posterior)', 'weight_reps'),
  ('Face pull', 'weight_reps'),
  ('Encogimientos (trapecio)', 'weight_reps'),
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
  ('Plancha', 'time'),
  ('Plancha lateral', 'time'),
  ('Crunch abdominal', 'reps'),
  ('Elevación de piernas', 'reps'),
  ('Russian twist', 'reps'),
  ('Bicicleta abdominal', 'reps'),
  ('Rueda abdominal', 'reps'),
  ('Mountain climbers', 'time'),
  ('Dead bug', 'reps'),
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
  ('Pelvis una pierna', 'reps');

-- Copia los ejercicios de inicio que el coach aún no tenga (mismo nombre, sin importar mayúsculas).
create function private.give_default_exercises(p_coach uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.exercises (coach_id, name, measure)
  select p_coach, d.name, d.measure from private.default_exercises d
  where not exists (select 1 from public.exercises e where e.coach_id = p_coach and lower(e.name) = lower(d.name))
$$;
revoke all on function private.give_default_exercises(uuid) from public, anon, authenticated;

create function private.on_became_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role in ('coach', 'head_coach')
     and (tg_op = 'INSERT' or old.role not in ('coach', 'head_coach')) then
    perform private.give_default_exercises(new.id);
  end if;
  return new;
end $$;
revoke all on function private.on_became_staff() from public, anon, authenticated;

create trigger give_default_exercises
  after insert or update of role on public.profiles
  for each row execute function private.on_became_staff();

-- Los coaches que ya existen también los reciben.
select private.give_default_exercises(id) from public.profiles where role in ('coach', 'head_coach');
