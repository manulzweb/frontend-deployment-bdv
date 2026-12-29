export const TRACKING_VIEWS = [
  { value: "notas", label: "Notas" },
  { value: "promocion", label: "Promoción" },
] as const;
export type TrackingView = (typeof TRACKING_VIEWS)[number]["value"];

export const trackingView = (value: string | null): TrackingView =>
  TRACKING_VIEWS.find((view) => view.value === value)?.value ?? "notas";

/** Link to a tab of «Mi seguimiento», keeping the semester chosen in Inicio, if any. */
export function trackingPath(view: TrackingView, periodId?: string | null): string {
  const params = new URLSearchParams({ vista: view });
  if (periodId) params.set("periodo", periodId);
  return `/mi-seguimiento?${params}`;
}
