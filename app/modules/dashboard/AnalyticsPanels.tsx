import type { demoDetails } from "./dashboardDemo";
import { DistributionDoughnut } from "./charts";
import { CalculationHelp } from "./CalculationHelp";
import { PendingPlansModal } from "./PendingPlansModal";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { DashboardAnalytics } from "./dashboardService";

const fmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const ratio = (n: number, total: number) => (total ? (n * 100) / total : null);
const percent = (n: number | null) =>
  n == null ? "Sin datos" : fmt.format(n) + "%";
const levels = [
  ["MINIMAL", "Mínimo", "--chart-2"],
  ["LOW", "Bajo", "--chart-7"],
  ["MODERATE", "Moderado", "--chart-4"],
  ["HIGH", "Alto", "--chart-5"],
] as const;

type DistributionProps = Omit<React.ComponentProps<typeof DistributionDoughnut>, "onSelect">;

function Distribution({
  total,
  centerLabel,
  segments,
}: DistributionProps) {
  if (!total) return <p>Sin datos para los filtros seleccionados.</p>;
  return (
    <div className="analysis-distribution">
      <DistributionDoughnut total={total} centerLabel={centerLabel} segments={segments} />
      <div>
        {segments.map(({ key, label, value, color }) => (
          <div className="analysis-legend" key={key}>
            <span><i style={{ background: `var(${color})` }} />{label}</span>
            <b>{fmt.format(value)}</b>
            <small>{percent(ratio(value, total))}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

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
  onAction,
  detail,
  children,
}: {
  title: string;
  help: string;
  subtitle: string;
  action: string;
  to?: string;
  /** Runs the action (e.g. opens a modal) instead of unfolding `detail`, so the panel keeps its size. */
  onAction?: () => void;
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
      ) : onAction ? (
        <button type="button" aria-haspopup="dialog" onClick={onAction}>{action} →</button>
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
  const [pendingOpen, setPendingOpen] = useState(false);
  const total = beneficiaries.total;
  const riskSegments: DistributionProps["segments"] = levels.map(([key, label, color]) => ({
    key, label, color, value: risk.byLevel[key] ?? 0,
  }));
  const unclassified = Math.max(0, total - riskSegments.reduce((sum, s) => sum + s.value, 0));
  riskSegments.push({ key: "NO_DATA", label: "Sin información", color: "--chart-6", value: unclassified });
  const assessed = tracking.passed + tracking.atRisk + tracking.failed;
  const institutions = data.byInstitution.map((i) => ({
    ...i,
    riskPct: ratio(i.highRisk, i.beneficiaries),
    pendingPct: ratio(i.pendingTracking, i.beneficiaries),
  })).sort((a, b) => (b.riskPct ?? -1) - (a.riskPct ?? -1));
  const peak = institutions.reduce(
    (max, i) => Math.max(max, i.riskPct ?? 0, i.pendingPct ?? 0),
    10,
  );
  const scale = Math.ceil(peak / 10) * 10;
  return (
    <div className="analysis-grid">
      <Panel
        title="Riesgo y seguimiento por IES"
        help="Para cada IES, se divide el número de estudiantes con riesgo alto o el de fichas pendientes entre el total de beneficiarios de esa IES y se multiplica por 100. Ambas barras usan la misma escala."
        subtitle={`Ordenado por riesgo alto · escala de 0 a ${scale}%`}
        action="Ver detalle por universidad"
        to="/instituciones"
      >
        <div className="ies-key" aria-hidden="true">
          <span><i style={{ background: "var(--chart-5)" }} />Riesgo alto</span>
          <span><i style={{ background: "var(--chart-3)" }} />Fichas pendientes</span>
        </div>
        {institutions.map((i) => (
          <div className="ies-row" key={i.iesId}>
            <div>
              <b>{i.name}</b>
              <small>{fmt.format(i.beneficiaries)} estudiantes</small>
            </div>
            <div>
              <span className="sr-only">Riesgo alto</span>
              <Meter value={i.riskPct} max={scale} color="var(--chart-5)" />
              <span className="sr-only">Fichas pendientes</span>
              <Meter value={i.pendingPct} max={scale} color="var(--chart-3)" />
            </div>
          </div>
        ))}
        {!institutions.length && <p>Sin datos</p>}
      </Panel>
      <Panel
        title="Semáforo general"
        help="Cada nivel muestra el porcentaje del total de beneficiarios según su última evaluación general. Quienes no tienen clasificación aparecen en «Sin información». Por dimensión, el porcentaje de riesgo alto se calcula solo sobre los evaluados en esa dimensión."
        subtitle={"Distribución actual · " + fmt.format(total) + " estudiantes"}
        action="Ver análisis de riesgo"
        detail={
          fmt.format(unclassified) +
          " estudiantes sin clasificación general. Los porcentajes por dimensión corresponden a los estudiantes evaluados en cada dimensión."
        }
      >
        <Distribution total={total} centerLabel="Estudiantes" segments={riskSegments} />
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
            ["Aprobación", ratio(tracking.passed, assessed), "var(--chart-2)"],
            ["Reprobación", ratio(tracking.failed, assessed), "var(--chart-5)"],
            ["Asistencia promedio", tracking.attendancePct, "var(--chart-7)"],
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
            <Meter value={value} color={i % 2 ? "var(--chart-7)" : "var(--chart-2)"} />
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
        help="Cada segmento representa los planes de ese estado divididos entre todos los planes del periodo. «Otros estados» agrupa los planes que no están en ejecución ni por revisar."
        subtitle={plans.total + " planes del periodo"}
        action="Revisar planes pendientes"
        onAction={preview ? undefined : () => setPendingOpen(true)}
        detail="Vista de demostración: los planes por revisar se listan con datos reales."
      >
        <Distribution
          total={plans.total}
          centerLabel="Planes"
          segments={[
            { key: "inProgress", label: "En ejecución", value: plans.inProgress, color: "--chart-2" },
            { key: "pendingReview", label: "Por revisar", value: plans.pendingReview, color: "--chart-4" },
            { key: "other", label: "Otros estados", value: Math.max(0, plans.total - plans.inProgress - plans.pendingReview), color: "--chart-6" },
          ]}
        />
        <p>
          {preview
            ? `${preview.evidence} evidencias · ${preview.proposals} propuestas`
            : "Evidencias y propuestas · Sin datos"}
        </p>
      </Panel>
      {pendingOpen && <PendingPlansModal onClose={() => setPendingOpen(false)} />}
    </div>
  );
}
