# Sistema visual ERP

La administración, el portal de clientes y las rutas públicas comparten `src/erp-design.css`, importado por `src/styles.css`. El ámbito `body.erp-app` permite aplicar los componentes compartidos por encima de las reglas locales de presentación de Angular.

## Reglas de continuidad

- Tipografía: Source Sans 3, con Segoe UI y sans-serif como respaldo. Texto de registros de 15 px; metadatos y encabezados de 13 px. Pesos 500–650 y números tabulares.
- Superficies: fondos neutros y paneles del mismo tema. `inverse-surface` no se usa para paneles, tarjetas ni fondos de modal. Separar grupos mediante espacio y divisores interiores; evitar paneles anidados con borde y sombra simultáneos.
- Cabeceras: `page-heading`, título y descripción a la izquierda; acciones a la derecha, reordenadas en móvil. Los resúmenes sencillos usan `erp-metrics`.
- Botones: variantes `ui-button`. La consulta de un registro usa `visibility` y un nombre accesible explícito. Las flechas se reservan para navegación direccional.
- Tablas: `ui-table` dentro de `ui-table-region`. No definir otra presentación de celdas en los componentes. Las columnas numéricas comparten `numeric` en cabecera y celdas.
- Adaptación: cada celda tiene `data-label` con su encabezado; los encabezados dinámicos usan `[attr.data-label]`. A menos de 64 rem disponibles en el contenedor, las filas se reorganizan en registros con etiquetas. Se conservan datos, entradas y acciones. Las celdas con `colspan` siguen ocupando todo el ancho.
- Modales: `ui-modal-backdrop` o `ui-scrim`, con `--modal-scrim` derivado del fondo activo. El desenfoque acompaña el tema. Usar foco contenido y cierre mediante teclado.
- Estados: conservar los colores semánticos de éxito, advertencia y error; el color no reemplaza la etiqueta textual.

## Verificación de esta revisión

Se comprobaron ocho rutas representativas con datos simulados en navegador: `/login`, `/register`, `/portal`, `/products`, `/categories`, `/customers`, `/purchases` y `/portal/documents`. Las 48 combinaciones de ruta, anchos de 390/768/1366 px y tema claro/oscuro no presentaron desbordamiento horizontal del documento. Esto cubre las familias visuales; no equivale a verificar todos los estados de negocio con datos reales.

Las capturas están en `output/playwright/erp-*` desde la raíz del repositorio. El detector estático de diseño funcionó en modo reducido por ausencia de sus analizadores opcionales; no se utiliza como prueba de contraste completa.

La continuación verificó 30 combinaciones adicionales de CxP, pagos salientes, roles/permisos, configuración e Inventario con su modal. Se corrigió el ancho mínimo local de Proveedor en pagos salientes: a 390 px, el contenedor y su contenido miden ambos 366 px. El modal confirmó fondo claro/oscuro según el tema, ancho completo en móvil y cierre con Escape. Compilación de producción correcta y 131 pruebas existentes aprobadas en la revisión de las plantillas.
