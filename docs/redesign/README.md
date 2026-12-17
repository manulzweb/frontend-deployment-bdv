# GATE: OPEN 22 (rounds used up)

## Beca de tu Vida · Rediseño móvil

La aplicación interna conserva la identidad de Barranquilla. La influencia de Apple se concentra en la jerarquía, la agrupación de filas y las interacciones táctiles. Los textos de trabajo usan español de Colombia. El escudo y Volkswagen Serial proceden del proyecto. El paisaje del Magdalena se generó para esta propuesta. No se verificó su aprobación institucional.

El menú se abre desde la barra superior en teléfonos y tabletas. En el escritorio se mantiene la barra lateral. Las funciones sin ruta se agrupan en Próximamente. Se retiraron del encabezado el buscador decorativo y el indicador de notificaciones desactivado. Las búsquedas de los directorios funcionan en sus propias vistas. El cierre de un periodo solicita confirmación antes de llamar al mismo servicio. El tema sigue la preferencia del sistema.

## Ejecución

Desde la carpeta del proyecto, con Node 24, ejecutar `npm ci` y `npm run dev`. Abrir `http://localhost:5173/login`. Para iniciar una sesión se necesita la API original. El proxy de desarrollo apunta a localhost en el puerto 3002. La configuración alternativa está en .env.example.

Las comprobaciones de producción usaron `npm run typecheck`, `npm test` y `npm run build`. Pasaron 131 pruebas en 15 archivos. Para repetir las capturas en Linux, iniciar el servidor con `HOST=127.0.0.1 PORT=4177 npm start` tras compilar sin VITE_API_URL. En otro terminal, con Playwright para Python y Chromium en /usr/bin/chromium, ejecutar desde la raíz:

    mkdir -p docs/redesign/after
    python docs/redesign/browser-test.py after
    python docs/redesign/roles.py after

Estos scripts interceptan la API únicamente dentro de la prueba. Buscar ISSUE o ERROR en la salida. La tercera columna numérica de cada captura registra el exceso de ancho de la página en píxeles. No se incluyen cuentas de acceso ni datos operativos.

## Resultados

| Verificación | Antes | Después |
|---|---|---|
| Estudiantes a 390 px | La navegación ocupaba más de media pantalla y el primer registro quedaba fuera de vista. | Búsqueda, filtros y primer registro visibles. El registro abre la ficha con un toque. |
| Acciones en móvil | Tabla de estudiantes de 900 px de ancho mínimo. | Lista en una columna. Las tablas administrativas agrupan los datos por registro. |
| Cierre de periodo | La acción enviaba la solicitud inmediatamente. | Se muestra el código y se puede cancelar. |
| Taste layout en login | El verificador falló por falta del contenedor esperado. | Sin hallazgos en 390, 768, 820, 1024 y 1440 px. |

Se revisaron las 15 rutas a 320, 390, 768, 1024 y 1440 px con Chromium. Se verificó el envío de los campos del inicio de sesión, la búsqueda, el reinicio de filtros, el foco tras cerrar el menú, la conservación de la posición al cerrar la ficha, el rechazo local de un archivo inválido, la cancelación del cierre, el alcance mostrado para supervisor y operador y el error del resumen. Los registros, instituciones y cifras son simulados. Algunas capturas posteriores incluyen más datos de prueba para mostrar los estados con contenido.

El verificador de texto de Taste encontró cero errores y cero advertencias. La medición de rendimiento de login durante la iteración registró cero errores y cinco advertencias por carga de CPU, JavaScript y tamaño de imagen. El control final de Taste 2.5.1 dejó 22 observaciones sin exenciones. El detalle completo está en gate3.log. Las reglas de página promocional esperan navegación pública, un titular comercial, una acción dentro de la ilustración, una animación y secciones de pantalla completa. Se priorizó el acceso directo al formulario. La ilustración de fondo se ve en las capturas aunque el control no la reconoce. Hay una alerta de foco en el CSS de un recortador de imágenes del SDK que no aparece en el formulario.

No se certificó WCAG AA ni se comprobó el backend real, la entrega de correos o códigos, la importación remota de Excel, las escrituras persistentes o los permisos del servidor. El modelo de calificación sigue pendiente de implementación en el proyecto original.
