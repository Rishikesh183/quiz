const ADMIN_IDS = (import.meta.env.VITE_ADMIN_USER_IDS as string | undefined)
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean) ?? [];

/**
 * UI-only gate. VITE_* env vars are inlined into the client bundle, so this
 * list is public. Never rely on this for authorization — enforce admin
 * writes via Supabase RLS policies keyed off a trusted claim.
 */
export const isAdmin = (userId: string | null | undefined): boolean =>
  !!userId && ADMIN_IDS.includes(userId);
