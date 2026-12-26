/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type CookiePreferences = {
	essential: boolean;
	functional: boolean;
	analytics: boolean;
	marketing: boolean;
	agreedAt?: string;
};

const DEFAULT_COOKIE_PREFERENCES: CookiePreferences = {
	essential: true,
	functional: false,
	analytics: false,
	marketing: false,
};

export type CookieContextValue = {
	cookies: Record<string, string>;
	preferences: CookiePreferences | null;
	isPromptOpen: boolean;
	openPrompt: () => void;
	closePrompt: () => void;
	getCookie: (name: string) => string | undefined;
	setCookie: (name: string, value: string, days?: number) => void;
	removeCookie: (name: string) => void;
	updatePreferences: (prefs: CookiePreferences) => void;
};

const CookieContext = createContext<CookieContextValue | null>(null);

function parseCookies(): Record<string, string> {
	if (typeof document === 'undefined' || !document.cookie) return {};
	return document.cookie.split(';').reduce<Record<string, string>>((acc, cookieString) => {
		const idx = cookieString.indexOf('=');
		if (idx === -1) return acc;
		const key = cookieString.slice(0, idx).trim();
		const val = cookieString.slice(idx + 1).trim();
		if (key) {
			try {
				acc[key] = decodeURIComponent(val);
			} catch {
				acc[key] = val;
			}
		}
		return acc;
	}, {});
}

export interface CookieProviderProps {
	consentVersion?: number | string;
	cookieName?: string;
	cookieDomain?: string;
	children: React.ReactNode;
}

export function CookieProvider({ consentVersion, cookieName = 'xernerx-cookie-consent', cookieDomain, children }: CookieProviderProps) {
	const [cookies, setCookies] = useState<Record<string, string>>({});
	const [preferences, setPreferences] = useState<CookiePreferences | null>(null);
	const [isPromptOpen, setIsPromptOpen] = useState(false);

	const minConsentTime = useMemo(() => {
		if (!consentVersion) return 0;
		return typeof consentVersion === 'number' ? consentVersion : new Date(consentVersion).getTime();
	}, [consentVersion]);

	useEffect(() => {
		const initialCookies = parseCookies();
		setCookies(initialCookies);

		const savedConsent = initialCookies[cookieName];
		const isElectron = typeof window !== 'undefined' && window.navigator?.userAgent?.toLowerCase().includes('electron');

		if (savedConsent) {
			try {
				const parsed: CookiePreferences = JSON.parse(savedConsent);
				const agreedTime = parsed.agreedAt ? new Date(parsed.agreedAt).getTime() : 0;
				if (minConsentTime > 0 && agreedTime < minConsentTime && !isElectron) {
					setPreferences(null);
				} else {
					setPreferences(parsed);
				}
			} catch {
				setPreferences(DEFAULT_COOKIE_PREFERENCES);
			}
		} else if (isElectron) {
			setPreferences({
				essential: true,
				functional: true,
				analytics: true,
				marketing: true,
				agreedAt: new Date().toISOString(),
			});
		}
	}, [cookieName, minConsentTime]);

	const getCookie = useCallback((name: string) => cookies[name], [cookies]);

	const setCookie = useCallback(
		(name: string, value: string, days = 365) => {
			if (typeof document === 'undefined') return;
			const expires = new Date(Date.now() + days * 864e5).toUTCString();
			const domainPart = cookieDomain ? `; domain=${cookieDomain}` : '';
			document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${domainPart}`;
			setCookies((prev) => ({ ...prev, [name]: value }));
		},
		[cookieDomain]
	);

	const removeCookie = useCallback(
		(name: string) => {
			if (typeof document === 'undefined') return;
			const domainPart = cookieDomain ? `; domain=${cookieDomain}` : '';
			document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domainPart}`;
			setCookies((prev) => {
				const next = { ...prev };
				delete next[name];
				return next;
			});
		},
		[cookieDomain]
	);

	const updatePreferences = useCallback(
		(prefs: CookiePreferences) => {
			const normalized: CookiePreferences = {
				...prefs,
				essential: true,
				agreedAt: new Date().toISOString(),
			};
			setPreferences(normalized);
			setCookie(cookieName, JSON.stringify(normalized), 365);
			setIsPromptOpen(false);
		},
		[cookieName, setCookie]
	);

	const openPrompt = useCallback(() => setIsPromptOpen(true), []);
	const closePrompt = useCallback(() => setIsPromptOpen(false), []);

	const value = useMemo<CookieContextValue>(
		() => ({
			cookies,
			preferences,
			isPromptOpen,
			openPrompt,
			closePrompt,
			getCookie,
			setCookie,
			removeCookie,
			updatePreferences,
		}),
		[cookies, preferences, isPromptOpen, openPrompt, closePrompt, getCookie, setCookie, removeCookie, updatePreferences]
	);

	return <CookieContext.Provider value={value}>{children}</CookieContext.Provider>;
}

export function useCookie(): CookieContextValue {
	const ctx = useContext(CookieContext);
	if (!ctx) throw new Error('useCookie must be used within a CookieProvider');
	return ctx;
}

export function useOptionalCookie(): CookieContextValue | null {
	return useContext(CookieContext);
}
