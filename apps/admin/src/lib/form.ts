import { revalidatePath } from 'next/cache';

/** What a form shows after it was sent. */
export interface FormState {
  error?: string;
  done?: string;
}

export const text = (data: FormData, key: string): string => String(data.get(key) ?? '').trim();

/** The end of most actions: the API's own words when it said no; otherwise the pages are read again. */
export function settled(
  result: { ok: true } | { ok: false; message: string },
  paths: string[],
  done = 'Done.',
): FormState {
  if (!result.ok) return { error: result.message };
  for (const path of paths) revalidatePath(path);
  return { done };
}
