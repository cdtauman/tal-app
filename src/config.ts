/**
 * Details that only the owner can supply. While a value is null the app says so and lets the user write an
 * address of their own; it never sends anything anywhere by itself.
 */
export const OWNER = {
  /** The rabbi who agreed to answer questions from users of the app. */
  answeringRabbi: null as { name: string; email: string } | null,
  supportEmail: null as string | null,
} as const;
