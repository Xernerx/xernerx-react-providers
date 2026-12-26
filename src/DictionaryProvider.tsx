/** @format */

'use client';

import React, { createContext, useContext, useMemo } from 'react';

export interface DictionaryLanguage {
	code: string;
	name?: string;
	nativeName?: string;
	[key: string]: unknown;
}

export interface DictionaryContextValue {
	dictionary: Record<string, unknown>;
	currentLocale: string;
	locales: DictionaryLanguage[];
	currentLanguage?: DictionaryLanguage;
	setLocale?: (locale: string) => void;
	t: (path: string, variables?: Record<string, string | number>) => string;
}

export const DEFAULT_UI_DICTIONARY: Record<string, string> = {
	'common.cancel': 'Cancel',
	'common.confirm': 'Confirm',
	'common.close': 'Close',
	'common.save': 'Save',
	'common.reset': 'Reset',
	'common.search': 'Search...',
	'common.selectPlaceholder': 'Select...',
	'common.noResults': 'No results found',
	'common.copy': 'Copy',
	'common.copied': 'Copied!',
	'common.modal.close': 'Close modal',
	'common.confirm.cancel': 'Cancel',
	'common.confirm.confirm': 'Confirm',
	'common.confirm.typeToConfirm': 'Type "{keyword}" to confirm',
	'common.preventLoss.title': 'Unsaved Changes',
	'common.preventLoss.description': 'You have unsaved changes. Are you sure you want to leave?',
	'common.preventLoss.stay': 'Stay',
	'common.preventLoss.leave': 'Leave',
	'common.toastprovider.moreToasts': '+{count} more',
	'common.toastprovider.copiedError': 'Copied',
	'common.toastprovider.copyError': 'Copy error',
	'common.toastprovider.viewFullError': 'View full error',
	'common.toastprovider.clearAll': 'Clear all ({count})',
	'common.toastprovider.errorModalTitle': 'Error Details',
	'common.toastprovider.errorModalSubtitle': 'Diagnostic details for this error notification',
	'common.toastprovider.copyFullError': 'Copy full error',
	'common.toastprovider.closeModal': 'Close',
	'common.toastprovider.description': 'Careful — you have unsaved changes!',
	'common.toastprovider.button': 'Reset',
	'common.toastprovider.button2': 'Save Changes',
	'common.shortcuts.title': 'Keyboard Shortcuts',
	'common.shortcuts.subtitle': 'Navigate faster with keyboard controls',
	'common.shortcuts.items.toggleHelp': 'Open keyboard shortcuts',
	'common.shortcuts.items.searchOrPalette': 'Focus search bar',
	'common.shortcuts.items.toggleSidebar': 'Toggle sidebar',
	'common.shortcuts.items.saveChanges': 'Save unsaved changes',
	'common.shortcuts.items.copyUrl': 'Copy current URL',
	'common.shortcuts.copiedUrl': 'URL copied to clipboard',
	'common.cookie.title': 'Cookie Preferences',
	'common.cookie.description': 'We use essential cookies to keep this app working and optional cookies to remember your preferences.',
	'common.cookie.acceptAll': 'Accept All',
	'common.cookie.essentialOnly': 'Essential Only',
	'common.cookie.savePreferences': 'Save Preferences',
	'common.cookie.policyLink': 'Cookie Policy',
	'common.windowControls.minimize': 'Minimize',
	'common.windowControls.maximize': 'Maximize',
	'common.windowControls.restore': 'Restore',
	'common.windowControls.close': 'Close',
	'common.windowControls.dock': 'Dock window',
	'feedback.error.title': 'Something went wrong!',
	'feedback.error.description': 'An unexpected error occurred while loading this page. Please try again.',
	'feedback.error.details': 'Error Details:',
	'feedback.error.unknown': 'Unknown error occurred.',
	'feedback.error.digest': 'Error ID: ',
	'feedback.error.retry': 'Try Again',
	'feedback.notFound.title': 'Page Not Found',
	'feedback.notFound.description': 'The page you are looking for does not exist or has been moved.',
	'feedback.notFound.backHome': 'Back to Home',
};

const DictionaryContext = createContext<DictionaryContextValue | null>(null);

function getNestedValue(obj: Record<string, unknown> | undefined | null, path: string): unknown {
	if (!obj) return undefined;
	if (path in obj && typeof obj[path] !== 'object') {
		return obj[path];
	}
	return path.split('.').reduce<unknown>((acc, part) => {
		if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
			return (acc as Record<string, unknown>)[part];
		}
		return undefined;
	}, obj);
}

function interpolate(template: string, variables?: Record<string, string | number>): string {
	if (!variables) return template;
	return Object.entries(variables).reduce((str, [key, val]) => str.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val)), template);
}

export interface DictionaryProviderProps {
	dictionary?: Record<string, unknown>;
	fallbackDictionary?: Record<string, unknown>;
	locale?: string;
	locales?: DictionaryLanguage[];
	onLocaleChange?: (locale: string) => void;
	children: React.ReactNode;
}

export function DictionaryProvider({ dictionary = {}, fallbackDictionary, locale = 'en-GB', locales = [], onLocaleChange, children }: DictionaryProviderProps) {
	const currentLanguage = useMemo(() => locales.find((language) => language.code === locale), [locales, locale]);

	const t = useMemo(() => {
		return function translate(path: string, variables?: Record<string, string | number>): string {
			let value = getNestedValue(dictionary, path);
			if (value === undefined && fallbackDictionary) {
				value = getNestedValue(fallbackDictionary, path);
			}
			if (value === undefined) {
				value = DEFAULT_UI_DICTIONARY[path];
			}
			if (value === undefined || value === null || typeof value === 'object') {
				return path;
			}
			return interpolate(String(value), variables);
		};
	}, [dictionary, fallbackDictionary]);

	const value = useMemo<DictionaryContextValue>(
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

	return <DictionaryContext.Provider value={value}>{children}</DictionaryContext.Provider>;
}

const DEFAULT_FALLBACK_VALUE: DictionaryContextValue = {
	dictionary: {},
	currentLocale: 'en-GB',
	locales: [],
	currentLanguage: undefined,
	t: (path: string, variables?: Record<string, string | number>) => {
		const raw = DEFAULT_UI_DICTIONARY[path] ?? path;
		return interpolate(raw, variables);
	},
};

export function useDictionary(): DictionaryContextValue {
	return useContext(DictionaryContext) ?? DEFAULT_FALLBACK_VALUE;
}

export function useOptionalDictionary(): DictionaryContextValue {
	return useDictionary();
}
