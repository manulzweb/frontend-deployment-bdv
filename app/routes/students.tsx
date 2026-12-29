import { StudentsPage } from "~/modules/students/pages/StudentsPage";

export function meta() {
  return [{ title: "Estudiantes | Beca de tu Vida" }];
}

export default function StudentsRoute() {
  return <StudentsPage />;
}
