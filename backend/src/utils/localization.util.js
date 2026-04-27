/**
 * Localization Utility
 * Provides helpers to handle multilingual fields with fallbacks.
 */

/**
 * Returns the localized name of an entity based on the requested language.
 * Fallback: Returns 'name' if localized field is missing.
 * @param {Object} entity - The database record (SHG, FPO, Product, etc.)
 * @param {string} lang - Requested language code (e.g., 'hi', 'en')
 */
exports.getLocalizedName = (entity, lang = 'hi') => {
  if (!entity) return null;

  if (lang === 'hi' && entity.hindiName) {
    return entity.hindiName;
  }

  return entity.name;
};

/**
 * Maps a list of entities to include a 'displayName' based on language.
 */
exports.localizeList = (list, lang = 'hi') => {
  if (!Array.isArray(list)) return [];
  return list.map(item => ({
    ...item,
    displayName: this.getLocalizedName(item, lang)
  }));
};
