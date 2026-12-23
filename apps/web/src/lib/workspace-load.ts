import { getCatalogSnapshot, replaceCatalog } from "@/lib/catalog-store";
import { loadCatalogFromSupabase, supabaseCatalogEnabled } from "@/lib/catalog-supabase";
import type { WorkspaceSnapshot } from "@/lib/workspace";

export async function loadWorkspace(): Promise<WorkspaceSnapshot> {
  if (supabaseCatalogEnabled()) {
    const loaded = await loadCatalogFromSupabase();
    if (loaded) {
      replaceCatalog(loaded);
    }
  }
  return getCatalogSnapshot();
}
