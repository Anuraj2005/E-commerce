import { revalidatePath } from 'next/cache';

export function revalidateStorefrontPaths(paths: string[] = []): void {
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch {
      // Ignore revalidation errors outside request context
    }
  }
}
