import type { Metadata } from "next";
import { LoginPC } from "./LoginPC";

export const metadata: Metadata = { title: "Entrar · Cocina y salón" };

export default function Page() {
  return <LoginPC />;
}
