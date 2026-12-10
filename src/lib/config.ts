/** Server-side settings read from environment variables (.env.local). */

export const DEFAULT_MODEL = "claude-opus-5-5";

/** Claude model used for extraction. Set ANTHROPIC_MODEL to switch, e.g. for the public demo. */
export function getModel(env: Record<string, string | undefined> = process.env): string {
  const fromEnv = env.ANTHROPIC_MODEL?.trim();
  return fromEnv ? fromEnv : DEFAULT_MODEL;
}
