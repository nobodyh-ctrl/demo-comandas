import type { Metadata } from "next";
import { requirePerfil } from "@/lib/supabase/server";
import { Administracion } from "./Administracion";

export const metadata: Metadata = { title: "Administración" };

export default async function Page() {
  await requirePerfil(["admin"]);
  return <Administracion />;
}
