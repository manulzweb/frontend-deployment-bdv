/** `/alertas` with the open alert of a student who did not submit the self-report. */
export function missingAlertPath({ beneficiaryId, iesId }: { beneficiaryId: string; iesId: string }): string {
  return `/alertas?${new URLSearchParams({ estudiante: beneficiaryId, ies: iesId })}`;
}
