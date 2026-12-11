-- Esquema inicial de la app de rutinas (plan v1, Revisión 1).
-- Reglas de seguridad: ver plans/pending/plan-v1.md, tabla L.
--  * Cada tabla tiene seguridad por filas (RLS).
--  * Las columnas sensibles (rol, coach, grupo, equipo, activo, video) solo cambian por funciones.
--  * Toda función SECURITY DEFINER fija search_path = '' y valida quién llama.

create schema if not exists private;
grant usage on schema private to authenticated;

-- ───────────────────────── Tipos ─────────────────────────
create type public.app_role as enum ('admin', 'head_coach', 'coach', 'student', 'pending');
create type public.group_code as enum ('A', 'B', 'C');
create type public.measure as enum ('weight_reps', 'reps', 'time', 'distance');

-- ───────────────────────── Tablas ─────────────────────────
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  timezone text not null default 'America/Mexico_City',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  role public.app_role not null default 'pending',
  team_id uuid references public.teams (id),
  coach_id uuid references public.profiles (id) on delete set null,
  group_code public.group_code,
  active boolean not null default true,
  pending_reason text check (pending_reason in ('removed', 'coach_inactive')),
  created_at timestamptz not null default now(),
  constraint student_has_place check (role <> 'student' or (coach_id is not null and group_code is not null and team_id is not null)),
  constraint staff_has_team check (role not in ('coach', 'head_coach') or team_id is not null),
  constraint pending_is_empty check (role <> 'pending' or (coach_id is null and group_code is null))
);
create index profiles_coach_idx on public.profiles (coach_id);
create index profiles_team_idx on public.profiles (team_id);

create table public.staff_invites (
  code text primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  role public.app_role not null check (role in ('head_coach', 'coach')),
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index staff_invites_team_idx on public.staff_invites (team_id);

create table public.group_codes (
  coach_id uuid not null references public.profiles (id) on delete cascade,
  group_code public.group_code not null,
  code text not null unique,
  rotated_at timestamptz not null default now(),
  primary key (coach_id, group_code)
);

-- Alumnos que un coach quitó: no pueden volver con su código hasta que los readmita (L5).
create table public.coach_blocks (
  coach_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (coach_id, student_id)
);

-- Intentos fallidos de canje, para frenar a quien adivine códigos (L4). No expuesta.
create table private.redeem_attempts (
  user_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index redeem_attempts_user_idx on private.redeem_attempts (user_id, attempted_at);

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  measure public.measure not null default 'weight_reps',
  notes text not null default '' check (char_length(notes) <= 1000),
  video_path text,
  video_bytes bigint,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index exercises_coach_idx on public.exercises (coach_id);

create table public.routine_days (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null default auth.uid() references public.profiles (id),
  group_code public.group_code not null,
  day date not null,
  title text not null default '' check (char_length(title) <= 60),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  unique (coach_id, group_code, day)
);

create table public.routine_blocks (
  id uuid primary key default gen_random_uuid(),
  routine_day_id uuid not null references public.routine_days (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  position int not null default 0
);
create index routine_blocks_day_idx on public.routine_blocks (routine_day_id);

create table public.routine_items (
  id uuid primary key default gen_random_uuid(),
  block_id uuid not null references public.routine_blocks (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id),
  position int not null default 0,
  sets int check (sets between 1 and 20),
  reps text not null default '' check (char_length(reps) <= 20),
  duration_sec int check (duration_sec between 1 and 7200),
  distance_m int check (distance_m between 1 and 100000),
  rest_sec int check (rest_sec between 0 and 1800),
  notes text not null default '' check (char_length(notes) <= 200),
  archived boolean not null default false
);
create index routine_items_block_idx on public.routine_items (block_id);
create index routine_items_exercise_idx on public.routine_items (exercise_id);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  routine_day_id uuid not null references public.routine_days (id),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (student_id, routine_day_id)
);
create index workout_sessions_day_idx on public.workout_sessions (routine_day_id);

create table public.item_checks (
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  routine_item_id uuid not null references public.routine_items (id) on delete restrict,
  done_at timestamptz not null default now(),
  primary key (session_id, routine_item_id)
);
create index item_checks_item_idx on public.item_checks (routine_item_id);

create table public.set_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  routine_item_id uuid not null references public.routine_items (id) on delete restrict,
  set_number int not null check (set_number between 1 and 20),
  weight_kg numeric(6, 2) check (weight_kg between 0 and 1000),
  reps int check (reps between 0 and 1000),
  duration_sec int check (duration_sec between 0 and 7200),
  distance_m int check (distance_m between 0 and 100000),
  logged_at timestamptz not null default now(),
  unique (session_id, routine_item_id, set_number)
);
create index set_logs_item_idx on public.set_logs (routine_item_id);

-- ───────────────────────── Funciones auxiliares (privadas) ─────────────────────────
-- Leen el perfil de quien llama sin pasar por RLS (evita recursión) y solo si está activo.
create function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.active
$$;

create function private.my_team() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.team_id from public.profiles p where p.id = auth.uid() and p.active
$$;

create function private.my_coach() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.coach_id from public.profiles p where p.id = auth.uid() and p.active and p.role = 'student'
$$;

create function private.my_group() returns public.group_code
language sql stable security definer set search_path = '' as $$
  select p.group_code from public.profiles p where p.id = auth.uid() and p.active and p.role = 'student'
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('coach', 'head_coach'), false)
$$;

