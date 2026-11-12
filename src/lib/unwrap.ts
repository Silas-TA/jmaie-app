/** Turns an action's `{ error }` result into a thrown Error (for forms that show messages). */
export async function unwrap<T>(p: Promise<T>): Promise<Exclude<T, { error: string }>> {
  const r = await p;
  if (r && typeof r === "object" && "error" in (r as object)) throw new Error((r as unknown as { error: string }).error);
  return r as Exclude<T, { error: string }>;
}

/** For quick one-tap actions: shows the message if something goes wrong. */
export async function report(p: Promise<unknown>): Promise<void> {
  const r = await p;
  if (r && typeof r === "object" && "error" in (r as object)) window.alert((r as { error: string }).error);
}
