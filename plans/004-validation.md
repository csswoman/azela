# Validación del plan 004
## Ejecutado (árbol de trabajo con cambios ajenos)
- `npx tsc --noEmit --incremental false`: salida 0.
- `npm test`: 70 archivos, 539 pruebas aprobadas (nuevas: progressPhotosService, deleteAccountFiles, account/delete/route).
- `npm run build`: salida 0.
## Cubierto por pruebas unitarias (mocks)
- Borrado de foto: éxito; error de Storage sin DELETE SQL; error SQL tras Storage (fila conservada, reintentable); reintento con objeto ya ausente; `remove` vacío con objeto aún presente se trata como denegación; sin sesión; ruta fuera de la carpeta del usuario sin tocar Storage; fila ajena (no encontrada por RLS/user_id) no opera.
- Cuenta: avatares 0/100/101/205 con nombres parecidos ajenos preservados; fallo en el segundo lote; subcarpetas y >100 archivos en fotos; fallo de archivos impide `deleteUser`.
## Decisiones
- Storage devuelve éxito sin error tanto para objeto ausente como para objeto denegado. Se distingue listando la carpeta tras un `remove` vacío.
- Fila no encontrada se considera ya borrada.
## Integración contra Supabase local (15/15 PASS, `plans/004-evidence/integration-run-1.txt`)
`supabase start` local (Docker, migraciones del repo, RLS real), script `scripts/photo-deletion/run.mjs` con tres usuarios sintéticos. No se tocó el proyecto hospedado.
- B no puede borrar la foto de A: fila y objeto intactos.
- A borra la propia: objeto y fila desaparecen.
- Fallo de Storage inyectado: fila y objeto se conservan; el reintento completa.
- Fallo SQL inyectado tras Storage: fila conservada, objeto ya borrado; el reintento completa.
- Cuenta sintética con 205 avatares y 6 fotos en subcarpetas: 205/6 antes, 0/0 después; avatares de otro usuario y de un id parecido (`x<id>-`) preservados.
## No verificado
- Navegador con fallos controlados (mensaje y reintento en la UI).
- Purga de cachés privadas (plan 001) tras borrar.
- `auth.users` no se eliminó vía la ruta real; esa parte se cubre solo con el test unitario de la ruta.
