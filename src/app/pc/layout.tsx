import { PerfilProvider } from "@/components/PerfilProvider";
import { Toasts } from "@/components/Toasts";
import { requirePerfil } from "@/lib/supabase/server";

export default async function PCLayout({ children }: { children: React.ReactNode }) {
  const perfil = await requirePerfil(["cocina", "admin"]);
  return (
    <PerfilProvider perfil={perfil}>
      <div className="oscuro min-h-dvh bg-pizarra text-tiza [color-scheme:dark]">{children}</div>
      <Toasts />
    </PerfilProvider>
  );
}
