/** What a person typed, with the signs that LIKE gives a meaning of their own made plain again. */
export const plainPattern = (words: string): string => words.replace(/[\\%_]/g, '\\$&');

/** "Has these words in it", whatever the case. Prisma leaves `%` and `_` to mean "anything". */
export const contains = (words: string) => ({
  contains: plainPattern(words),
  mode: 'insensitive' as const,
});
