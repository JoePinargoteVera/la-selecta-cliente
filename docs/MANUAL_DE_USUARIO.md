# Manual de usuario de The Precision

Versión funcional documentada: septiembre de 2026.

Este manual explica la operación cotidiana del sistema de facturación, sus variantes y los controles que dependen del rol. Los nombres de botones y módulos corresponden a la interfaz actual.

## 1. Conceptos esenciales

Antes de operar conviene distinguir estos elementos:

- **Empresa:** emisor tributario. Contiene RUC, razón social, ambiente SRI y reglas de venta a crédito.
- **Rol:** conjunto de permisos asignado a un usuario. Un rol determina qué módulos puede ver y qué acciones puede ejecutar.
- **Cliente o proveedor:** tercero con el que se registra una venta, compra, cobro o pago.
- **Producto:** artículo que controla existencias. **Servicio:** concepto facturable que no mueve inventario.
- **Factura al contado:** se registra pagada al emitirse y no crea saldo pendiente en CxC.
- **Factura a crédito:** crea una cuenta por cobrar con vencimiento. Solo está disponible cuando el administrador permite ventas a crédito y existen plazos activos.
- **Compra:** documento del proveedor. Al recibirla aumenta inventario y, si queda saldo, genera una cuenta por pagar.
- **CxC:** cuentas por cobrar a clientes.
- **CxP:** cuentas por pagar a proveedores.
- **Referencia de pago:** dato externo que permite conciliar el movimiento, por ejemplo número de transferencia, comprobante bancario, lote de tarjeta o número de cheque. No debe usarse para notas generales.

## 2. Ingreso, sesión e invitaciones

### 2.1 Crear la primera cuenta

El registro inicial crea una empresa nueva y convierte al usuario en administrador de esa empresa. No es posible escoger una empresa ajena ni asignarse un rol arbitrario durante el registro.

1. Abra **Crear cuenta**.
2. Registre nombre, correo, contraseña, nombre de empresa y RUC.
3. Envíe el formulario.
4. El sistema inicia la sesión y crea el contexto de la empresa.

Si el RUC, correo u otro dato no es válido, corrija los campos marcados antes de reenviar.

### 2.2 Iniciar y cerrar sesión

1. Ingrese correo y contraseña en **Iniciar sesión**.
2. Use el icono de salida en la barra superior para cerrar la sesión.

Cerrar la pestaña no sustituye el cierre de sesión en equipos compartidos.

### 2.3 Invitar a otro usuario

Solo un administrador puede administrar usuarios, invitaciones y roles.

1. Entre a **Roles y permisos**.
2. Cree o seleccione el rol que tendrá la persona.
3. Genere la invitación para su correo.
4. La persona abre el enlace, completa sus datos y acepta la invitación.
5. Revise que el usuario aparezca activo y con el rol correcto.

Una invitación vencida o revocada no puede reutilizarse; genere una nueva.

### 2.4 Perfil y cambio de contraseña

Todos los usuarios internos pueden abrir **Mi cuenta > Perfil y seguridad** sin requerir permisos administrativos.

En **Datos del perfil** puede corregir su nombre y correo de inicio de sesión. El correo debe ser único. En **Cambiar contraseña** debe escribir la contraseña actual, una nueva de al menos ocho caracteres y su confirmación. Al completar el cambio, el sistema revoca las sesiones existentes y solicita iniciar sesión nuevamente.

### 2.5 Recuperar una contraseña olvidada

1. En la pantalla de inicio, pulse **¿Olvidaste tu contraseña?**.
2. Escriba el correo de su cuenta.
3. Revise la bandeja de entrada y, si es necesario, spam o correo no deseado.
4. Abra el enlace y registre la nueva contraseña.

El enlace vence a los **60 minutos**, es de un solo uso y deja de ser válido después de restablecer la contraseña. Por seguridad, la pantalla siempre presenta una respuesta genérica y no confirma si un correo pertenece o no a una cuenta.

## 3. Navegación y comportamiento responsive

En escritorio, el sidebar se muestra como una barra lateral compacta y se expande al enfocarlo o pasar el puntero. Los grupos organizan Ventas, Operación, Análisis y Administración.

En teléfono o tablet:

1. Pulse el icono de The Precision situado al inicio de la barra superior.
2. Se abrirá el sidebar desde el lado izquierdo.
3. Seleccione el módulo; el sidebar se cerrará al navegar.
4. También puede cerrarlo con el botón **Cerrar**, con Escape o pulsando fuera del panel.

