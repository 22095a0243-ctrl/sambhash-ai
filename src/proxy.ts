import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { verifyAdminSessionToken } from "@/lib/admin/tokens";

const publicAdminApiPaths = new Set([
  "/api/admin/auth/login",
  "/api/admin/auth/otp/verify",
  "/api/admin/auth/invite/accept",
  "/api/admin/auth/password-reset/request",
  "/api/admin/auth/password-reset/complete",
  "/api/admin/auth/logout",
]);

function isPublicAdminPage(pathname: string) {
  return pathname === "/admin/login" || pathname.startsWith("/admin/invite/") || pathname.startsWith("/admin/reset/");
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const isApi = pathname.startsWith("/api/admin");
    const publicRoute = isApi ? publicAdminApiPaths.has(pathname) : isPublicAdminPage(pathname);
    if (!publicRoute) {
      const token = request.cookies.get("admin_session")?.value;
      const claims = token ? verifyAdminSessionToken(token) : null;
      if (!claims) {
        return isApi ? NextResponse.json({ error: "Not found" }, { status: 404 }) : new NextResponse(null, { status: 404 });
      }
      if (!["SUPPORT", "ADMIN", "SUPERADMIN"].includes(claims.role)) {
        return isApi ? NextResponse.json({ error: "Not found" }, { status: 404 }) : new NextResponse(null, { status: 404 });
      }
    }
    return supabaseResponse;
  }

  if (!isSupabaseConfigured()) return supabaseResponse;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options));
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user && ["/crm", "/contacts", "/dashboard", "/agents", "/campaigns", "/calls", "/analytics", "/credits"].some((path) => pathname.startsWith(path))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(url);
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/crm/:path*", "/contacts/:path*", "/dashboard/:path*", "/agents/:path*", "/campaigns/:path*", "/calls/:path*", "/analytics/:path*", "/credits/:path*", "/admin/:path*", "/api/admin/:path*", "/login", "/signup"],
};
