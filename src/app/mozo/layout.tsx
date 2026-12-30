import { PerfilProvider } from "@/components/PerfilProvider";
import { requirePerfil } from "@/lib/supabase/server";

export default async function MozoLayout({ children }: { children: React.ReactNode }) {
  const perfil = await requirePerfil(["mozo", "admin"]);
  return <PerfilProvider perfil={perfil}>{children}</PerfilProvider>;
}
