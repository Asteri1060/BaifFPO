/**
 * Hindi Text Normalization Utility
 * Supports Unicode normalization, Devanagari numerals to Latin conversion,
 * and stripping unnecessary diacritics for better search matching.
 */

export const normalizeHindi = (text: string): string => {
  if (!text) return '';

  // 1. Unicode Normalization (NFC)
  let normalized = text.normalize('NFC');

  // 2. Map Devanagari numerals (०-९) to Latin (0-9)
  const devanagariNumerals = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
  normalized = normalized.replace(/[०-९]/g, (match) => {
    return devanagariNumerals.indexOf(match).toString();
  });

  // 3. Optional: Remove common accents/diacritics if doing fuzzy search
  // For now, we'll keep the text intact but trimmed
  return normalized.trim();
};

export const isDevanagari = (text: string): boolean => {
  const devanagariRegex = /[\u0900-\u097F]/;
  return devanagariRegex.test(text);
};

/**
 * Standardizes Hindi input for database storage
 */
export const standardizeInput = (input: string): string => {
  return normalizeHindi(input);
};
