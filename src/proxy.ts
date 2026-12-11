import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { canAccessRoute, hasPlanFeature } from "@/lib/access-control";
import { getPlanFeatureForPath } from "@/lib/plan-features";
import { BRANDING_TENANT_SLUG, getLoginUrl, LAST_TENANT_SLUG, normalizeLoginSlug } from '@/lib/login-routing';

export async function proxy(request: NextRequest) {
  const { nextUrl } = request;
  if (nextUrl.pathname === "/manifest.webmanifest") {
    return NextResponse.next();
  }

  if (nextUrl.pathname.startsWith("/serwist/")) {
    return NextResponse.next();
  }

  if (nextUrl.pathname.startsWith("/api/auth") || nextUrl.pathname.startsWith("/api/public")) {
    return NextResponse.next();
  }

  // Webhooks de teste não usam sessão; o próprio handler valida flag e origem
  // local antes de aceitar o payload.
  if (nextUrl.pathname === "/enviar-sse" || nextUrl.pathname === "/enviar-push") {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const host = (forwardedHost ?? request.headers.get("host") ?? nextUrl.hostname)
      .split(",")[0]
      .trim()
      .toLowerCase()
      .replace(/:\d+$/, "");
    const isLocalhost = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
    if (!isLocalhost) {
      return NextResponse.json({ error: "Webhook de teste disponível apenas localmente." }, { status: 404 });
    }
    return NextResponse.next();
  }

  const isPublicRoute =
    nextUrl.pathname.startsWith("/auth/login") ||
    nextUrl.pathname.startsWith("/admin/login") ||
    nextUrl.pathname.startsWith("/api/auth") ||
    nextUrl.pathname.startsWith("/api/public") ||
    nextUrl.pathname.startsWith("/pwa-start") ||
    nextUrl.pathname.startsWith("/offline") ||
    nextUrl.pathname.startsWith("/branding/") ||
    nextUrl.pathname.startsWith("/pwa-") ||
    nextUrl.pathname.startsWith("/cadastro");

  if (isPublicRoute) {
    return NextResponse.next();
  }

  const session = await auth();
  const token = session?.user;

  if (nextUrl.pathname.startsWith("/api/")) {
    if (token?.authValid === false) {
      return NextResponse.json({ error: "Sessão expirada. Faça login novamente." }, { status: 401 });
    }
    const planFeature = getPlanFeatureForPath(nextUrl.pathname);
    if (token && planFeature && !hasPlanFeature(token, planFeature)) {
      return NextResponse.json({ error: "Recurso não disponível no plano atual." }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (!token) {
    const tenantSlug = normalizeLoginSlug(request.cookies.get(LAST_TENANT_SLUG)?.value)
      ?? normalizeLoginSlug(request.cookies.get(BRANDING_TENANT_SLUG)?.value);
    return NextResponse.redirect(new URL(getLoginUrl({ pathname: nextUrl.pathname, tenantSlug }), nextUrl));
  }

  if (token.authValid === false) {
    const loginUrl = new URL(getLoginUrl({ pathname: nextUrl.pathname, isPlatformAdmin: token.isPlatformAdmin, tenantSlug: token.tenantSlug }), nextUrl);
    loginUrl.searchParams.set('reason', 'session-expired');
    return NextResponse.redirect(loginUrl);
  }

  if (nextUrl.pathname.startsWith("/admin") && !token.isPlatformAdmin) {
    return NextResponse.redirect(new URL("/", nextUrl));
  }

  if (!nextUrl.pathname.startsWith("/admin") && token.isPlatformAdmin) {
    return NextResponse.redirect(new URL("/admin/tenants", nextUrl));
  }

  if (!canAccessRoute(token, nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/", nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest).*)"],
};