No existe una barra de navegación inferior. El sidebar solo muestra destinos permitidos para la sesión actual.

## 4. Roles, permisos y acceso denegado

El sistema aplica permisos en dos capas:

- La interfaz oculta destinos y acciones no autorizados.
- La API vuelve a validar cada operación, incluso si alguien intenta escribir la URL o enviar una petición manualmente.

Cuando un usuario intenta entrar directamente a un módulo no autorizado, verá **No tienes acceso**. La solución es solicitar al administrador el permiso correspondiente; recargar la página no cambia el rol.

### 4.1 Perfiles predeterminados

| Perfil | Uso esperado | Alcance principal |
|---|---|---|
| Administrador | Configuración y control total | Todos los módulos, roles, auditoría y parámetros de empresa |
| Facturador | Venta y cobro | Facturas, lectura/creación de clientes, lectura de productos y categorías, cobros y CxC |
| Gestor de Inventario | Existencias y recepción | Productos, movimientos, inventario y recepción/devolución de compras |
| Contador | Cartera, obligaciones y análisis | Lectura de facturas, CxC, CxP, compras, gastos, pagos y reportes |

De forma predeterminada, el **Facturador puede consultar productos para venderlos, pero no puede crearlos**, y tampoco puede entrar a Reportes. El administrador puede crear roles distintos o modificar permisos según la política de la empresa.

### 4.2 Cómo diseñar un rol

1. Entre a **Roles y permisos**.
2. Cree el rol con nombre y descripción claros.
3. Active únicamente permisos necesarios para el trabajo real.
4. Guarde los cambios.
5. Asigne el rol al usuario.
6. Compruebe con ese perfil los módulos visibles y una acción de escritura representativa.

Los permisos `.read` permiten consultar; `.create`, `.update`, `.delete`, `.pay`, `.issue`, `.reverse` y similares habilitan acciones específicas. Conceder lectura de un módulo no concede automáticamente creación o edición.

## 5. Configuración inicial recomendada

Realice estos pasos antes de emitir la primera factura:

1. Empresa y ambiente.
2. Impuestos.
3. Formas de pago.
4. Plazos de crédito, si se usarán.
5. Bodegas.
6. Secuenciales.
7. Certificado digital.
8. Roles y usuarios.
9. Clientes, proveedores, categorías y productos.

### 5.1 Empresa

En **Configuración > Empresa** registre razón social, nombre comercial, RUC, correo, teléfono y dirección matriz.

El ambiente también se administra aquí:

- **Pruebas:** permite comprobar la integración sin producir comprobantes tributarios válidos.
- **Producción:** envía comprobantes reales al SRI.

La opción separada **Ambiente** no existe porque duplicaba el acceso a Empresa.

#### Permitir ventas a crédito

- Desactivada: todas las nuevas facturas se fuerzan al contado y se registran pagadas.
- Activada: la factura sigue siendo al contado por defecto. El usuario con permiso de facturación decide expresamente si la venta será a crédito.
- Consumidor final: no se ofrece crédito; la operación se mantiene al contado.

### 5.2 Impuestos

1. Abra **Configuración > Impuestos**.
2. Registre nombre, porcentaje y código SRI.
3. Use el interruptor **Disponible para usar**.
4. Guarde.

Desactivar un impuesto evita seleccionarlo en nuevos registros, pero conserva el historial. No cambie el significado de un impuesto usado; cree otro cuando la tarifa o tratamiento tributario sea diferente.

### 5.3 Formas de pago

En **Configuración > Pagos**, registre las formas que estarán disponibles al facturar y su código SRI. Los códigos disponibles incluyen efectivo, compensación, débito, dinero electrónico, prepago, crédito, transferencias/otros con sistema financiero y endoso.

Una forma inactiva no aparece en nuevas facturas, aunque permanece en documentos históricos.

### 5.4 Plazos de crédito

1. En **Configuración > Pagos**, ubique los plazos.
2. Defina un nombre comprensible, por ejemplo **15 días**, **30 días** o **60 días**.
3. Indique el número de días.
4. Active el plazo y guarde.

El administrador define los plazos. El facturador elige uno activo únicamente cuando marca **Venta a crédito**. Contado continúa siendo el valor predeterminado.

### 5.5 Bodegas

1. Abra **Configuración > Bodegas**.
2. Registre código único, nombre y ubicación opcional.
3. Active **Disponible para movimientos**.
4. Guarde.

