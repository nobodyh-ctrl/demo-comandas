import type { Metadata } from "next";
import { requirePerfil } from "@/lib/supabase/server";
import { HistorialTurnos } from "./HistorialTurnos";

export const metadata: Metadata = { title: "Turnos" };

export default async function Page() {
  await requirePerfil(["cocina", "admin"]);
  return <HistorialTurnos />;
}
