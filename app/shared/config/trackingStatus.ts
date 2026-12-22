export const TRACKING_STATUS_BADGES = {
  OPEN: { label: "Abierta", variant: "neutral" },
  CLOSURE_REQUESTED: { label: "Cierre solicitado", variant: "warning" },
  CORRECTION_PENDING: { label: "Pendiente de corrección", variant: "danger" },
  CLOSED: { label: "Cerrada", variant: "success" },
} as const;
