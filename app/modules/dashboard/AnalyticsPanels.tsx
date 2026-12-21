import type { demoDetails } from "./dashboardDemo";
import { CalculationHelp } from "./CalculationHelp";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { DashboardAnalytics } from "./dashboardService";

const fmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const ratio = (n: number, total: number) => (total ? (n * 100) / total : null);
const percent = (n: number | null) =>
  n == null ? "Sin datos" : fmt.format(n) + "%";
const colors = [
  "var(--chart-2)",
  "var(--chart-7)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
const levels = ["Mínimo", "Bajo", "Moderado", "Alto", "Sin información"];
const dimensions = {
  ACADEMIC: "Académico",
  WELLBEING: "Bienestar",
  LIFE_PROJECT: "Proyecto de vida",
  CONDONATION: "Condonación",
};

function Meter({
  value,
  color,
  max = 100,
}: {
  value: number | null;
  color: string;
  max?: number;
}) {
  return (
    <div className="metric-meter">
      <span aria-hidden="true">
        <i
          style={{
            width: Math.min(100, Math.max(0, ((value ?? 0) / max) * 100)) + "%",
            background: color,
          }}
        />
      </span>
      <b>{percent(value)}</b>
    </div>
  );
}

function Panel({
  title,
  help,
  subtitle,
  action,
  to,
  detail,
  children,
}: {
  title: string;
  help: string;
  subtitle: string;
  action: string;
  to?: string;
  detail?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <article className="analysis-panel">
      <div className="flex items-center gap-1">
        <h2>{title}</h2>
        <CalculationHelp title={title} description={help} />
      </div>
      <p>{subtitle}</p>
      <div className="analysis-body">{children}</div>
      {to ? (
        <Link to={to}>{action} →</Link>
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            {action} {open ? "↑" : "→"}
          </button>
          <p id={id} hidden={!open}>
            {detail}
          </p>
        </>
      )}
    </article>
  );
}

export function AnalyticsPanels({
  data,
  preview,
}: {
  data: DashboardAnalytics;
  preview?: typeof demoDetails;
}) {
  const { beneficiaries, risk, tracking, plans } = data;
  const total = beneficiaries.total;
  const counts = ["MINIMAL", "LOW", "MODERATE", "HIGH"].map(
    (key) => risk.byLevel[key] ?? 0,
  );
  counts.push(Math.max(0, total - counts.reduce((a, b) => a + b, 0)));
  let end = 0;
  const stops = counts.map((count, i) => {
    const start = end;
    end += ratio(count, total) ?? 0;
    return colors[i] + " " + start + "% " + end + "%";
  });
  const assessed = tracking.passed + tracking.atRisk + tracking.failed;
  const institutions = [...data.byInstitution].sort(
    (a, b) =>
      (ratio(b.highRisk, b.beneficiaries) ?? 0) -
      (ratio(a.highRisk, a.beneficiaries) ?? 0),
  );
  return (
    <div className="analysis-grid">
      <Panel
        title="Riesgo y seguimiento por IES"
        help="Para cada IES, se divide el número de estudiantes con riesgo alto o el de fichas pendientes entre el total de beneficiarios de esa IES y se multiplica por 100. La barra se llena al llegar al 10 %."
        subtitle="Ordenado por riesgo alto · escala de 0 a 10%"
        action="Ver detalle por universidad"
        to="/instituciones"
      >
        <table>
          <thead>
            <tr>
              <th>Institución</th>
              <th>Riesgo alto</th>
              <th>Fichas pendientes</th>
            </tr>
          </thead>
          <tbody>
            {institutions.map((i) => (
              <tr key={i.iesId}>
                <td>
                  <b>{i.name}</b>
                  <small>{fmt.format(i.beneficiaries)} estudiantes</small>
                </td>
                <td>
                  <Meter
                    value={ratio(i.highRisk, i.beneficiaries)}
                    max={10}
                    color={colors[3]}
                  />
                </td>
                <td>
                  <Meter
                    value={ratio(i.pendingTracking, i.beneficiaries)}
                    max={10}
                    color="var(--chart-1)"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!institutions.length && <p>Sin datos</p>}
      </Panel>
      <Panel
        title="Semáforo general"
        help="Cada nivel muestra el porcentaje del total de beneficiarios según su última evaluación general. Quienes no tienen clasificación aparecen en «Sin información». Por dimensión, el porcentaje de riesgo alto se calcula solo sobre los evaluados en esa dimensión."
        subtitle={"Distribución actual · " + fmt.format(total) + " estudiantes"}
        action="Ver análisis de riesgo"
        detail={
          fmt.format(counts[4]) +
          " estudiantes sin clasificación general. Los porcentajes por dimensión corresponden a los estudiantes evaluados en cada dimensión."
        }
      >
        <div className="analysis-distribution">
          <div
            className="analysis-ring"
            style={{
              background: total
                ? "conic-gradient(" + stops.join(",") + ")"
                : colors[4],
            }}
          >
            <div>
              <strong>{fmt.format(total)}</strong>
              <small>Total</small>
            </div>
          </div>
          <div>
            {levels.map((label, i) => (
              <div className="analysis-legend" key={label}>
                <span>
                  <i style={{ background: colors[i] }} />
                  {label}
                </span>
                <b>{fmt.format(counts[i])}</b>
                <small>{percent(ratio(counts[i], total))}</small>
              </div>
            ))}
          </div>
        </div>
        <p>Riesgo alto por dimensión · fase 2</p>
        <div className="analysis-dims">
          {Object.entries(dimensions).map(([key, label]) => {
            const entries = risk.byDimension[key] ?? {};
            const evaluated = Object.entries(entries).reduce(
              (n, [k, v]) => n + (k === "NO_DATA" ? 0 : v),
              0,
            );
            return (
              <div key={key}>
                <small>{label}</small>
                <b>{percent(ratio(entries.HIGH ?? 0, evaluated))}</b>
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel
        title="Rendimiento académico"
        help="La nota es el promedio de las notas normalizadas de 0 a 100. La asistencia promedia los porcentajes registrados. Cada promedio excluye las fichas sin ese dato. Para calcular la aprobación y la reprobación, se divide el número de fichas de cada grupo entre el total de aprobadas, reprobadas y en riesgo, y se multiplica por 100."
        subtitle="Nota normalizada · comparable entre modelos de IES"
        action="Ver rendimiento y cortes"
        to="/modelos"
      >
        <p>
          <strong>
            {tracking.normalizedGrade == null
              ? "Sin datos"
              : fmt.format(tracking.normalizedGrade) + " / 100"}
          </strong>{" "}
          Promedio del periodo
        </p>
        {(
          [
            ["Aprobación", ratio(tracking.passed, assessed), colors[0]],
            ["Reprobación", ratio(tracking.failed, assessed), colors[3]],
            ["Asistencia promedio", tracking.attendancePct, colors[1]],
          ] as const
        ).map(([label, value, color]) => (
          <div className="analysis-line" key={label}>
            <b>{label}</b>
            <Meter value={value} color={color} />
          </div>
        ))}
        <p>{tracking.pending} fichas pendientes · consultar cortes por IES</p>
      </Panel>
      <Panel
        title="Seguimiento operativo"
        help="El avance es el número de fichas cerradas dividido entre el total de fichas del periodo, multiplicado por 100. «Sin datos» indica que aún no hay un resultado disponible."
        subtitle="Cobertura, plazos y cumplimiento"
        action="Ver fechas límite y seguimiento"
        to="/periods"
      >
        {(
          [
            [
              "Fichas de seguimiento",
              tracking.closed + " completadas de " + tracking.total,
              tracking.total ? tracking.completionPct : null,
            ],
            [
              "Autorreportes",
              "Cobertura del periodo",
              preview?.reports ?? null,
            ],
            [
              "Inglés",
              "Aprobación · población aplicable",
              preview?.english ?? null,
            ],
            [
              "Entrevistas",
              "Cobertura por rol · fase 2",
              preview?.interviews ?? null,
            ],
          ] as const
        ).map(([label, detail, value], i) => (
          <div className="analysis-line" key={label}>
            <span>
              <b>{label}</b>
              <small>{detail}</small>
            </span>
            <Meter value={value} color={colors[i % 2]} />
          </div>
        ))}
      </Panel>
      <Panel
        title="Casos prioritarios"
        help="Se cuenta una vez a cada estudiante cuya última evaluación general del periodo indica riesgo alto."
        subtitle={
          risk.high + " casos de riesgo alto · ordenados por antigüedad"
        }
        action={preview ? "Ver alcance de la muestra" : "Ver todos los casos"}
        detail={
          preview
            ? "Se muestran cuatro ejemplos ficticios de los casos de riesgo alto."
            : "El resumen disponible contiene conteos por institución. El detalle individual por antigüedad aún no está disponible."
        }
      >
        <div className="grid gap-2.5 sm:hidden">
          {preview ? (
            preview.cases.map(
              ([student, ies, reason, trend, days, action]) => (
                <article
                  key={student}
                  className="grid gap-1.5 rounded-xl border border-line bg-surface-2 p-3 text-[13px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <b className="block text-ink">{student}</b>
                      <small className="text-muted">{ies}</small>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-muted">
                      {days}
                    </span>
                  </div>
                  <p className="m-0 text-ink">{reason}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>{trend}</span>
                    <span className="font-medium text-ink">{action}</span>
                  </div>
                </article>
              ),
            )
          ) : (
            <p className="m-0 py-2 text-[13px] text-muted">
              Sin datos individuales para estos filtros.
            </p>
          )}
        </div>
        <div className="hidden overflow-x-auto sm:block">
          <table className="min-w-[480px]">
            <thead>
              <tr>
                {[
                  "Estudiante / IES",
                  "Motivo",
                  "Tendencia",
                  "Días",
                  "Acción",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview ? (
                preview.cases.map(
                  ([student, ies, reason, trend, days, action]) => (
                    <tr key={student}>
                      <td>
                        <b>{student}</b>
                        <small>{ies}</small>
                      </td>
                      <td>{reason}</td>
                      <td>{trend}</td>
                      <td>{days}</td>
                      <td>{action}</td>
                    </tr>
                  ),
                )
              ) : (
                <tr>
                  <td colSpan={5}>Sin datos individuales para estos filtros.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel
        title="Plan de condonación"
        help="Cada segmento representa los planes de ese estado divididos entre todos los planes del periodo. El espacio restante corresponde a otros estados."
        subtitle={plans.total + " planes del periodo"}
        action="Revisar planes pendientes"
        detail={
          plans.pendingReview
            ? "El listado individual de planes por revisar aún no está disponible."
            : "Sin planes pendientes de revisión."
        }
      >
        {(
          [
            ["En ejecución", plans.inProgress, colors[0]],
            ["Por revisar", plans.pendingReview, colors[2]],
          ] as const
        ).map(([label, n, color]) => (
          <div className="analysis-legend" key={label}>
            <span>
              <i style={{ background: color }} />
              {label}
            </span>
            <b>{fmt.format(n)}</b>
          </div>
        ))}
        <div className="analysis-segments">
          {[plans.inProgress, plans.pendingReview].map((n, i) => (
            <i
              key={i}
              style={{
                width: (ratio(n, plans.total) ?? 0) + "%",
                background: colors[i * 2],
              }}
            />
          ))}
        </div>
        <p>
          {preview
            ? `${preview.evidence} evidencias · ${preview.proposals} propuestas`
            : "Evidencias y propuestas · Sin datos"}
        </p>
      </Panel>
    </div>
  );
}
