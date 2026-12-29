/** Name of the remembered assignment form: the version page assigns one version; the institution page, any. */
export const assignmentDraftKey = (versions: ReadonlyArray<{ id: string }>, iesId = "") =>
  `assignment:${iesId}:${versions.length === 1 ? versions[0].id : "any"}`;
