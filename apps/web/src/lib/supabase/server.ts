import { createServerClient } from "@supabase/ssr";
import { readPublicSupabaseEnv, type Database } from "@devintel/database";
import { cookies } from "next/headers";

export async function createSupabaseServerClient() {
  const env = readPublicSupabaseEnv();
  if (!env.configured) {
    return null;
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(env.value.url, env.value.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot always persist auth cookies; middleware will.
        }
      },
    },
  });
}