Una bodega inactiva conserva sus movimientos, pero no se ofrece en nuevas compras. Seleccione cuidadosamente la bodega al recibir una compra: allí ingresarán las existencias.

### 5.6 Secuenciales

Configure tipo de documento, establecimiento, punto de emisión y siguiente secuencial. Evite disminuir un secuencial que ya se utilizó. La numeración tributaria debe ser única dentro del establecimiento y punto de emisión.

### 5.7 Certificado digital

1. Seleccione el archivo `.p12` o `.pfx`.
2. Registre alias opcional, contraseña y, si corresponde, clave privada.
3. Indique si contiene la cadena completa.
4. Active el certificado al registrar si será el vigente.
5. Guarde y revise la fecha de vencimiento mostrada.

No comparta la contraseña del certificado. Reemplace el certificado antes de que expire y compruebe una emisión en Pruebas antes de pasar a Producción.

## 6. Clientes y proveedores

### 6.1 Crear un cliente

1. Entre a **Clientes** y pulse **Nuevo cliente**.
2. Seleccione Cédula, RUC o Pasaporte.
3. Registre identificación, nombre o razón social, correo, teléfono y dirección según corresponda.
4. Guarde.

Antes de duplicar un tercero, búsquelo por identificación o nombre. El correo es importante si se enviarán comprobantes electrónicos.

### 6.2 Crear un proveedor

Use **Proveedores > Nuevo proveedor**. El proceso es equivalente al de clientes, pero el registro queda disponible para compras, gastos y CxP.

Un mismo tercero puede tener función comercial de cliente, proveedor o ambas según los datos almacenados.

### 6.3 Editar o desactivar

Abra el detalle, habilite la edición del campo permitido y guarde. La eliminación lógica o desactivación conserva documentos históricos. Un usuario con solo lectura verá el detalle, pero no podrá guardar cambios.

## 7. Categorías, productos e inventario

### 7.1 Categorías

Las categorías agrupan productos para consulta y reportes.

1. Entre a **Categorías**.
2. Cree nombre y descripción.
3. Mantenga activa la categoría que se usará en registros nuevos.

### 7.2 Crear un producto o servicio

1. Entre a **Productos > Nuevo producto**.
2. Elija **Producto** si controla existencias o **Servicio** si no las controla.
3. Registre código, nombre, categoría, precio, costo e impuesto.
4. Active **Precio incluye impuesto** solo cuando el precio capturado ya contiene el tributo.
5. Guarde.

Un Facturador sin `products.create` puede seleccionar productos al facturar, pero si intenta abrir `/products/new` verá la pantalla de acceso restringido y la API rechazará cualquier creación.

### 7.3 Movimientos de inventario

Desde el detalle del producto o Inventario se pueden registrar, según permisos:

- **Entrada:** aumenta existencias por una causa distinta a recepción de compra.
- **Salida:** disminuye existencias por ajuste operativo autorizado.
- **Ajuste:** corrige la cantidad conforme a un conteo o regularización.
- **Movimiento entre bodegas:** traslada sin cambiar el total consolidado.

Registre una referencia y motivo verificables. No utilice ajustes para reemplazar el flujo normal de compras o ventas.

### 7.4 Recepción y venta de existencias

Una compra solo aumenta inventario cuando se recibe. Una factura emitida descuenta existencias de productos controlados. Los servicios no generan movimientos. Si no hay disponibilidad suficiente, corrija la bodega, reciba la compra pendiente o ajuste con autorización.

## 8. Facturación

### 8.1 Flujo al contado

1. Entre a **Facturas > Nueva factura**.
2. Seleccione cliente o consumidor final.
3. Confirme fecha y datos del comprobante.
4. Agregue productos o servicios y cantidades.
5. Revise descuentos, impuestos y total.
6. Mantenga **Venta a crédito** desactivada.
7. Seleccione la forma de pago.
8. Decida si se emitirá al SRI inmediatamente.
9. Guarde.

La venta al contado se registra pagada. Si las ventas a crédito están deshabilitadas, este comportamiento es obligatorio.

### 8.2 Flujo a crédito

La opción aparece solo si la empresa permite crédito, el cliente no es consumidor final y el usuario puede facturar.

1. Active **Venta a crédito**.
2. Seleccione un plazo definido por el administrador.
3. Revise los días y la fecha de vencimiento calculada.
4. Complete la factura y guarde.

La factura nace pendiente y crea la CxC correspondiente. No marque crédito para una venta ya pagada; eso distorsiona la cartera.

### 8.3 Consumidor final

