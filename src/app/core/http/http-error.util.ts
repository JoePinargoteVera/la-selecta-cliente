export function extractValidationMessage(
  errors: unknown
): string | null {

  if (!errors || typeof errors !== 'object') {
    return null;
  }

  const entries = Object.values(
    errors as Record<string, unknown>
  );

  for (const entry of entries) {

    if (
      Array.isArray(entry) &&
      entry.length > 0 &&
      typeof entry[0] === 'string'
    ) {
      return entry[0];
    }
  }

  return null;
}
