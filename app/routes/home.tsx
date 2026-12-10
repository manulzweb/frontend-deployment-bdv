export function meta() {
  return [{ title: "Dashboard | BDV" }];
}

export default function Home() {
  return (
    <>
      <h1 className="text-[25px] leading-[1.5] tracking-[-0.5px]">Buenos días, Daniela</h1>
      <p className="mt-1.5 text-[11px] text-muted">Estado del programa para el periodo actual 2026-01.</p>
      <p className="mt-1 text-[10px] text-muted">Secretaría de Educación de Barranquilla</p>
    </>
  );
}