Use consumidor final únicamente cuando la normativa y el monto permitan no identificar al comprador. El sistema impide tratarlo como venta a crédito. Para una factura nominativa, seleccione o cree el cliente correcto.

### 8.4 Emitir ahora o guardar

- **Emitir al SRI activado:** guarda e inicia firma y envío si el usuario posee `documents.issue`.
- **Desactivado:** conserva el documento para revisión o emisión posterior, según su estado y permisos.

Antes de emitir revise RUC, ambiente, certificado, secuencial, cliente, totales e impuestos. Una factura emitida no debe corregirse como si fuera un borrador.

### 8.5 Estados SRI

El procesamiento puede mostrarse como en cola, procesando, recibida, pendiente, autorizada, rechazada o fallida.

- **Autorizada:** el SRI aceptó el comprobante. Puede generarse el RIDE desde el XML autorizado.
- **Rechazada:** revise los mensajes del SRI, corrija la causa permitida y use reintento.
- **Fallida:** existe un problema técnico; compruebe certificado, conectividad y configuración antes de reintentar.
- **En proceso:** espere y actualice el estado; no duplique la factura.

Las operaciones usan claves de idempotencia para reducir duplicados, pero el usuario también debe evitar pulsar repetidamente o crear otro documento para la misma venta.

### 8.6 Envío automático y reenvío por correo

Cuando el SRI autoriza una factura de cliente identificado y el cliente tiene un correo válido, el sistema crea una entrega automática. El mensaje adjunta:

- El **RIDE en PDF**, como representación legible del comprobante.
- El **XML autorizado**, que contiene el estado, número y fecha de autorización junto con el comprobante electrónico.

El envío automático se registra una sola vez aunque el proceso SRI se reintente. Si el cliente no recibe el mensaje, un usuario con permiso `documents.send` puede abrir el detalle de la factura y pulsar **Reenviar por correo**. El reenvío solo se habilita cuando la factura está autorizada, no es consumidor final y existe correo del cliente.

No confunda el XML generado o firmado antes del envío con el XML autorizado: para el correo y el portal siempre se usa la respuesta definitiva del SRI.

### 8.7 Anulación

La anulación requiere permiso y una razón. Al anular, el sistema conserva trazabilidad, revierte los efectos internos que correspondan y marca cartera/inventario conforme al estado del documento. La anulación interna no sustituye los procedimientos tributarios externos que correspondan ante el SRI.

## 9. Cuentas por cobrar y cobros

### 9.1 Leer la cartera

En **Cartera y cobros** encontrará saldos pendientes, parciales, pagados, vencidos y anulados, además del envejecimiento por rangos de días.

- **Pendiente:** no tiene cobros aplicados.
- **Parcial:** tiene abonos y conserva saldo.
- **Pagada:** saldo igual a cero.
- **Vencida:** saldo pendiente después de la fecha de vencimiento.
- **Anulada:** obligación sin cobro por anulación.

### 9.2 Registrar un cobro

1. Pulse **Registrar cobro**.
2. Seleccione cliente y fecha.
3. Agregue uno o varios medios: efectivo, transferencia, tarjeta, cheque u otro.
4. Indique el importe de cada medio.
5. Complete **Referencia** cuando exista un identificador externo.
6. Aplique el total a una o varias cuotas/facturas.
7. Verifique **Cobrado**, **Aplicado** y **Diferencia**.
8. Guarde.

La referencia recomendada es el número de transferencia, depósito, cheque, voucher o lote. Para efectivo puede dejarse vacía o usarse el número de recibo interno si la empresa lo controla. Las observaciones explicativas pertenecen a **Notas**.

### 9.3 Anticipos y diferencias

Si el valor cobrado es mayor que lo aplicado, active **Permitir saldo no aplicado como anticipo**. El sistema conservará la diferencia como crédito del cliente para aplicarla posteriormente. Si no se activa, cobrado y aplicado deben coincidir.

### 9.4 Aplicar un anticipo existente

Seleccione el crédito disponible, la cuenta por cobrar y el importe a aplicar. Nunca aplique más que el crédito disponible ni más que el saldo de la cuenta.

### 9.5 Reversar un cobro

Use reverso cuando el pago fue registrado por error, rechazado o devuelto. Registre una razón específica. El reverso restaura saldos y mantiene el movimiento original para auditoría; no elimine evidencias ni cree importes negativos para simularlo.

## 10. Compras y cuentas por pagar

El módulo contiene vistas de **Compras**, **CxP** y **Pagos**.

### 10.1 Registrar una compra

