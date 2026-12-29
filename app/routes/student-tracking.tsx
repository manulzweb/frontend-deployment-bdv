import { StudentTrackingPage } from "~/modules/student-tracking/StudentTrackingPage";

export function meta() {
  return [{ title: "Mi seguimiento | Beca de tu Vida" }];
}

export default function StudentTrackingRoute() {
  return <StudentTrackingPage />;
}
