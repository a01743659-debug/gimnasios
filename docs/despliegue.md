# Cómo publicar la app (gratis)

Necesitas tres cuentas gratuitas: **Supabase** (base de datos y cuentas), **Cloudflare**
(la página web) y **Brevo** (correos para recuperar contraseña). Además, el código en un
repositorio **privado** de GitHub.

Tiempo aproximado: 45 minutos la primera vez.

---

## 1. Subir el código a GitHub (privado)

1. En github.com → **New repository** → nombre `rutinas` → marca **Private** → *Create*.
2. Desde la carpeta del proyecto (o pídemelo y lo hago yo cuando GitHub esté conectado):

   ```bash
   git remote add origin https://github.com/TU-USUARIO/rutinas.git
   ```

   ```bash
   git push -u origin main
   ```

## 2. Crear el proyecto de Supabase

1. supabase.com → **New project**. Región: la más cercana (por ejemplo *East US* o *São Paulo*).
   Guarda la contraseña de la base en un lugar seguro.
2. Instala las tablas y la seguridad. Desde la carpeta del proyecto:

   ```bash
   cd app && npx supabase login
   ```

   ```bash
   npx supabase link --project-ref TU-PROJECT-REF --workdir ..
   ```

   ```bash
   npx supabase db push --workdir ..
   ```

   (`TU-PROJECT-REF` es el código que aparece en la dirección de tu proyecto:
   `https://supabase.com/dashboard/project/TU-PROJECT-REF`.)
3. Revisa que no haya avisos: Supabase → **Advisors → Security**. Debe decir que no hay problemas.

## 3. Configurar las cuentas (Supabase → Authentication)

1. **Sign In / Providers → Email**:
   - *Confirm email*: **apagado** (los alumnos entran directo; la app ya pide aceptar el aviso de privacidad).
   - *Minimum password length*: **8**.
2. **URL Configuration** (cuando ya tengas la dirección de Cloudflare del paso 5):
   - *Site URL*: `https://rutinas.pages.dev` (o tu dominio).
   - *Redirect URLs*: agrega `https://rutinas.pages.dev/**`.
   Sin esto, el enlace de "recuperar contraseña" no regresa a la app.
3. **Emails → SMTP Settings** → activa *Custom SMTP* con los datos de Brevo (paso 4).
4. **Rate Limits**: deja *emails per hour* en 30 o menos.

## 4. Brevo (solo para recuperar contraseña)

1. brevo.com → crea la cuenta gratuita (300 correos al día).
2. **Senders, Domains & Dedicated IPs → Senders** → agrega y verifica el correo que enviará
   (por ejemplo, el tuyo).
3. **SMTP & API → SMTP** → *Generate a new SMTP key*.
4. En Supabase (paso 3.3) escribe:
   - Host: `smtp-relay.brevo.com` · Port: `587`
   - Username: el *login* que muestra Brevo en esa misma pantalla
   - Password: la llave SMTP que generaste
   - Sender email: el correo verificado · Sender name: `Rutinas`
5. Prueba: en la app, **¿Olvidaste tu contraseña?** con tu correo. Debe llegar en un minuto.

## 5. Publicar la página en Cloudflare Pages

1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → elige el repo `rutinas`.
2. Configuración de compilación:
   - *Framework preset*: **Vite** (o *None*)
   - *Root directory*: `app`
   - *Build command*: `npm run build`
   - *Build output directory*: `dist`
3. **Environment variables** (Production):
   - `VITE_SUPABASE_URL` = Supabase → Project Settings → API → *Project URL*
   - `VITE_SUPABASE_ANON_KEY` = la llave pública (*anon* / *publishable*). **Nunca** la *service_role* / *secret*.
   - `VITE_PRIVACY_OWNER` = tu nombre o el del negocio y un correo de contacto (aparece en el aviso de privacidad).
   - `NODE_VERSION` = `22`
4. *Save and Deploy*. Tu app queda en `https://rutinas.pages.dev` (puedes cambiar el nombre).
5. Vuelve al paso 3.2 y pon esa dirección.

El archivo `app/public/_redirects` ya hace que las direcciones internas (por ejemplo `/hoy`)
funcionen al recargar.

## 6. Respaldo automático (GitHub)

El archivo `.github/workflows/respaldo.yml` copia la base los lunes y jueves y, de paso,
evita que Supabase pause el proyecto gratuito por falta de uso.

1. Supabase → **Connect** (arriba) → *Connection string* → **Session pooler** → copia la dirección
   y reemplaza `[YOUR-PASSWORD]` por la contraseña del paso 2.1.
2. GitHub → tu repo → **Settings → Secrets and variables → Actions → New repository secret**:
   nombre `SUPABASE_DB_URL`, valor la dirección del punto anterior.
3. GitHub → **Actions → Respaldo de la base → Run workflow** para probarlo. Al terminar, el respaldo
   aparece en *Artifacts* (se guarda 90 días).

**Ojo:** los videos no entran en este respaldo (el plan gratuito no lo permite fácilmente).
Si se perdieran, el coach los vuelve a subir.

### Restaurar un respaldo (solo si algo sale muy mal)
En un proyecto de Supabase nuevo, después de `db push`, en el *SQL Editor* ejecuta primero el
contenido de `cuentas-FECHA.sql` y luego el de `app-FECHA.sql` (descomprimidos). Pídeme ayuda
para esto: es mejor hacerlo acompañado.

## 7. Crear el primer administrador (tú)

1. Abre la app publicada → **Crear cuenta** con tu correo. Quedarás "pendiente".
2. Supabase → **SQL Editor** → pega y ejecuta (cambia el correo):

   ```sql
   update public.profiles
      set role = 'admin', pending_reason = null
    where id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
   ```

3. Cierra sesión y vuelve a entrar: verás la pantalla **Administración**.

## 8. Primer uso

1. Administración → **Crear equipo** → te da un **código de head coach**. Envíaselo.
2. El head coach crea su cuenta, escribe el código y en **Equipo** genera códigos para sus coaches.
3. Cada coach, en **Alumnos**, ve los 3 códigos de grupo (A Clase, B Gimnasio, C En casa) y se los
   comparte a sus alumnos.
4. Los alumnos crean su cuenta en el celular, escriben el código y, desde el navegador,
   **Agregar a pantalla de inicio** (iPhone: botón compartir; Android: menú ⋮ → *Instalar app*).

## Límites del plan gratuito (para tenerlos en mente)

| Servicio | Límite | Con esta app |
| --- | --- | --- |
| Supabase base de datos | 500 MB | Años de registros para cientos de alumnos |
| Supabase archivos | 1 GB | Unos 300 videos de 20 s (la app pone tope de 300 MB por coach) |
| Supabase pausa | tras 7 días sin uso | El respaldo de lunes y jueves lo evita |
| Cloudflare Pages | ilimitado en visitas | Sin problema |
| Brevo | 300 correos al día | Solo se usan para recuperar contraseña |
