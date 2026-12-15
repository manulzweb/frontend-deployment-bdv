import { redirect } from "react-router";

// El inicio de sesión real vive en "/" (routes/home.tsx). Esta ruta solo redirige
// para que enlaces antiguos a /login no muestren un formulario sin autenticación.
export function loader() {
  return redirect("/");
}

export default function Login() {
  return null;
}
