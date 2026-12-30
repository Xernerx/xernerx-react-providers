/** @format */

'use client';

import React, { createContext, useContext, useMemo } from 'react';
import { DEFAULT_UI_LOCALE, createTranslator, interpolate, type LocaleLanguage } from './core/locale';

export { DEFAULT_UI_LOCALE };
export type { LocaleLanguage };

export interface LocaleContextValue {
	dictionary: Record<string, unknown>;
	currentLocale: string;
	locales: LocaleLanguage[];
	currentLanguage?: LocaleLanguage;
	setLocale?: (locale: string) => void;
	t: (path: string, variables?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export interface LocaleProviderProps {
	dictionary?: Record<string, unknown>;
	fallbackDictionary?: Record<string, unknown>;
	locale?: string;
	locales?: LocaleLanguage[];
	onLocaleChange?: (locale: string) => void;
	children: React.ReactNode;
}

export function LocaleProvider({ dictionary = {}, fallbackDictionary, locale = 'en-GB', locales = [], onLocaleChange, children }: LocaleProviderProps) {
	const currentLanguage = useMemo(() => locales.find((language) => language.code === locale), [locales, locale]);
	const t = useMemo(() => createTranslator(dictionary, fallbackDictionary), [dictionary, fallbackDictionary]);

	const value = useMemo<LocaleContextValue>(
		() => ({
			dictionary,
			currentLocale: locale,
			locales,
			currentLanguage,
			setLocale: onLocaleChange,
			t,
		}),
		[dictionary, locale, locales, currentLanguage, onLocaleChange, t]
	);

	return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

const DEFAULT_FALLBACK_VALUE: LocaleContextValue = {
	dictionary: {},
	currentLocale: 'en-GB',
	locales: [],
	currentLanguage: undefined,
	t: (path: string, variables?: Record<string, string | number>) => {
		const raw = DEFAULT_UI_LOCALE[path] ?? path;
		return interpolate(raw, variables);
	},
};

export function useLocale(): LocaleContextValue {
	return useContext(LocaleContext) ?? DEFAULT_FALLBACK_VALUE;
}

export function useSafeLocale(): LocaleContextValue {
	return useLocale();
}
