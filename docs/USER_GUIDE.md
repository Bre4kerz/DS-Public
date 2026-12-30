# Guía de usuario

## Acceso

Inicia sesión con correo y contraseña o con Microsoft. La sesión se cierra
automáticamente después de 15 minutos sin actividad, salvo que marques
**Stay signed in** al iniciar sesión. Esa opción sólo recuerda tu preferencia en
ese navegador (no guarda tu contraseña); no la uses en equipos compartidos.

El dashboard recuerda por usuario:

- último cliente seleccionado;
- categorías desplegadas;
- filtros de alertas;
- tema claro u oscuro.

## Navegación

### Buscar

El buscador encuentra clientes e ítems por nombre, IP, serial, versión,
proveedor o sucursal. Seleccionar un resultado abre el cliente y resalta el
registro.

### Clientes

La barra lateral muestra:

- cantidad total de clientes;
- cantidad total de ítems;
- problemas de calidad pendientes;
- acceso a **Health overview**;
- filtro por categoría;
- resumen de servicios y alertas por cliente.

Selecciona cualquier cliente para ver sus categorías en el panel principal.

### Categorías e ítems

Presiona una categoría para desplegar sus ítems. En una fila puedes:

- abrir u ocultar credenciales, si eres admin;
- copiar la IP;
- consultar historial;
- clonar;
- editar;
- eliminar.

Al guardar una edición, la ventana de edición se cierra, la lista permanece
abierta y el registro modificado se resalta temporalmente.

El menú **...** del encabezado de cada categoría ofrece acciones masivas,
según tus permisos:

- **Bulk edit records**: reemplaza un valor exacto de un campo en todos los
  registros del cliente y categoría.
- **Replace credentials**: reemplaza un usuario o contraseña exacta en bloque.
- **Delete multiple records**: elimina varios registros tras escribir una
  confirmación.

Las dos primeras muestran antes cuántos registros coinciden y todas quedan
registradas en auditoría.

El botón **Columns** permite ocultar o mostrar columnas de la tabla.

## Crear o editar registros

La opción **New record** está disponible para administradores.

1. Selecciona o crea el cliente.
2. Selecciona o crea la categoría.
3. Completa los campos del registro.
4. Para licencias, registra tipo, proveedor, sucursal, serial/licencia,
   cantidad y vencimiento.
5. Guarda el registro.

Las categorías y tipos personalizados quedan disponibles a partir de los datos
existentes.

## Credenciales

Sólo administradores pueden guardar o revelar credenciales.

- Las contraseñas aparecen ocultas inicialmente.
- Utiliza el icono del ojo para mostrarlas.
- Utiliza copiar para enviarlas al portapapeles.
- Cierra el detalle cuando termines.

Cada revelado o modificación queda registrado en auditoría.

### Credenciales de dominio

Debajo del nombre de cada cliente aparece el bloque **Domain** con el dominio,
el usuario y la contraseña de dominio, visibles sin expandir columnas. La
contraseña permanece oculta hasta que usas el ojo o copiar. Con permiso para
editar credenciales, **Edit** (o **Add**) abre el formulario; dejar la
contraseña vacía conserva la actual. Requiere acceso a la categoría Servers.

## Expiration alerts

El panel muestra licencias vencidas o próximas a vencer según el umbral y estado
seleccionados.

- Presiona una alerta para ir al registro.
- Usa **View all** para consultar todos los resultados.
- Corrige fecha, proceso u otros campos desde la edición.

## Data Quality Issues

Muestra licencias con información importante faltante. Selecciona una incidencia
para navegar al ítem relacionado.

La incidencia se marcará como resuelta durante la siguiente ejecución del
proceso de alertas después de corregir el registro.

## Health overview

Resume en una sola vista la salud de tus datos:

- vencimientos próximos en ventanas de 30, 31-60 y 61-90 días, y vencidos;
- problemas de calidad abiertos por severidad;
- clientes que requieren atención, ordenados por urgencia.

Selecciona un cliente de la lista para abrirlo. Está disponible para quienes
tengan permiso de ver calidad de datos o alertas, y para superusers.

## Funciones administrativas

### Email alerts

Configura activación, remitente, destinatarios y umbrales.

### Access Control

El superuser puede asignar roles, conceder permisos funcionales y definir qué
categorías puede ver o editar cada usuario. Puede permitir que otra cuenta
administre permisos, pero sólo un superuser puede modificar superusers. El
sistema no permite eliminar ni degradar al último superuser.

Para personalizar una cuenta:

1. Abre **Access Control**.
2. Selecciona su rol base.
3. Activa o desactiva permisos funcionales.
4. En **Category scope**, define qué secciones puede ver o editar.

Los cambios se guardan al presionar cada interruptor y se propagan
automáticamente mediante Realtime. Si la red bloquea Realtime, volver a iniciar
sesión fuerza la actualización.

Las plantillas `Viewer`, `Support`, `Renewals`, `Auditor` y `Admin` permiten
aplicar conjuntos de permisos rápidamente.

### Import / export

El botón **Data** permite exportar los registros visibles a CSV. Si también
tienes permiso para crear registros, puedes importar un CSV con validación,
vista previa y omisión de duplicados. Las credenciales nunca forman parte del
archivo.

### Audit logs

Consulta inicios y cierres de sesión, modificaciones, roles y accesos a
credenciales. Los registros se conservan durante 15 días.

## Tema visual

El interruptor de luna/sol cambia entre modo oscuro y claro. El modo oscuro es
el valor predeterminado y la selección se guarda por usuario.

## Uso móvil

En teléfonos:

- la barra administrativa se presenta como una fila compacta de iconos;
- el contenido aparece en una sola columna;
- las tablas ocultan información secundaria o permiten desplazamiento;
- los formularios y modales utilizan desplazamiento vertical interno.

Los iconos del encabezado incluyen una descripción accesible y un título para
identificar su función.
