-- Al quitar a un alumno, el coach deja de poder leer su perfil. Guardamos su nombre en el
-- bloqueo para que el coach sepa a quién puede readmitir (pantalla Alumnos, C7).
alter table public.coach_blocks add column student_name text not null default '';

create or replace function public.remove_student(p_student uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare v_name text;
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  update public.profiles s
     set role = 'pending', coach_id = null, group_code = null, team_id = null, pending_reason = 'removed'
   where s.id = p_student and s.coach_id = auth.uid() and s.role = 'student'
  returning s.full_name into v_name;
  if not found then raise exception 'Alumno no encontrado'; end if;
  insert into public.coach_blocks (coach_id, student_id, student_name) values (auth.uid(), p_student, coalesce(v_name, ''))
  on conflict (coach_id, student_id) do update set student_name = excluded.student_name;
end
$$;
