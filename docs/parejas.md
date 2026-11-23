# Compartir con mi pareja

CycleSync permite vincular una cuenta para compartir una tarjeta de bienestar y fechas elegidas del calendario. Cada persona accede con su propia cuenta y la titular controla qué información comparte desde **Ajustes → Compartir con mi pareja**.

La vinculación es direccional. La cuenta que invita decide qué comparte con la cuenta invitada. Si ambas personas quieren compartir información, cada una debe crear su propia invitación y configurar sus permisos.

## Invitar por correo

1. La titular inicia sesión con una cuenta cuyo correo esté verificado.
2. En **Ajustes → Compartir con mi pareja**, escribe el correo de la otra persona y pulsa **Invitar a mi pareja**.
3. La invitación queda pendiente durante siete días. La titular puede cancelarla desde la misma sección. Al invitar a otro correo se reemplaza la invitación por correo pendiente anterior.
4. La otra persona inicia sesión o crea una cuenta con el correo invitado y lo verifica. En **Ajustes → Compartir con mi pareja** verá quién la invitó y podrá pulsar **Aceptar invitación**.
5. Al aceptar, se vinculan las cuentas. La titular puede activar los permisos y publicar una tarjeta.

La aplicación guarda la invitación dentro de CycleSync. El botón **Abrir invitación en mi correo** abre la aplicación de correo del dispositivo con un mensaje preparado. La titular debe enviarlo para avisar a su pareja. CycleSync no envía ese mensaje automáticamente.

## Invitar con código

La titular también puede pulsar **Crear invitación** y compartir el código por el medio que elija. La otra persona inicia sesión, pega el código en **Código recibido** y pulsa **Aceptar invitación**. El código vence después de 24 horas y se consume al aceptarlo. Crear otro código reemplaza el anterior.

## Tarjeta de bienestar

Con las cuentas vinculadas, la titular escribe en **Cómo me siento y qué necesito** y pulsa **Compartir tarjeta**. Puede usar una de las frases propuestas y editarla antes de compartir. La tarjeta admite hasta 500 caracteres y permanece visible durante 24 horas. Para retirarla antes, borra el texto y vuelve a pulsar **Compartir tarjeta**.

La persona invitada ve la tarjeta en su propia sección de pareja junto con una sugerencia general para preguntar cómo acompañar a la titular. La tarjeta se comparte de forma expresa desde Ajustes.

## Permisos del calendario

Los permisos de periodos y de fechas íntimas se configuran por separado. Al aceptar una invitación nueva ambos comienzan desactivados.

### Periodos

1. Elige una fecha en **Compartir periodos desde**. La fecha inicial propuesta es el día actual.
2. Activa **Compartir periodos registrados**.
3. Para cambiar el límite mientras el permiso está activo, elige otra fecha y pulsa **Guardar fecha de inicio**.

La pareja ve los días de periodo registrados desde esa fecha en el calendario mensual. Si un periodo comienza antes y termina después del límite, se muestran los días desde el límite. Si un periodo anterior no tiene fecha de fin registrada, queda fuera de la vista compartida. Desactivar el permiso retira todos los periodos de la vista de la pareja.

### Fechas íntimas

1. Activa **Compartir fechas íntimas seleccionadas**.
2. Marca las fechas que quieras compartir entre las que tienen actividad sexual registrada.
3. Desmarca una fecha para retirarla, o desactiva el permiso para ocultar todas las fechas seleccionadas.

La pareja ve las fechas elegidas, sin el número de encuentros ni el dato de protección. Si se elimina el registro de actividad sexual de una fecha, deja de aparecer en el calendario compartido.

## Desvincular

La titular puede pulsar **Desvincular pareja**. La persona invitada puede pulsar **Dejar de recibir tarjetas**, que desvincula todas las conexiones desde las que recibe información. Tras la desvinculación deja de tener acceso a las tarjetas y fechas compartidas a través de esas conexiones.

Al aceptar una nueva vinculación se limpian las fechas íntimas seleccionadas y se desactivan los permisos. La fecha de inicio de periodos también se restablece cuando cambia la pareja vinculada.

## Datos y puesta en marcha

Las tablas `partner_connections`, `partner_email_invitations` y `partner_shared_dates` guardan la configuración y las selecciones de la titular. Las políticas de seguridad por fila restringen el acceso directo a su dueña. Las funciones `read_partner_messages` y `read_partner_calendar` devuelven a la cuenta vinculada la información permitida. La exportación de datos de la titular incluye las tres tablas.

Las migraciones que incorporan la funcionalidad son `20261203000000_partner_sharing.sql`, `20261204000000_partner_calendar.sql`, `20261206000000_partner_email_invitations.sql` y `20261207000000_partner_period_start.sql`. Deben aplicarse en orden junto con las demás migraciones pendientes mediante `supabase db push` en el proyecto correspondiente.

Al aplicar `20261207000000_partner_period_start.sql`, los permisos de periodos ya activos se desactivan. Cada titular debe elegir una fecha y volver a activarlos.

## Verificación realizada

Se probó en Supabase local la aceptación de invitaciones, la restricción al correo verificado, los permisos de calendario, el límite de fecha y la desvinculación. También se comprobó en navegador con cuentas ficticias el flujo de invitación, la tarjeta, los permisos y la visualización del límite. La disponibilidad en una instalación depende de que sus migraciones estén aplicadas.
