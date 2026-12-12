-- Fase 5 (auditoría): arreglos de seguridad encontrados por la revisión.

-- M3 · Un coach solo ve las sesiones que el alumno hizo con SUS rutinas. Si el alumno cambia
-- de coach, el nuevo no ve el historial del anterior (el alumno sí sigue viendo el suyo).
create or replace function private.can_read_session(p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_sessions s
    where s.id = p_session
      and (s.student_id = auth.uid()
           or (private.coach_of(s.student_id) = auth.uid() and private.owns_day(s.routine_day_id)))
  )
$$;

drop policy "ver sesiones" on public.workout_sessions;
create policy "ver sesiones" on public.workout_sessions for select to authenticated
  using (student_id = auth.uid() or (private.coach_of(student_id) = auth.uid() and private.owns_day(routine_day_id)));

-- L2 · La hora de "terminada" no puede quedar en el futuro (margen de 5 min por relojes).
drop policy "cerrar mi sesión" on public.workout_sessions;
create policy "cerrar mi sesión" on public.workout_sessions for update to authenticated
  using (student_id = auth.uid())
  with check (student_id = auth.uid() and private.can_log_day(routine_day_id)
              and (completed_at is null or completed_at <= now() + interval '5 minutes'));

-- M1 · El tope de 300 MB por coach también se revisa al SUBIR, no solo al ligar el video.
drop policy "coach sube sus videos" on storage.objects;
create policy "coach sube sus videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text
              and private.is_staff() and public.my_video_usage() < 300 * 1024 * 1024);

-- L7 · Solo redeem_code (que corre como dueño) crea los códigos de grupo.
revoke execute on function private.ensure_group_codes(uuid) from authenticated;

-- Revisión adversarial · El alumno conserva su historial aunque cambie de grupo o de coach:
-- además de la rutina de su grupo actual, ve los días (y sus ejercicios) en los que entrenó.
create function private.trained_day(p_day uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workout_sessions s where s.routine_day_id = p_day and s.student_id = auth.uid())
$$;

create function private.trained_exercise(p_exercise uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_sessions s
      join public.routine_blocks b on b.routine_day_id = s.routine_day_id
      join public.routine_items i on i.block_id = b.id
     where s.student_id = auth.uid() and i.exercise_id = p_exercise
  )
$$;

revoke all on function private.trained_day(uuid), private.trained_exercise(uuid) from public, anon;
grant execute on function private.trained_day(uuid), private.trained_exercise(uuid) to authenticated;

create or replace function private.can_read_day(p_day uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.routine_days d
    where d.id = p_day
      and ((d.coach_id = auth.uid() and private.is_staff())
           or (d.coach_id = private.my_coach() and d.group_code = private.my_group()))
  ) or private.trained_day(p_day)
$$;

drop policy "ver días" on public.routine_days;
create policy "ver días" on public.routine_days for select to authenticated
  using ((coach_id = auth.uid() and private.is_staff())
         or (coach_id = private.my_coach() and group_code = private.my_group())
         or private.trained_day(id));

drop policy "ver ejercicios" on public.exercises;
create policy "ver ejercicios" on public.exercises for select to authenticated
  using ((coach_id = auth.uid() and private.is_staff()) or coach_id = private.my_coach()
         or private.trained_exercise(id));
