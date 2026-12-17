# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Principal: el equipo de la Secretaría Distrital de Educación de Barranquilla** (roles Administrador y Supervisor). Configura IES, programas y periodos; revisa el riesgo; aprueba o rechaza los planes de condonación; consulta y exporta los reportes consolidados. El usuario lo confirmó como el usuario prioritario el 15-12-2026.
- **Secundario: el Operador IES**, funcionario de cada universidad asignado al programa. Carga y edita beneficiarios (uno a uno o por Excel), registra el seguimiento de cada periodo y ejecuta el cierre de periodo de su IES.
- **Previstos para más adelante:** Estudiante o becario (autorreportes y evidencias) y Consulta o Auditor (solo lectura).

## Product Purpose

Plataforma de seguimiento del programa de becas "Beca de tu Vida", de la Secretaría Distrital de Educación de Barranquilla. Reemplaza una ficha de notas rígida, pensada para una sola universidad, por un modelo de calificación configurable por IES y por programa. Así los operadores registran las notas reales y la Secretaría puede comparar entre IES.

El éxito tiene dos partes:

- Datos académicos confiables, sin que los operadores tengan que adaptar las notas.
- Rendición de cuentas completa: el cumplimiento de cada beneficiario y exportaciones con el formato institucional.

## Positioning

"La plataforma se adapta a la estructura de cada IES y normaliza internamente para poder comparar" (`bdv-backend/docs/diseno-funcional-v1.0.md`, sección 2.2). Principio rector: configuración sobre código. Una universidad, un tipo de calificación o una regla de promoción nueva se crean desde la interfaz, sin el equipo de desarrollo.

## Operating Context

- Es un panel web interno, en español (`lang="es"`), detrás de un inicio de sesión. No hay registro público: el administrador crea las cuentas.
- **Flujos:**
  - Configurar IES, programas y modelo de calificación.
  - Gestionar el periodo académico: apertura, solicitud y aprobación del cierre por IES, reapertura con motivo.
  - Dar de alta beneficiarios, uno a uno o por Excel (`public/beneficiarios-plantilla.xlsx`), y cambiarles el estado.
  - Consultar la bitácora de cambios.
  - Generar reportes y exportaciones.
- La zona horaria es Colombia (`America/Bogota`).
- La fuente funcional es `bdv-backend/docs/diseno-funcional-v1.0.md`.

## Capabilities and Constraints

- **Stack:** React Router 8, Vite y Tailwind CSS 4. Consume una API NestJS bajo `/api/v1`.
- **Listas:** todas vienen paginadas (como máximo 100 registros por página).
- **Identificadores:** los UUID no se muestran en tablas ni pantallas, se muestra el nombre. En las URL sí van. Lo decidió el usuario el 15-12-2026.
- **Bajas:** nada se borra. Una baja es un cambio de estado con motivo y queda en la bitácora.
- **Terminología:** IES (institución de educación superior), beneficiario o becario, periodo académico, corte, plan de condonación, semáforo de riesgo.
- **Decisión abierta del equipo:** si las vistas se filtran o no según los permisos del rol. El backend autoriza cada llamada en cualquier caso.

## Brand Commitments

- **Manual obligatorio:** el panel debe seguir el Manual de Identidad Visual (MIV) de la Alcaldía de Barranquilla. Se adoptó con el Decreto 0509 de 2024 bajo la Ley 2345 de 2023 ("Chao marcas de gobierno") y rige desde el 5 de junio de 2024.
- **Fuente de marca:** el archivo de Figma "Becas-Universidades" (https://www.figma.com/design/5zXXKB71dU1K21JYpTWVlI/Becas-Universidades?node-id=11-1758). Allí están la paleta, la tipografía, el escudo "Premio del Patriotismo", las retículas y el tablero "Fundamentos y componentes", con modo claro y oscuro.
- **Paleta oficial (coincide con `app/app.css`):** azul `#142334`, verde `#279B48`, amarillo `#FFEA00` y fondo gris claro `#F3F6F8`.
- **Tipografía (MIV, confirmada en los PDF del manual):** la tipografía principal de la Alcaldía es Volkswagen Serial (SoftMaker), y con ella está construido el logotipo. Arial se reserva para documentos oficiales: decretos, resoluciones, actas, memorandos y correspondencia. La Alcaldía autorizó usar Volkswagen Serial en este panel. Para servirla en la web se necesitan sus archivos (`.woff2` u `.otf`) dentro de `public/fonts/`. Cuando estén, reemplaza a Fredoka e Inter. Mientras tanto se usa Arial como respaldo.
- **Manuales en PDF:** `ab2026-manual-de-identidad-version2` y `MANUAL-IDENTIDAD-VISUAL-ALCALDÍA-BAQ-ANEXO-SOCIALIZACIÓN`, que el equipo tiene en copia local.
- **Imágenes:** el escudo en sus versiones azul, verde, blanca y de contorno; el logo de la Secretaría (`public/imgs/logo_sed.png`) y la marca de la ciudad en el menú (`public/dashboard/barranquilla.svg`).
- **Restricción de la Ley 2345 de 2023:** no usar marcas ni eslóganes de la administración de turno.

## Evidence on Hand

- **Recursos gráficos:** el escudo, el logo de la Secretaría y los íconos del panel (`public/dashboard/*.svg`). También hay pantallas de referencia de Figma para el inicio de sesión en `public/figma-login/`.
- **Datos:** la base de desarrollo solo tiene datos de prueba (IES y beneficiarios "QA …"). No hay datos reales, testimonios ni cifras del programa, así que no deben inventarse.

## Product Principles

1. **Exactitud antes que velocidad:** la nota registrada es la nota real de la IES.
2. **Trazabilidad:** todo cambio sensible lleva motivo y queda en la bitácora.
3. **Configuración sobre código:** lo que cambia entre IES se configura desde la interfaz.
4. **El lenguaje del programa, no el del sistema:** nombres en lugar de identificadores, y estados y mensajes en español claro.
5. **Supervisión de conjunto:** la Secretaría compara IES y detecta riesgos; el operador trabaja solo sobre su IES.

## Accessibility & Inclusion

Nivel WCAG 2.1 AA, que es lo que exige a las entidades públicas la Resolución 1519 de 2020 de MinTIC. El usuario lo confirmó el 15-12-2026.
