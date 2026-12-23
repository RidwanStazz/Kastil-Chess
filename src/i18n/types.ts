import type { idMessages } from './locales/id';

export type LanguageCode = 'id' | 'en';

export type TranslationKey = keyof typeof idMessages;

export type TranslationParams = Record<string, string | number>;