1. Abra **Compras y CxP** y cree una compra.
2. Seleccione proveedor, bodega, fecha de emisión y número del documento del proveedor.
3. Agregue líneas con producto, cantidad y costo.
4. Defina impuestos y vencimiento cuando corresponda.
5. Revise subtotal, impuestos y total.
6. Guarde.

La cantidad es el número de unidades recibidas o por recibir. El costo es el valor unitario de compra. La descripción identifica el producto o servicio y no reemplaza esos valores.

### 10.2 Recibir una compra

Guardar una compra no necesariamente mueve existencias. Use **Recibir** cuando la mercadería haya llegado y haya sido verificada.

1. Confirme la bodega.
2. Compare cantidades físicas con el documento.
3. Reciba la compra.
4. Verifique el aumento de inventario y el costo resultante.

No reciba dos veces. Si la mercadería no llegó, mantenga el documento pendiente según el flujo operativo.

### 10.3 CxP generada

Una compra con saldo crea una cuenta por pagar. La vista CxP muestra pendiente, parcial, pagada, vencida o anulada. El vencimiento determina el envejecimiento de la deuda.

### 10.4 Registrar un pago al proveedor

1. Seleccione proveedor y fecha.
2. Agregue uno o varios medios de pago e importes.
3. Escriba la referencia bancaria o documental.
4. Aplique importes a una o varias CxP.
5. Revise pagado, aplicado y diferencia.
6. Guarde.

Si se activa **Conservar diferencia como anticipo al proveedor**, el valor no aplicado queda disponible para obligaciones futuras. Sin esa opción, el total pagado debe conciliar con lo aplicado.

### 10.5 Devolución de compra

Use devolución cuando se devuelve mercadería recibida.

1. Seleccione la compra recibida.
2. Indique fecha, productos y cantidades.
3. Registre el motivo.
4. Confirme.

La devolución disminuye existencias y ajusta la obligación dentro de los límites válidos. No puede devolverse más de lo recibido ni repetir cantidades ya devueltas.

### 10.6 Adjuntos, cancelación y reversos

- Adjunte factura, XML, guía u otro respaldo permitido.
- Cancele una compra solo con razón y cuando el estado admita la operación.
- Reverse un pago de proveedor en vez de borrarlo; la CxP recuperará el saldo correspondiente.
- Mantenga los adjuntos mientras sean parte del soporte contable o tributario.

## 11. Gastos

Use Gastos para obligaciones operativas que no requieren el flujo de recepción de una compra de inventario.

1. Seleccione proveedor, categoría y centro de costo.
2. Registre número de documento, fechas, subtotal, impuesto y total.
3. Adjunte respaldo si dispone de permiso.
4. Active recurrencia solo para obligaciones repetitivas.
5. Guarde.

### 11.1 Pago y reverso

Registre importe, fecha, método y referencia. Un pago parcial conserva saldo; el pago total cierra el gasto. Use reverso con motivo cuando un pago sea inválido.

### 11.2 Recurrencias

Las frecuencias disponibles son semanal, mensual y anual. La recurrencia genera obligaciones futuras sin duplicarlas. Cancele la serie para detener futuras generaciones; esto no elimina gastos ya creados.

### 11.3 Cancelar un gasto

La cancelación requiere motivo y conserva trazabilidad. No se debe cancelar para ocultar un error de pago: en ese caso reverse el pago y corrija el documento según su estado.

## 12. Portal de comprobantes para clientes

El portal es público en su pantalla inicial, pero la lista de un cliente requiere validar el correo. Esta sesión es independiente de las cuentas internas de administración o facturación.

### 12.1 Cliente identificado

1. Abra **Portal de clientes** desde la pantalla de inicio.
2. Seleccione **Mis comprobantes**.
3. Ingrese la cédula o RUC y el mismo correo que el emisor registró en la ficha del cliente.
4. Pulse **Enviar enlace seguro**.
5. Abra el enlace recibido por correo dentro de los siguientes 60 minutos.
6. El portal mostrará únicamente facturas autorizadas asociadas simultáneamente con esa identificación y correo.
7. Descargue **RIDE PDF** o **XML autorizado** según corresponda.

El enlace de validación es de un solo uso. Al abrirlo crea una sesión temporal de hasta ocho horas en ese navegador. Use **Cerrar sesión** al terminar, especialmente en equipos compartidos. Si los datos no coinciden, el sistema mantiene una respuesta genérica para no revelar información de clientes.

### 12.2 Consumidor final

