(Copia condensada por el moderador del informe del revisor "Contrarian / producto" (otra familia de modelo), conservando sus hallazgos y preguntas.)

# Revisión Contrarian / producto

Veredicto: bien ordenado en seguridad, demasiado grande para v1; B1 no se puede verificar en el contenedor.

## Por paso
- A1: falta remoto GitHub (backups, despliegue).
- A2: protección por columna en profiles (RLS no limita columnas [C]); redeem_code ≥8 chars, límite de intentos, search_path fijo; primer admin por SQL; políticas storage probadas con JWT real; tope de almacenamiento por coach (~300 MB); zona horaria en teams.
- B1 (más riesgoso): pestaña suspendida en iOS mata la compresión; ffmpeg.wasm sin memoria en Android barato [S] y COOP/COEP; WebCodecs depende del hardware [S]; MediaRecorder tarda tiempo real y en Chrome da WebM [S]; fallback de 20 MB contradice el presupuesto; Playwright WebKit ≠ iOS Safari [C] → requiere teléfonos reales; hacer spike antes de A2.
- C1: SMTP por defecto bloquea registros y recuperación (moderador: VERIFICADO); PWA iOS tiene almacenamiento separado de Safari [C]: confirmar correo en Safari no deja sesión en la PWA; plan B si el alumno no tiene correo real.
- C2: grabar 30–50 videos antes de una semana útil → video opcional.
- C3: armar 15 sesiones en celular no lo hace nadie → planeador para escritorio primero; "copiar semana" sirve poco si todo cambia.
- C5: mala señal → escritura falla en silencio → error visible o cola mínima.
- C6: 24 campos con manos sudadas → una fila por ejercicio.
- C7: aclarar qué pasa con historial al cambiar de grupo.
- C9: aviso de privacidad (coach ve pesos).
- D1: URL firmada rompe caché [C]; Range en iOS con plugin [C]; iOS puede expulsar caché [S]; PWA con caché agresivo deja versiones viejas.
- E1/E2: Redirect URLs, _redirects SPA, desplegar prueba desde C1.

## Programa
Pausa por inactividad (vacaciones) → ping automático + pantalla "servicio no disponible"; pg_dump semanal; recortes candidatos: multi-equipo/head coach, set_logs por serie, C9, caché de videos, códigos por coach. Adopción: piloto con un coach, un grupo, una semana.

## Preguntas
Técnicas: zona horaria en teams; protección columnas + redeem; tope por coach 300 MB; keep-alive + pg_dump; primer admin por SQL.
Usuario: estrategia de video (spike en teléfonos reales, video opcional, fallback 15 MB/30 s); quién prueba en teléfonos reales; correo (sin confirmación + coach resetea, o SMTP propio); alcance de roles (recortar multi-equipo); sábado/domingo; pesos por ejercicio vs por serie; aviso de privacidad; planeador en escritorio.
