import type { Metadata } from "next";
import { AppPC } from "./_c/AppPC";

export const metadata: Metadata = { title: "Salón y cocina" };

export default function Page() {
  return <AppPC />;
}
