import { redirect } from "next/navigation";
import { homeDe, requirePerfil } from "@/lib/supabase/server";

// El middleware ya redirige; esto es la red de seguridad.
export default async function Inicio() {
  const perfil = await requirePerfil();
  redirect(homeDe(perfil.rol));
}
