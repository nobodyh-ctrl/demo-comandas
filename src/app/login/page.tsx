import type { Metadata } from "next";
import { LoginMozo } from "./LoginMozo";

export const metadata: Metadata = { title: "Entrar" };

export default function Page() {
  return <LoginMozo />;
}
