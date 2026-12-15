export default defineI18nConfig(() => ({
  fallbackLocale: 'en',
  // French puts 0 and 1 in the singular: '0 champ', '1 champ'.
  pluralRules: {
    fr: choice => (choice <= 1 ? 0 : 1)
  },
  // Missing words fall back to English quietly; the browser console stays clean.
  missingWarn: false,
  fallbackWarn: false
}));
