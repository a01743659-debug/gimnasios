-- Temporizador por intervalos en un bloque (p. ej. calentamiento: 3 ejercicios × 15 s × 3 vueltas).
-- Sin temporizador: timer_work_sec y timer_rounds van vacíos.
alter table public.routine_blocks
  add column timer_work_sec int check (timer_work_sec between 5 and 600),
  add column timer_rest_sec int not null default 0 check (timer_rest_sec between 0 and 600),
  add column timer_rounds int check (timer_rounds between 1 and 20),
  add constraint timer_completo check ((timer_work_sec is null) = (timer_rounds is null));

grant update (timer_work_sec, timer_rest_sec, timer_rounds) on public.routine_blocks to authenticated;

-- Copiar un día también copia el temporizador de cada bloque.
create or replace function private.copy_day_unchecked(p_day uuid, p_to_day date, p_to_group public.group_code) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_new uuid;
  v_block record;
  v_new_block uuid;
begin
  insert into public.routine_days (coach_id, group_code, day, title, notes)
  select d.coach_id, p_to_group, p_to_day, d.title, d.notes from public.routine_days d where d.id = p_day
  returning id into v_new;
  for v_block in select * from public.routine_blocks b where b.routine_day_id = p_day order by b.position loop
    insert into public.routine_blocks (routine_day_id, name, position, timer_work_sec, timer_rest_sec, timer_rounds)
    values (v_new, v_block.name, v_block.position, v_block.timer_work_sec, v_block.timer_rest_sec, v_block.timer_rounds)
    returning id into v_new_block;
    insert into public.routine_items (block_id, exercise_id, position, sets, reps, duration_sec, distance_m, rest_sec, notes)
    select v_new_block, i.exercise_id, i.position, i.sets, i.reps, i.duration_sec, i.distance_m, i.rest_sec, i.notes
      from public.routine_items i where i.block_id = v_block.id and not i.archived;
  end loop;
  return v_new;
end
$$;
