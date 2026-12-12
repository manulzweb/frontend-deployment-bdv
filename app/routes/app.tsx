import { useNavigate } from "react-router";
import { logout, usuarioActual } from "../features/auth/auth";

export default function AppHome() {
  const navigate = useNavigate();
  const user = usuarioActual();
  return <main className="protected-page"><img src="/imgs/escudo.png" alt="" /><h1>Beca de tu Vida</h1><p>Sesión iniciada: {user?.nombre}</p><button onClick={async () => { try { await logout(); } finally { navigate("/", { replace: true }); } }}>Cerrar sesión</button></main>;
}
