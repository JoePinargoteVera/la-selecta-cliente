# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Administradores que configuran empresas, SRI, catálogos, roles y usuarios.
- Personal de facturación, inventario y contabilidad que opera ventas, compras, cartera, pagos y reportes según permisos.
- Clientes receptores que necesitan validar su correo y consultar sus propios comprobantes electrónicos autorizados.

## Product Purpose

La Selecta centraliza la operación de una tercena y despensa: venta, facturación electrónica ecuatoriana, inventario, caja y abastecimiento. El sistema debe permitir emitir comprobantes, seguir su autorización ante el SRI y administrar los efectos en inventario, cuentas por cobrar y cuentas por pagar.

## Positioning

La autorización tributaria, el documento comercial y sus efectos operativos permanecen conectados dentro del mismo flujo y separados por empresa y permisos.

## Operating Context

- Empresas ecuatorianas emiten facturas electrónicas en ambientes de pruebas o producción del SRI.
- Los usuarios internos trabajan con roles y permisos explícitos.
- Las facturas autorizadas se entregan al cliente por correo con RIDE PDF y XML autorizado.
- Un cliente crea su cuenta con los datos registrados por el emisor, confirma su correo e inicia sesión para consultar sus documentos.
- Los comprobantes de consumidor final se verifican públicamente mediante su clave de acceso.

## Capabilities and Constraints

- Angular 21 en el cliente y Laravel 12 con PostgreSQL en el servidor.
- La API vuelve a comprobar permisos y aislamiento por empresa; ocultar una opción en la interfaz no es un control de seguridad suficiente.
- Solo los comprobantes autorizados pueden enviarse, descargarse o mostrarse en el portal.
- El correo automático se envía una sola vez tras la autorización y los usuarios autorizados pueden solicitar reenvíos posteriores.
- La recuperación de contraseña de usuarios internos usa un enlace por correo válido 60 minutos.
- La consulta por identificación nunca entrega documentos hasta validar el correo asociado.

## Brand Commitments

- Nombre del producto: La Selecta, tercena y despensa.
- Idioma principal: español.
- El portal público comparte la identidad azul tinta y cereza, las fuentes locales Manrope y DM Sans y los iconos SVG Lucide.
- El rediseño abarca la aplicación web. La expansión y el colapso por hover del sidebar se conservan.
- La interfaz usa CSS nativo, variables semánticas y componentes compartidos, sin Tailwind.

## Evidence on Hand

- Manual funcional en `docs/MANUAL_DE_USUARIO.md`.
- Tokens, temas y componentes de interfaz existentes en `src/styles.css` y `src/app/layout`.
- Flujo SRI, XML, estados, instantáneas e idempotencia implementados en el servidor.
- No existen testimonios, métricas comerciales ni recursos de marca adicionales que deban inventarse.

## Product Principles

- La seguridad se aplica en el servidor y se refleja con claridad en la interfaz.
- Contado es el comportamiento predeterminado; crédito y operaciones excepcionales requieren una decisión explícita.
- Los documentos autorizados son inmutables y sus correcciones conservan trazabilidad.
- Cada movimiento financiero debe poder conciliarse y auditarse.
- Los clientes solo pueden consultar documentos vinculados a una identidad y correo verificados.

## Accessibility & Inclusion

La navegación y los formularios deben funcionar con teclado, foco visible, mensajes de estado comprensibles y composición responsive para escritorio, tablet y móvil.
