import { consolePathRequiresAuth } from "@/lib/auth-guard";
import { isLocalAuthCookie, isLocalTestAuthEnabled, LOCAL_AUTH_COOKIE } from "@/lib/local-auth";
import { readPublicSupabaseEnv } from "@devintel/database";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const env = readPublicSupabaseEnv();
  if (!env.configured) {
    if (
      isLocalTestAuthEnabled() &&
      consolePathRequiresAuth(request.nextUrl.pathname) &&
      !isLocalAuthCookie(request.cookies.get(LOCAL_AUTH_COOKIE)?.value)
    ) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(env.value.url, env.value.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (consolePathRequiresAuth(request.nextUrl.pathname) && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/dashboard",
    "/dashboard/:path*",
    "/projects",
    "/projects/:path*",
    "/findings",
    "/findings/:path*",
    "/approvals",
    "/approvals/:path*",
    "/activity",
    "/activity/:path*",
    "/reports",
    "/reports/:path*",
    "/settings",
    "/settings/:path*",
    "/onboarding",
    "/onboarding/:path*",
  ],
};
