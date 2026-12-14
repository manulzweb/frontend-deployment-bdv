import { StudentsPage } from "~/modules/students/pages/StudentsPage";

export function meta() {
  return [{ title: "Estudiantes | BDV" }];
}

export default function StudentsRoute() {
  return <StudentsPage />;
}
