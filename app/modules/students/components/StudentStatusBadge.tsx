import { StatusBadge } from "~/shared/components/StatusBadge";
import { STUDENT_STATUS_BADGES } from "../constants/status";
import type { StudentStatus } from "../types/student.types";

export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  return <StatusBadge status={status} options={STUDENT_STATUS_BADGES} />;
}
