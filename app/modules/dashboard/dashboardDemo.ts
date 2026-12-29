import type { DashboardAnalytics } from "./dashboardService";

const byInstitution = [
  { iesId: "a", name: "Universidad del Litoral", beneficiaries: 150, highRisk: 13, pendingTracking: 6 },
  { iesId: "b", name: "Instituto Horizonte", beneficiaries: 120, highRisk: 8, pendingTracking: 11 },
  { iesId: "c", name: "Universidad de la Sierra", beneficiaries: 100, highRisk: 5, pendingTracking: 7 },
  { iesId: "d", name: "Tecnológico del Río", beneficiaries: 80, highRisk: 1, pendingTracking: 2 },
];
const byProgram = [
  { programId: "p1", name: "Ingeniería de Sistemas", beneficiaries: 150, highRisk: 12, pendingTracking: 8 },
  { programId: "p2", name: "Administración de Empresas", beneficiaries: 130, highRisk: 8, pendingTracking: 7 },
  { programId: "p3", name: "Psicología", beneficiaries: 100, highRisk: 5, pendingTracking: 6 },
  { programId: "p4", name: "Derecho", beneficiaries: 70, highRisk: 2, pendingTracking: 5 },
];
const total = byInstitution.reduce((n, i) => n + i.beneficiaries, 0);
const high = byInstitution.reduce((n, i) => n + i.highRisk, 0);
const pending = byInstitution.reduce((n, i) => n + i.pendingTracking, 0);
const active = 400;
const closed = active - pending;

export const demoAnalytics: DashboardAnalytics = {
  byInstitution,
  byProgram,
  beneficiaries: { total, active, byStatus: { ACTIVE: active, SUSPENDED: 30, WITHDRAWN: 5, GRADUATED: 15 } },
  tracking: {
    total: active, closed, pending, completionPct: closed / active * 100,
    normalizedGrade: 81.6, attendancePct: 92.4, passed: 302, atRisk: 43, failed: 29,
  },
  risk: {
    high, withoutData: 18,
    byLevel: { MINIMAL: 174, LOW: 159, MODERATE: 72, HIGH: high },
    byDimension: {
      ACADEMIC: { MINIMAL: 145, LOW: 152, MODERATE: 67, HIGH: 36 },
      WELLBEING: { MINIMAL: 175, LOW: 147, MODERATE: 58, HIGH: 20 },
      LIFE_PROJECT: { MINIMAL: 190, LOW: 136, MODERATE: 62, HIGH: 12 },
      CONDONATION: { MINIMAL: 70, LOW: 60, MODERATE: 36, HIGH: 14 },
    },
  },
  plans: { total: 180, inProgress: 114, pendingReview: 42 },
};
