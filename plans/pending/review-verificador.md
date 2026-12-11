(Copia condensada por el moderador del informe del revisor "Verificador", conservando sus hallazgos y preguntas.)

# Revisión Verificador — corrección y seguridad

[C]=certeza, [S]=supuesto.

## Por paso
- A1: SMTP por defecto de Supabase solo envía al equipo del proyecto y con límite bajo → fijar SMTP propio en A1. (Moderador: VERIFICADO, docs Supabase: 2 correos/h, solo miembros de la organización.)
- A2: (1) autopromoción vía UPDATE de profiles → solo GRANT por columna full_name o RPC [C]; (2) trigger handle_new_user no debe leer rol de raw_user_meta_data [C], siempre 'pending'; (3) recursión de políticas → helpers SECURITY DEFINER STABLE en esquema private [C]; (4) funciones definer con search_path='' , REVOKE EXECUTE de public/anon, validar auth.uid()/rol/active/equipo; copy_week rechaza coach ajeno; head coach no crea head_coach ni de otro equipo; (5) políticas de storage.objects por carpeta + lectura de alumnos por coach_id; file_size_limit y allowed_mime_types en bucket [C]; (6) INSERT de sesiones/checks/logs valida día de su coach+grupo, fecha ≤ hoy, item pertenece al día; (7) cascada borra set_logs → RESTRICT/archivar o bloquear edición de días con sesiones.
- B1: video_bytes falsificable → leer storage.objects.metadata size; ruta versionada para invalidar caché; HEVC .mov sin comprimir puede no reproducirse en Android [S].
- C1: fuerza bruta del código fijo → ≥8 chars sin ambiguos + límite de intentos; canje atómico de staff; solo 'pending' canjea; prefijos E-/G-; admin inicial por SQL documentado.
- C3/C4: copy_week sobre destino con datos → rechazar.
- C5: "hoy" con toISOString da UTC → calcular en BD con zona horaria; México sin horario de verano desde 2022 salvo frontera [C]; zona por equipo.
- C7: quitar alumno inútil si el código no cambia → active=false/bloqueo; alumnos de coach desactivado quedan huérfanos.
- C9: la prueba SQL debe nacer en A2.
- D1: URL firmada cambia el token → clave de caché sin query [C]; iOS pide Range/206 → workbox-range-requests [S]; Site URL/Redirect URLs para recuperación.
- E1: correr linter de Supabase (advisors).

## Programa
- Pausa 7 días + sin respaldos en Free [S] → GitHub Action semanal pg_dump (respalda y mantiene activo).
- JWT válido 1 h tras desactivar [C] → políticas consultan active en BD.
- LFPDPPP: aviso de privacidad [S] y borrado de cuenta.
- Complejidad multi-equipo ×3 políticas.

## Preguntas
Técnicas (lock): columnas sensibles por RPC; helpers private + search_path + REVOKE; hoy en BD con zona; canje atómico/pending/prefijo/límite; tamaño desde storage + ruta versionada; caché sin query + Range.
Usuario: correo (SMTP propio rec.); alumno quitado bloqueado (rec.); editar día con registros → archivar (rec.); zona por equipo CDMX (rec.); alumnos de coach desactivado → pending con mensaje (rec.); multi-equipo esquema listo (rec.); respaldos pg_dump semanal (rec.); copiar semana sobre datos → rechazar (rec.).
