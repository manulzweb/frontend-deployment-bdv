import { redirect } from "react-router";

/** Old links keep their filters: `/periods?id=…` opens `/periodos?id=…`. */
export function loader({ request }: { request: Request }) {
  return redirect(`/periodos${new URL(request.url).search}`, 301);
}
