import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Todo menos estáticos, PWA y assets
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons/|img/|sonidos/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|woff2?)$).*)",
  ],
};
