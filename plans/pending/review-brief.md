# Brief de revisión adversarial — plan v1 (2026-12-11)

**Plan a revisar:** `plans/pending/plan-v1.md` (léelo completo).
**Estado actual (verificado 2026-12-11):** no hay código; solo el plan en un repo git local sin remoto.
Node 22, Docker y Postgres 16 disponibles en el contenedor de construcción.
**Destino:** el proyecto Supabase gratis del usuario (aún no conectado) + Cloudflare Pages.

**Contexto del usuario:** un estudiante (no programador) construye esto para su coach de gimnasio
en México. Los alumnos usan celulares variados (Android baratos, iPhone). Se quiere gratis y
rápido sin sacrificar calidad. Habla español.

**Hechos verificados por el moderador (docs de proveedores, dic 2026):**
- Supabase Free: 1 GB storage, 50 MB máx por archivo, 5 GB egress + 5 GB cached egress /mes,
  DB 500 MB, proyecto se pausa tras 7 días sin actividad.
- Vercel Hobby prohíbe uso comercial → se eligió Cloudflare Pages.

**Lo que se pide:** eres revisor de SOLO LECTURA. No edites archivos. Responde en español.
1. Por cada paso (A1…E2): la falla más probable en uso real como secuencia concreta
   (quién, qué celular, qué estado → qué sale mal), decisiones que el plan no fija, y errores de
   orden o dependencias.
2. Sobre el programa entero: seguridad (RLS, funciones SECURITY DEFINER, códigos, storage),
   pérdida de datos, límites del plan gratis, complejidad innecesaria para una v1, zonas horarias
   ("hoy"), compatibilidad de la compresión de video en navegador (iOS Safari, Android),
   adopción real (¿el coach lo usará cada semana?), operación (backups, pausa del proyecto,
   recuperación de contraseña/email).
3. Termina con una lista DEDUPLICADA de preguntas: cada una con opciones, tu recomendación
   primero, y marcada BLOQUEANTE o DESPUÉS (con el paso que bloquea). Separa claramente lo que
   es técnico con una sola respuesta correcta de lo que es una decisión del usuario.
Sé específico y breve: máximo ~900 palabras. Nada de "podría ser complejo" sin una secuencia.
