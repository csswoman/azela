# Fotos personales de piel y cuerpo

Implementación revisada el 23 de noviembre de 2026. El código y las pruebas locales no acreditan que las políticas estén desplegadas.

## Uso

En **PMOS → Piel y vello → Mis fotos privadas**, o **Nutrición → Progreso corporal → Fotos privadas de abdomen y cuerpo**:

1. Elegir zona corporal. Se conservan las categorías antiguas y se añaden cuello, axilas, abdomen, cintura, caderas, brazos, muslos, pecho y espalda.
2. Abrir Agregar foto personal, indicar fecha y ángulo, añadir una nota opcional y elegir JPG, PNG o WebP de hasta 12 MB. La fecha no puede estar en el futuro.
3. Guardar con conexión. La imagen se convierte a JPG de hasta 1600 px en su lado mayor y como máximo 5 MB, sin subir el original si falla la conversión. En las nuevas imágenes, la recodificación elimina EXIF, incluida la ubicación.
4. Elegir dos registros de la misma zona, opcionalmente filtrar por ángulo y pulsar Mostrar foto en cada uno. El historial permite elegir otras fechas. La imagen completa se ajusta al espacio sin recortar ni alterar el contorno.
5. Descargar es voluntario y pide confirmación. Se descarga la copia procesada guardada en CycleSync, no necesariamente el original de la cámara. Las descargas y capturas quedan bajo el control del dispositivo y sus copias de seguridad; borrarlas en CycleSync no elimina esas copias.

Usar luz, distancia, postura y ángulo similares facilita la comparación. No se calculan medidas corporales ni cambios de pigmentación a partir de las imágenes.

## Acceso y límites

- `progress_photos` conserva metadatos bajo RLS. El bucket `progress-photos` permanece privado y los archivos se alojan en la carpeta de su propietaria.
- La migración `20261212000000_private_body_photos.sql` agrega políticas restrictivas para mantener el acceso por propietario incluso si hay otras políticas permisivas generales. No otorga permisos de administrador a la interfaz.
- `/api/progress-photos/[id]` valida `auth.getUser()`, propietario de la fila y carpeta del objeto, y descarga mediante el cliente de la usuaria. No usa service role. Devuelve 401 sin sesión y 404 para fotos inexistentes o ajenas, con cabeceras privadas `no-store` también en errores.
- La interfaz no solicita imágenes al cargar el historial: las obtiene al mostrar o descargar. Las previsualizaciones usan blob URLs revocables en memoria, se ocultan al perder foco/visibilidad y se limpian al desmontar o cambiar de cuenta. La ruta `/api/` queda bajo la regla NetworkOnly del service worker.
- No se añaden al asistente, al PDF médico ni a las vistas de pareja. La exportación JSON incluye sus metadatos, no los archivos de imagen. Borrar la cuenta conserva el flujo existente de limpieza de archivos y filas.
- Esto es control de acceso entre cuentas, no cifrado de extremo a extremo. Administradores y servicios con credenciales privilegiadas pueden tener acceso técnico. No se promete protección contra un dispositivo comprometido, capturas, descargas ni alguien que use una sesión abierta de la titular.
- Los enlaces firmados generados por versiones anteriores pueden continuar vigentes hasta su caducidad; el nuevo flujo deja de emitirlos. No se afirma revocación instantánea de esos enlaces ni eliminación de copias de seguridad del proveedor.
- La recodificación se aplica a nuevas subidas; no se han reescrito archivos históricos ni comprobado sus metadatos originales.

## Cargas interrumpidas y eliminación

La fila privada se crea con `upload_status=pending` antes del archivo. Al completar ambas operaciones pasa a `ready`. Si se cierra sesión o falla una operación, la titular conserva un registro visible que puede eliminar aunque no exista el archivo.

Una operación simultánea en otra pestaña puede dejar temporalmente un archivo sin fila. Al cargar o pulsar **Actualizar y recuperar cargas**, se revisan únicamente las carpetas de la cuenta y se crea un registro pendiente para archivos sin metadatos. Un índice único y `ignoreDuplicates` evitan sobrescribir información existente. Es recuperación eventual, no una transacción atómica entre Storage y Postgres. La fecha de un archivo recuperado proviene de su creación; no se recuperan notas ni la fecha original perdida.

Eliminar sigue el orden archivo → fila, mantiene el registro si falla el borrado del archivo y permite reintentar si falla el borrado de metadatos. Una foto eliminada no debe reaparecer como imagen por la recuperación; si otra operación dejó solo metadatos, se pueden eliminar de nuevo.

## Verificación y despliegue

Aplicar todas las migraciones anteriores y `20261212000000_private_body_photos.sql`. Antes de anunciar disponibilidad alojada, comprobar con dos cuentas y una sesión anónima:

- A puede subir, mostrar, descargar y eliminar su foto; B no puede leer, listar ni borrar su fila u objeto, aunque conozca identificadores y rutas.
- La URL pública del objeto no sirve la imagen; la nueva API devuelve 401/404 al salir de sesión o usar otra cuenta.
- Un cambio A → B con una descarga pendiente no muestra imágenes ni metadatos de A. Ocultar, perder el foco y cerrar la pantalla revocan las previsualizaciones.
- La imagen/API no se almacena en CacheStorage y las cabeceras de despliegue conservan `no-store`.
- Borrado de cuenta, interrupción de subida, fallo de Storage, recuperación y reintento funcionan en el entorno real.

Las pruebas de esta entrega cubren la ruta y los servicios, la conversión, políticas en PostgreSQL aislado y el componente real con Supabase simulado. No sustituyen estas comprobaciones del proveedor, Safari o dispositivos reales.


Resultado local de esta revisión: 638 pruebas en 81 archivos y compilación de producción con TypeScript aprobados. Se probaron las restricciones con dos roles y sesión anónima en PostgreSQL aislado, incluso añadiendo políticas permisivas generales. En Chromium se comprobaron carga diferida, ocultación y revocación, descarga confirmada, conversión JPEG y fallback de decodificación, selección de zona/fecha/ángulo, recuperación de archivos sin fila, eliminación y cambio A → B con una respuesta de imagen pendiente. Las comprobaciones de interfaz usan el componente y los servicios reales con Supabase simulado. No se aplicó la migración al servicio alojado.
