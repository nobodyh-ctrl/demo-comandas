import type { Metadata } from "next";
import { requirePerfil } from "@/lib/supabase/server";
import { EditorPlano } from "./EditorPlano";

export const metadata: Metadata = { title: "Editar plano" };

export default async function Page() {
  await requirePerfil(["admin"]);
  return <EditorPlano />;
}
