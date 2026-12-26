import { redirect } from "react-router";

export function loader() {
  return redirect("/ayuda", 301);
}
