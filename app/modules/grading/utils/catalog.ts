const labels = new Map(Object.entries({
  "Uninorte · Course assessment (demo)": "Uninorte · Evaluación del curso (demostración)",
  "Simón Bolívar · Semester assessment": "Simón Bolívar · Evaluación semestral",
  "Libre · Partial and final exams": "Libre · Exámenes parciales y finales",
  "CUC · Academic and generic competencies": "CUC · Competencias académicas y genéricas",
  "Weighted cutoffs": "Cortes ponderados",
  "3 weighted cutoffs": "3 cortes ponderados",
  "Cumulative cutoffs": "Cortes acumulativos",
  "3 cumulative cutoffs": "3 cortes acumulativos",
  "Progress percentage": "Porcentaje de avance",
  "3 cutoffs with progress": "3 cortes con avance",
  "Single final grade": "Nota final única",
  "Average of grades": "Promedio de notas",
  "Average of 3 grades": "Promedio de 3 notas",
  "Each cutoff has a weight; the final grade is the sum of grade × weight.": "La nota final es la suma de las notas de cada corte multiplicadas por su peso.",
  "Each cutoff reports the grade accumulated so far; the final grade is the last one.": "Cada corte registra la nota acumulada. La nota del último corte es la definitiva.",
  "Each cutoff reports the accumulated grade and the share of the period evaluated; the system projects the final grade.": "Cada corte registra la nota acumulada y el porcentaje evaluado del periodo para proyectar la nota final.",
  "The IES reports only the final grade of the period.": "La institución registra una sola nota final por periodo.",
  "The final grade is the simple average of 2 to 5 grades.": "La nota final es el promedio simple de 2 a 5 notas.",
  "Generic competencies": "Competencias genéricas",
  "First cutoff": "Primer corte",
  "Second cutoff": "Segundo corte",
  "Final cutoff": "Corte final",
  "Final grade": "Nota final",
  CUTOFFS_3_WEIGHTED: "3-CORTES-PONDERADOS",
  CUTOFFS_3_CUMULATIVE: "3-CORTES-ACUMULATIVOS",
  CUTOFFS_3_PROGRESS: "3-CORTES-CON-AVANCE",
  SINGLE_GRADE_DIRECT: "NOTA-FINAL-UNICA",
  SINGLE_GRADE_AVERAGE_3: "PROMEDIO-DE-3-NOTAS",
}));

export function catalogLabel(value: string) {
  return labels.get(value) ?? value.replace(/^Assessment (\d+)$/, "Evaluación $1")
    .replace(/^Cutoff (\d+)$/, "Corte $1").replace(/^Grade (\d+)$/, "Nota $1");
}

export function codeFromName(name: string) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-").slice(0, 50).replace(/^-|-$/g, "");
}
