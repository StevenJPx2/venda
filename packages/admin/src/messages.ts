// The SDK's own words, apart from its components: the host merges these in
// beside the plugins' messages, so error words live in one place.
import type { PluginMessages } from './text';
import { errorsEn } from './messages/errors-en';
import { errorsFr } from './messages/errors-fr';

export const adminMessages: PluginMessages = { en: errorsEn, fr: errorsFr };
