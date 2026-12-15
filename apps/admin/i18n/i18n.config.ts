export default defineI18nConfig(() => ({
  fallbackLocale: 'en',
  // Missing words fall back to English quietly; the browser console stays clean.
  missingWarn: false,
  fallbackWarn: false
}));