create function private.coach_of(p_student uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.coach_id from public.profiles p where p.id = p_student
$$;

-- "Hoy" según la zona horaria del equipo (L3).
create function private.today_for_team(p_team uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select t.timezone from public.teams t where t.id = p_team), 'America/Mexico_City'))::date
$$;

create function private.can_read_day(p_day uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.routine_days d
    where d.id = p_day
      and ((d.coach_id = auth.uid() and private.is_staff())
           or (d.coach_id = private.my_coach() and d.group_code = private.my_group()))
  )
$$;

create function private.owns_day(p_day uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_staff() and exists (select 1 from public.routine_days d where d.id = p_day and d.coach_id = auth.uid())
$$;

create function private.block_day(p_block uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select b.routine_day_id from public.routine_blocks b where b.id = p_block
$$;

create function private.item_day(p_item uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select b.routine_day_id from public.routine_items i join public.routine_blocks b on b.id = i.block_id where i.id = p_item
$$;

-- Un alumno solo registra días de su coach y grupo, y nunca días futuros (L6).
create function private.can_log_day(p_day uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.routine_days d
    where d.id = p_day
      and d.coach_id = private.my_coach()
      and d.group_code = private.my_group()
      and d.day <= private.today_for_team(private.my_team())
  )
$$;

create function private.session_owner_day(p_session uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.routine_day_id from public.workout_sessions s where s.id = p_session and s.student_id = auth.uid()
$$;

create function private.can_log_item(p_session uuid, p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.can_log_day(private.session_owner_day(p_session))
                  and private.item_day(p_item) = private.session_owner_day(p_session), false)
$$;

create function private.can_read_session(p_session uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_sessions s
    where s.id = p_session
      and (s.student_id = auth.uid() or (private.is_staff() and private.coach_of(s.student_id) = auth.uid()))
  )
$$;

create function private.gen_code(p_prefix text) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 símbolos, sin O/0/I/1
  b bytea := extensions.gen_random_bytes(8);
  s text := '';
begin
  for i in 0..7 loop
    s := s || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    if i = 3 then s := s || '-'; end if;
  end loop;
  return p_prefix || '-' || s;
end
$$;

create function private.ensure_group_codes(p_coach uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into public.group_codes (coach_id, group_code, code)
  select p_coach, g, private.gen_code('G') from unnest(enum_range(null::public.group_code)) g
  on conflict (coach_id, group_code) do nothing;
end
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Al registrarse: perfil "pending" siempre. Nunca se lee el rol de los metadatos (L1).
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80));
  return new;
end
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ───────────────────────── Permisos por columna ─────────────────────────
revoke all on all tables in schema public from anon, authenticated;

grant select on public.teams, public.profiles, public.staff_invites, public.group_codes, public.coach_blocks to authenticated;
grant update (full_name) on public.profiles to authenticated;

grant select on public.exercises to authenticated;
grant insert (name, measure, notes) on public.exercises to authenticated;
grant update (name, measure, notes, archived) on public.exercises to authenticated;

grant select, delete on public.routine_days to authenticated;
grant insert (group_code, day, title, notes) on public.routine_days to authenticated;
grant update (title, notes) on public.routine_days to authenticated;

grant select, delete on public.routine_blocks to authenticated;
grant insert (routine_day_id, name, position) on public.routine_blocks to authenticated;
grant update (name, position) on public.routine_blocks to authenticated;

grant select, delete on public.routine_items to authenticated;
grant insert (block_id, exercise_id, position, sets, reps, duration_sec, distance_m, rest_sec, notes) on public.routine_items to authenticated;
grant update (position, sets, reps, duration_sec, distance_m, rest_sec, notes, archived) on public.routine_items to authenticated;

grant select on public.workout_sessions to authenticated;
grant insert (routine_day_id) on public.workout_sessions to authenticated;
grant update (completed_at) on public.workout_sessions to authenticated;

grant select, delete on public.item_checks to authenticated;
grant insert (session_id, routine_item_id) on public.item_checks to authenticated;

grant select, delete on public.set_logs to authenticated;
grant insert (session_id, routine_item_id, set_number, weight_kg, reps, duration_sec, distance_m) on public.set_logs to authenticated;
grant update (session_id, routine_item_id, set_number, weight_kg, reps, duration_sec, distance_m) on public.set_logs to authenticated;

-- ───────────────────────── Seguridad por filas ─────────────────────────
alter table public.teams enable row level security;
alter table public.profiles enable row level security;
alter table public.staff_invites enable row level security;
alter table public.group_codes enable row level security;
alter table public.coach_blocks enable row level security;
alter table public.exercises enable row level security;
alter table public.routine_days enable row level security;
alter table public.routine_blocks enable row level security;
alter table public.routine_items enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.item_checks enable row level security;
alter table public.set_logs enable row level security;
alter table private.redeem_attempts enable row level security;

create policy "ver mi equipo" on public.teams for select to authenticated
  using (id = private.my_team() or private.my_role() = 'admin');

create policy "ver perfiles permitidos" on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or (coach_id = auth.uid() and private.is_staff())
    or (private.my_role() = 'head_coach' and team_id = private.my_team())
    or id = private.my_coach()
    or private.my_role() = 'admin'
  );
create policy "editar mi nombre" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "ver invitaciones de mi equipo" on public.staff_invites for select to authenticated
  using ((private.my_role() = 'head_coach' and team_id = private.my_team()) or private.my_role() = 'admin');

create policy "ver mis códigos de grupo" on public.group_codes for select to authenticated
  using (coach_id = auth.uid() and private.is_staff());

create policy "ver mis bloqueos" on public.coach_blocks for select to authenticated
  using (coach_id = auth.uid());

create policy "ver ejercicios" on public.exercises for select to authenticated
  using ((coach_id = auth.uid() and private.is_staff()) or coach_id = private.my_coach());
create policy "crear ejercicios" on public.exercises for insert to authenticated
  with check (coach_id = auth.uid() and private.is_staff());
create policy "editar ejercicios" on public.exercises for update to authenticated
  using (coach_id = auth.uid() and private.is_staff()) with check (coach_id = auth.uid());

-- Condición escrita sobre las columnas (no con can_read_day): una función no ve la fila
-- que se está insertando, y el RETURNING de un insert fallaría.
create policy "ver días" on public.routine_days for select to authenticated
  using ((coach_id = auth.uid() and private.is_staff())
         or (coach_id = private.my_coach() and group_code = private.my_group()));
create policy "crear días" on public.routine_days for insert to authenticated
  with check (coach_id = auth.uid() and private.is_staff());
create policy "editar días" on public.routine_days for update to authenticated
  using (private.owns_day(id)) with check (coach_id = auth.uid());
create policy "borrar días" on public.routine_days for delete to authenticated
  using (private.owns_day(id));

create policy "ver bloques" on public.routine_blocks for select to authenticated
  using (private.can_read_day(routine_day_id));
create policy "crear bloques" on public.routine_blocks for insert to authenticated
  with check (private.owns_day(routine_day_id));
create policy "editar bloques" on public.routine_blocks for update to authenticated
  using (private.owns_day(routine_day_id));
create policy "borrar bloques" on public.routine_blocks for delete to authenticated
  using (private.owns_day(routine_day_id));

create policy "ver ítems" on public.routine_items for select to authenticated
  using (private.can_read_day(private.block_day(block_id)));
create policy "crear ítems" on public.routine_items for insert to authenticated
  with check (
    private.owns_day(private.block_day(block_id))
    and exists (select 1 from public.exercises e where e.id = exercise_id and e.coach_id = auth.uid())
  );
create policy "editar ítems" on public.routine_items for update to authenticated
  using (private.owns_day(private.block_day(block_id)));
create policy "borrar ítems" on public.routine_items for delete to authenticated
  using (private.owns_day(private.block_day(block_id)));

create policy "ver sesiones" on public.workout_sessions for select to authenticated
  using (student_id = auth.uid() or (private.is_staff() and private.coach_of(student_id) = auth.uid()));
create policy "crear mi sesión" on public.workout_sessions for insert to authenticated
  with check (student_id = auth.uid() and private.can_log_day(routine_day_id));
create policy "cerrar mi sesión" on public.workout_sessions for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid() and private.can_log_day(routine_day_id));

create policy "ver marcas" on public.item_checks for select to authenticated
  using (private.can_read_session(session_id));
create policy "marcar" on public.item_checks for insert to authenticated
  with check (private.can_log_item(session_id, routine_item_id));
create policy "desmarcar" on public.item_checks for delete to authenticated
  using (private.can_log_item(session_id, routine_item_id));

create policy "ver pesos" on public.set_logs for select to authenticated
  using (private.can_read_session(session_id));
create policy "anotar pesos" on public.set_logs for insert to authenticated
  with check (private.can_log_item(session_id, routine_item_id));
create policy "corregir pesos" on public.set_logs for update to authenticated
  using (private.can_log_item(session_id, routine_item_id))
  with check (private.can_log_item(session_id, routine_item_id));
create policy "borrar pesos" on public.set_logs for delete to authenticated
  using (private.can_log_item(session_id, routine_item_id));

-- ───────────────────────── Funciones públicas (RPC) ─────────────────────────
create function public.team_today() returns date
language sql stable security definer set search_path = '' as $$
  select private.today_for_team(private.my_team())
$$;

-- Canje de códigos. Devuelve {ok, error?} en vez de lanzar error para que los intentos
-- fallidos queden guardados (un error desharía el registro del intento).
create function public.redeem_code(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_me public.profiles;
  v_inv public.staff_invites;
  v_coach uuid;
  v_group public.group_code;
  v_team uuid;
begin
  if v_uid is null then
    raise exception 'Necesitas iniciar sesión' using errcode = '28000';
  end if;
  select * into v_me from public.profiles where id = v_uid for update;
  if v_me.role <> 'pending' then
    return jsonb_build_object('ok', false, 'error', 'Ya perteneces a un equipo o grupo.');
  end if;
  if (select count(*) from private.redeem_attempts a where a.user_id = v_uid and a.attempted_at > now() - interval '1 hour') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Demasiados intentos. Espera una hora e inténtalo de nuevo.');
  end if;

  if v_code like 'E-%' then
    update public.staff_invites
       set used_by = v_uid, used_at = now()
     where code = v_code and used_by is null and not revoked and expires_at > now()
    returning * into v_inv;
    if found then
      update public.profiles
         set role = v_inv.role, team_id = v_inv.team_id, coach_id = null, group_code = null, active = true, pending_reason = null
       where id = v_uid;
      perform private.ensure_group_codes(v_uid);
      return jsonb_build_object('ok', true, 'role', v_inv.role);
    end if;
  elsif v_code like 'G-%' then
    select gc.coach_id, gc.group_code, p.team_id into v_coach, v_group, v_team
      from public.group_codes gc join public.profiles p on p.id = gc.coach_id
     where gc.code = v_code and p.active and p.role in ('coach', 'head_coach');
    if found then
      if exists (select 1 from public.coach_blocks b where b.coach_id = v_coach and b.student_id = v_uid) then
        return jsonb_build_object('ok', false, 'error', 'No puedes unirte a este grupo. Habla con tu coach.');
      end if;
      update public.profiles
         set role = 'student', team_id = v_team, coach_id = v_coach, group_code = v_group, active = true, pending_reason = null
       where id = v_uid;
      return jsonb_build_object('ok', true, 'role', 'student', 'group', v_group);
    end if;
  end if;

  insert into private.redeem_attempts (user_id) values (v_uid);
  return jsonb_build_object('ok', false, 'error', 'Código inválido o vencido. Revisa que esté bien escrito o pide uno nuevo.');
end
$$;

create function public.create_team(p_name text, p_timezone text default 'America/Mexico_City') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_team uuid;
  v_code text := private.gen_code('E');
begin
  if private.my_role() is distinct from 'admin' then
    raise exception 'No tienes permiso para esto';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_timezone) then
    raise exception 'Zona horaria desconocida';
  end if;
  insert into public.teams (name, timezone) values (btrim(p_name), p_timezone) returning id into v_team;
  insert into public.staff_invites (code, team_id, role, created_by) values (v_code, v_team, 'head_coach', auth.uid());
  return jsonb_build_object('team_id', v_team, 'head_code', v_code);
end
$$;

create function public.create_staff_invite(p_role public.app_role default 'coach', p_team uuid default null) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_role public.app_role := private.my_role();
  v_team uuid;
  v_code text := private.gen_code('E');
begin
  if v_role = 'admin' and p_team is not null and p_role in ('coach', 'head_coach') then
    v_team := p_team;
  elsif v_role = 'head_coach' and p_role = 'coach' and coalesce(p_team, private.my_team()) = private.my_team() then
    v_team := private.my_team();
  else
    raise exception 'No tienes permiso para esto';
  end if;
  insert into public.staff_invites (code, team_id, role, created_by) values (v_code, v_team, p_role, auth.uid());
  return v_code;
end
$$;

create function public.revoke_staff_invite(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.staff_invites i set revoked = true
   where i.code = upper(btrim(p_code)) and i.used_by is null
     and (private.my_role() = 'admin' or (private.my_role() = 'head_coach' and i.team_id = private.my_team()));
  if not found then raise exception 'Código no encontrado'; end if;
end
$$;

create function public.set_coach_active(p_coach uuid, p_active boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.profiles c set active = p_active
   where c.id = p_coach and c.id <> auth.uid()
     and ((private.my_role() = 'head_coach' and c.role = 'coach' and c.team_id = private.my_team())
          or (private.my_role() = 'admin' and c.role in ('coach', 'head_coach')));
  if not found then raise exception 'Coach no encontrado o sin permiso'; end if;
  if not p_active then
    update public.profiles s
       set role = 'pending', coach_id = null, group_code = null, team_id = null, pending_reason = 'coach_inactive'
     where s.coach_id = p_coach and s.role = 'student';
  end if;
end
$$;

create function public.remove_student(p_student uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  update public.profiles s
     set role = 'pending', coach_id = null, group_code = null, team_id = null, pending_reason = 'removed'
   where s.id = p_student and s.coach_id = auth.uid() and s.role = 'student';
  if not found then raise exception 'Alumno no encontrado'; end if;
  insert into public.coach_blocks (coach_id, student_id) values (auth.uid(), p_student) on conflict do nothing;
end
$$;

create function public.readmit_student(p_student uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  delete from public.coach_blocks b where b.coach_id = auth.uid() and b.student_id = p_student;
end
$$;

create function public.set_student_group(p_student uuid, p_group public.group_code) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  update public.profiles s set group_code = p_group
   where s.id = p_student and s.coach_id = auth.uid() and s.role = 'student';
  if not found then raise exception 'Alumno no encontrado'; end if;
end
$$;

create function public.rotate_group_code(p_group public.group_code) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare v_code text := private.gen_code('G');
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  update public.group_codes set code = v_code, rotated_at = now()
   where coach_id = auth.uid() and group_code = p_group;
  if not found then raise exception 'Código no encontrado'; end if;
  return v_code;
end
$$;

-- Copia interna de un día (sin validar permisos; la validan los que la llaman).
create function private.copy_day_unchecked(p_day uuid, p_to_day date, p_to_group public.group_code) returns uuid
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
    insert into public.routine_blocks (routine_day_id, name, position)
    values (v_new, v_block.name, v_block.position) returning id into v_new_block;
    insert into public.routine_items (block_id, exercise_id, position, sets, reps, duration_sec, distance_m, rest_sec, notes)
    select v_new_block, i.exercise_id, i.position, i.sets, i.reps, i.duration_sec, i.distance_m, i.rest_sec, i.notes
      from public.routine_items i where i.block_id = v_block.id and not i.archived;
  end loop;
  return v_new;
end
$$;
revoke all on function private.copy_day_unchecked(uuid, date, public.group_code) from public, anon, authenticated;

create function public.copy_day(p_day_id uuid, p_to_day date, p_to_group public.group_code) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.owns_day(p_day_id) then raise exception 'Día no encontrado o sin permiso'; end if;
  if exists (select 1 from public.routine_days d where d.coach_id = auth.uid() and d.group_code = p_to_group and d.day = p_to_day) then
    raise exception 'Ese día ya tiene una rutina';
  end if;
  return private.copy_day_unchecked(p_day_id, p_to_day, p_to_group);
end
$$;

create function public.copy_week(p_group public.group_code, p_from_monday date, p_to_monday date, p_to_group public.group_code) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_day record;
  n int := 0;
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  if extract(isodow from p_from_monday) <> 1 or extract(isodow from p_to_monday) <> 1 then
    raise exception 'Las semanas deben empezar en lunes';
  end if;
  if exists (select 1 from public.routine_days d where d.coach_id = auth.uid() and d.group_code = p_to_group
               and d.day between p_to_monday and p_to_monday + 6) then
    raise exception 'La semana destino ya tiene rutinas';
  end if;
  for v_day in select d.id, d.day from public.routine_days d
                where d.coach_id = auth.uid() and d.group_code = p_group and d.day between p_from_monday and p_from_monday + 6 loop
    perform private.copy_day_unchecked(v_day.id, p_to_monday + (v_day.day - p_from_monday), p_to_group);
    n := n + 1;
  end loop;
  return n;
end
$$;

create function public.my_video_usage() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0)
    from storage.objects o
   where o.bucket_id = 'exercise-videos' and (storage.foldername(o.name))[1] = auth.uid()::text
$$;

-- Liga un video ya subido a un ejercicio. El tamaño se lee de storage (L8) y se aplica el
-- tope de 300 MB por coach. Devuelve la ruta anterior para que la app la borre.
create function public.attach_exercise_video(p_exercise uuid, p_path text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_size bigint;
  v_old text;
begin
  if not private.is_staff() then raise exception 'No tienes permiso para esto'; end if;
  select e.video_path into v_old from public.exercises e where e.id = p_exercise and e.coach_id = auth.uid();
  if not found then raise exception 'Ejercicio no encontrado'; end if;
  if (storage.foldername(p_path))[1] is distinct from auth.uid()::text then
    raise exception 'Video no encontrado';
  end if;
  select (o.metadata ->> 'size')::bigint into v_size
    from storage.objects o where o.bucket_id = 'exercise-videos' and o.name = p_path;
  if v_size is null then raise exception 'Video no encontrado'; end if;
  if public.my_video_usage() - coalesce((select (o.metadata ->> 'size')::bigint from storage.objects o
                                         where o.bucket_id = 'exercise-videos' and o.name = v_old), 0) > 300 * 1024 * 1024 then
    raise exception 'Llegaste al límite de 300 MB de videos. Borra o reemplaza algún video.';
  end if;
  update public.exercises set video_path = p_path, video_bytes = v_size where id = p_exercise;
  return jsonb_build_object('old_path', v_old);
end
$$;

create function public.delete_my_account() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('coach', 'head_coach', 'admin')) then
    raise exception 'Para borrar una cuenta de coach, pídeselo a tu head coach o al administrador.';
  end if;
  delete from auth.users where id = auth.uid();
end
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'team_today()', 'redeem_code(text)', 'create_team(text, text)', 'create_staff_invite(public.app_role, uuid)',
    'revoke_staff_invite(text)', 'set_coach_active(uuid, boolean)', 'remove_student(uuid)', 'readmit_student(uuid)',
    'set_student_group(uuid, public.group_code)', 'rotate_group_code(public.group_code)',
    'copy_day(uuid, date, public.group_code)', 'copy_week(public.group_code, date, date, public.group_code)',
    'my_video_usage()', 'attach_exercise_video(uuid, text)', 'delete_my_account()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end
$$;

-- ───────────────────────── Videos (storage) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-videos', 'exercise-videos', false, 20971520, array['video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "coach sube sus videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text and private.is_staff());
create policy "coach cambia sus videos" on storage.objects for update to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text and private.is_staff());
create policy "coach borra sus videos" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-videos' and (storage.foldername(name))[1] = auth.uid()::text and private.is_staff());
create policy "ver videos de mi coach" on storage.objects for select to authenticated
  using (
    bucket_id = 'exercise-videos'
    and (((storage.foldername(name))[1] = auth.uid()::text and private.is_staff())
         or (storage.foldername(name))[1] = private.my_coach()::text)
  );