Las facturas de consumidor final no poseen un correo individual al cual vincular una sesión. Para consultarlas:

1. Seleccione **Consumidor final**.
2. Escriba los **49 dígitos** de la clave de acceso.
3. Verifique emisor, número, fecha y total.
4. Descargue el RIDE o XML autorizado.

La clave debe corresponder exactamente a una factura de consumidor final autorizada. Una factura en borrador, pendiente, rechazada o anulada no se publica.

## 13. Panel y reportes

El Panel resume el estado del negocio con indicadores del periodo. Reportes ofrece vistas de Ventas, Productos, Clientes, Proveedores, Gastos y Rentabilidad.

1. Seleccione Hoy, Ayer, Esta semana, Este mes, Trimestre, Año o un rango personalizado.
2. Aplique filtros avanzados cuando corresponda.
3. Cambie la vista de análisis.
4. Exporte únicamente si posee `reports.export`.

Los reportes reflejan documentos y estados registrados. Una factura anulada, un cobro reversado o una compra aún no recibida puede tener tratamiento distinto; revise el detalle antes de tomar decisiones.

## 14. Auditoría

Auditoría es exclusiva de administración. Permite filtrar eventos por acción, tabla y otros criterios. Use el registro para responder quién realizó un cambio, cuándo y sobre qué entidad.

La auditoría no sustituye los respaldos externos, pero no debe alterarse ni usarse como campo de notas.

## 15. Situaciones frecuentes

| Situación | Causa probable | Qué hacer |
|---|---|---|
| No aparece un módulo | El rol no tiene permiso | Solicitar revisión al administrador |
| Aparece “No tienes acceso” | Se intentó una ruta o acción no autorizada | Volver al panel; no insistir sin cambio de rol |
| No aparece Venta a crédito | Crédito deshabilitado, consumidor final o falta de plazos | Revisar Empresa, cliente y plazos activos |
| La factura se registró pagada | Se emitió al contado | Es el comportamiento esperado; no genera CxC |
| No puedo guardar un cobro/pago | Importe inválido o totales no conciliados | Usar valores mayores a cero y revisar aplicado/diferencia |
| No sé qué poner en Referencia | Falta identificador de conciliación | Usar transferencia, cheque, voucher, depósito o recibo |
| No aparece una bodega | Está inactiva o el rol no permite consultarla | Activarla en Configuración o revisar permisos |
| El inventario no aumentó | La compra solo fue guardada | Ejecutar Recepción tras verificar mercadería |
| SRI rechazó la factura | Datos tributarios, firma o secuencial inválidos | Leer el mensaje, corregir la causa y reintentar |
| El RIDE no refleja autorización | El XML aún no está autorizado | Actualizar estado SRI y esperar autorización |
| Hay un pago duplicado | Se reenvió una operación o se creó otra | No crear más; revisar auditoría y reversar el incorrecto |

## 16. Lista de control operativa

### Antes de facturar

- Empresa, ambiente, certificado y secuencial correctos.
- Cliente e identificación verificados.
- Productos, precios, impuestos y existencias revisados.
- Contado por defecto; crédito solo por decisión expresa.
- Forma de pago y totales conciliados.

### Antes de recibir una compra

- Proveedor y documento correctos.
- Bodega física confirmada.
- Cantidades y costos comparados con la mercadería.
- Impuestos y total revisados.

### Antes de registrar un cobro o pago

- Tercero correcto.
- Fecha e importes mayores a cero.
- Referencia externa capturada cuando existe.
- Aplicaciones seleccionadas.
- Diferencia igual a cero o anticipo activado conscientemente.

### Al finalizar el día

- Revisar facturas pendientes/rechazadas por el SRI.
- Conciliar cobros y pagos con bancos, caja y tarjetas.
- Revisar vencimientos próximos de CxC y CxP.
- Confirmar recepciones y devoluciones del día.
- Investigar reversos, cancelaciones o accesos inusuales en Auditoría.

## 17. Glosario breve

- **Aplicación:** parte de un cobro o pago asignada a una obligación concreta.
- **Anticipo:** valor recibido o entregado que aún no se aplica completamente.
- **Idempotencia:** protección que evita repetir una operación idéntica por reenvíos técnicos.
- **RIDE:** representación impresa de un comprobante electrónico.
- **Secuencial:** número correlativo del comprobante.
- **Tenant o empresa:** frontera que separa los datos de cada organización.
- **XML autorizado:** comprobante electrónico aceptado por el SRI y fuente oficial del RIDE.
