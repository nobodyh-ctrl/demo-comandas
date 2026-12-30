import type { Metadata } from "next";
import { Suspense } from "react";
import { AppMozo } from "./_c/AppMozo";

export const metadata: Metadata = { title: "Mis mesas" };

export default function Page() {
  return (
    <Suspense>
      <AppMozo />
    </Suspense>
  );
}
