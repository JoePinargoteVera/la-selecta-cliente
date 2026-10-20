export class TextUtil {

  static getInitials(text: string): string {

    if (!text || text.trim().length === 0) {
      return 'SN';
    }

    const words = text
      .split(' ')
      .map(word => word.trim())
      .filter(word => word.length > 0);

    const firstInitial = words[0]?.charAt(0) || 'S';
    const secondInitial = words[1]?.charAt(0) || '';

    return `${firstInitial}${secondInitial}`.toUpperCase();
  }

  static resolveText<T>(
    entity: T,
    keys: (keyof T)[]
  ): string | null {

    for (const key of keys) {

      const value = entity[key];

      if (
        typeof value === 'string' &&
        value.trim().length > 0
      ) {
        return value.trim();
      }
    }

    return null;
  }

  static normalizeOptionalField(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
}