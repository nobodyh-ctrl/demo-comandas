import type { Metadata } from "next";
import { requirePerfil } from "@/lib/supabase/server";
import { ResumenTurnoVista } from "./ResumenTurnoVista";

export const metadata: Metadata = { title: "Resumen del turno" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePerfil(["cocina", "admin"]);
  const { id } = await params;
  return <ResumenTurnoVista id={id} />;
}
