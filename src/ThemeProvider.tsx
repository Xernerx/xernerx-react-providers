/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
	XERNERX_DEFAULT_ACCENT,
	applySystemTheme,
	computeAccentTokens,
	getSystemThemeMode,
	parsePageWidthPercent,
	type LayoutAlignment,
	type OverlaySkinType,
	type ResolvedTheme,
	type SurfaceStyleType,
	type ThemeMode,
	type UIIconStyle,
	type WindowControlsStyle,
} from './theme';
import { useOptionalPlatform } from './PlatformProvider';

export interface ThemePreferences {
	reducedMotion: boolean;
	defaultSidebarCollapsed: boolean;
	alignment: LayoutAlignment;
	windowControls: WindowControlsStyle;
	uiIconStyle: UIIconStyle;
	surfaceStyle: SurfaceStyleType;
	overlaySkin: OverlaySkinType;
	showShortcutHints: boolean;
	developerMode: boolean;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
	reducedMotion: false,
	defaultSidebarCollapsed: false,
	alignment: 'system',
	windowControls: 'system',
	uiIconStyle: 'standard',
	surfaceStyle: 'default',
	overlaySkin: 'default',
	showShortcutHints: true,
	developerMode: false,
};

export interface ThemeState {
	theme: ThemeMode;
	accent: string;
	textScale: number;
	uiGap: number;
	pageWidth: number;
	uiZoom: number;
	preferences: ThemePreferences;
}

export interface ThemePersistenceAdapter {
	load?: () => Promise<Partial<ThemeState>> | Partial<ThemeState>;
	save?: (state: ThemeState) => Promise<void> | void;
}

export interface ThemeContextValue {
	theme: ThemeMode;
	resolvedTheme: ResolvedTheme;
	setTheme: (theme: ThemeMode) => void;
	accent: string;
	accentReadable: string;
	accentContrast: string;
	setAccent: (accent: string) => void;
	textScale: number;
	setTextScale: (scale: number) => void;
	uiGap: number;
	setUiGap: (gap: number) => void;
	pageWidth: number;
	setPageWidth: (width: number | string) => void;
	uiZoom: number;
	setUiZoom: (zoom: number) => void;
	preferences: ThemePreferences;
	setPreferences: (update: Partial<ThemePreferences> | ((prev: ThemePreferences) => ThemePreferences)) => void;
	resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function safeReadStorage(key: string): string | null {
	if (typeof window === 'undefined') return null;
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

function safeWriteStorage(key: string, value: string): void {
	if (typeof window === 'undefined') return;
	try {
		window.localStorage.setItem(key, value);
	} catch {}
}

export interface ThemeProviderProps {
	defaultTheme?: ThemeMode;
	defaultAccent?: string;
	defaultTextScale?: number;
	defaultUiGap?: number;
	defaultPageWidth?: number;
	defaultUiZoom?: number;
	defaultPreferences?: Partial<ThemePreferences>;
	storageKeyPrefix?: string;
	persist?: boolean;
	adapter?: ThemePersistenceAdapter;
	children: React.ReactNode;
}

export function ThemeProvider({
	defaultTheme = 'system',
	defaultAccent = XERNERX_DEFAULT_ACCENT,
	defaultTextScale = 14,
	defaultUiGap = 16,
	defaultPageWidth = 90,
	defaultUiZoom = 100,
	defaultPreferences,
	storageKeyPrefix = 'xernerx_',
	persist = true,
	adapter,
	children,
}: ThemeProviderProps) {
	const initialPrefs = useMemo<ThemePreferences>(
		() => ({
			...DEFAULT_THEME_PREFERENCES,
			...defaultPreferences,
		}),
		[defaultPreferences]
	);

	const [theme, setThemeState] = useState<ThemeMode>(defaultTheme);
	const [systemTheme, setSystemTheme] = useState<ResolvedTheme>('dark');
	const [accent, setAccentState] = useState<string>(defaultAccent);
	const [textScale, setTextScaleState] = useState<number>(defaultTextScale);
	const [uiGap, setUiGapState] = useState<number>(defaultUiGap);
	const [pageWidth, setPageWidthState] = useState<number>(parsePageWidthPercent(defaultPageWidth));
	const [uiZoom, setUiZoomState] = useState<number>(defaultUiZoom);
	const [preferences, setPreferencesState] = useState<ThemePreferences>(initialPrefs);
	const hydratedRef = useRef(false);

	const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

	// Sync OS color-scheme media query
	useEffect(() => {
		setSystemTheme(getSystemThemeMode());
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
		const mq = window.matchMedia('(prefers-color-scheme: light)');
		const onChange = () => setSystemTheme(mq.matches ? 'light' : 'dark');
		if (mq.addEventListener) {
			mq.addEventListener('change', onChange);
			return () => mq.removeEventListener('change', onChange);
		}
		mq.addListener(onChange);
		return () => mq.removeListener(onChange);
	}, []);

	// Hydrate persisted preferences from localStorage / custom adapter
	useEffect(() => {
		let cancelled = false;

		const hydrate = async () => {
			if (persist) {
				const storedTheme = safeReadStorage(`${storageKeyPrefix}theme`);
				if (storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system') {
					setThemeState(storedTheme);
				}
				const storedAccent = safeReadStorage(`${storageKeyPrefix}accent`);
				if (storedAccent) setAccentState(storedAccent);

				const storedTextScale = safeReadStorage(`${storageKeyPrefix}textScale`);
				if (storedTextScale && !isNaN(Number(storedTextScale))) setTextScaleState(Number(storedTextScale));

				const storedUiGap = safeReadStorage(`${storageKeyPrefix}uiGap`);
				if (storedUiGap && !isNaN(Number(storedUiGap))) setUiGapState(Number(storedUiGap));

				const storedPageWidth = safeReadStorage(`${storageKeyPrefix}pageWidth`);
				if (storedPageWidth) setPageWidthState(parsePageWidthPercent(storedPageWidth));

				const storedUiZoom = safeReadStorage(`${storageKeyPrefix}uiZoom`);
				if (storedUiZoom && !isNaN(Number(storedUiZoom))) setUiZoomState(Number(storedUiZoom));

				const storedPrefs = safeReadStorage(`${storageKeyPrefix}preferences`);
				if (storedPrefs) {
					try {
						const parsed = JSON.parse(storedPrefs) as Partial<ThemePreferences>;
						setPreferencesState((prev) => ({ ...prev, ...parsed }));
					} catch {}
				}
			}

			if (adapter?.load) {
				try {
					const remote = await adapter.load();
					if (cancelled || !remote) return;
					if (remote.theme) setThemeState(remote.theme);
					if (remote.accent) setAccentState(remote.accent);
					if (typeof remote.textScale === 'number') setTextScaleState(remote.textScale);
					if (typeof remote.uiGap === 'number') setUiGapState(remote.uiGap);
					if (remote.pageWidth !== undefined) setPageWidthState(parsePageWidthPercent(remote.pageWidth));
					if (typeof remote.uiZoom === 'number') setUiZoomState(remote.uiZoom);
					if (remote.preferences) {
						setPreferencesState((prev) => ({ ...prev, ...remote.preferences }));
					}
				} catch {}
			}

			hydratedRef.current = true;
		};

		void hydrate();
		return () => {
			cancelled = true;
		};
	}, [adapter, persist, storageKeyPrefix]);

	const accentTokens = useMemo(() => computeAccentTokens(accent, resolvedTheme), [accent, resolvedTheme]);

	// Apply CSS custom properties & data attributes to <html>
	useEffect(() => {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;

		if (resolvedTheme === 'dark') {
			root.classList.add('dark');
		} else {
			root.classList.remove('dark');
		}

		root.style.setProperty('--accent', accentTokens.accent);
		root.style.setProperty('--accent-readable', accentTokens.accentReadable);
		root.style.setProperty('--accent-contrast', accentTokens.accentContrast);
		root.style.setProperty('--text-scale', `${textScale}px`);
		root.style.setProperty('--ui-gap', `${uiGap}px`);
		root.style.setProperty('--page-width', `${pageWidth}%`);
		root.style.setProperty('--ui-scale', String(uiZoom));
		root.style.setProperty('--ui-zoom', String(uiZoom / 100));

		if (preferences.reducedMotion) {
			root.classList.add('reduce-motion');
		} else {
			root.classList.remove('reduce-motion');
		}

		if (preferences.surfaceStyle && preferences.surfaceStyle !== 'default') {
			root.setAttribute('data-surface-style', preferences.surfaceStyle);
		} else {
			root.removeAttribute('data-surface-style');
		}

		if (preferences.uiIconStyle && preferences.uiIconStyle !== 'standard') {
			root.setAttribute('data-icon-style', preferences.uiIconStyle);
		} else {
			root.removeAttribute('data-icon-style');
		}

		if (preferences.overlaySkin && preferences.overlaySkin !== 'default') {
			root.setAttribute('data-overlay-skin', preferences.overlaySkin);
		} else {
			root.removeAttribute('data-overlay-skin');
		}
	}, [resolvedTheme, accentTokens, textScale, uiGap, pageWidth, uiZoom, preferences]);

	const persistState = useCallback(
		(next: ThemeState) => {
			if (persist) {
				safeWriteStorage(`${storageKeyPrefix}theme`, next.theme);
				safeWriteStorage(`${storageKeyPrefix}accent`, next.accent);
				safeWriteStorage(`${storageKeyPrefix}textScale`, String(next.textScale));
				safeWriteStorage(`${storageKeyPrefix}uiGap`, String(next.uiGap));
				safeWriteStorage(`${storageKeyPrefix}pageWidth`, String(next.pageWidth));
				safeWriteStorage(`${storageKeyPrefix}uiZoom`, String(next.uiZoom));
				safeWriteStorage(`${storageKeyPrefix}preferences`, JSON.stringify(next.preferences));
			}
			if (hydratedRef.current && adapter?.save) {
				void adapter.save(next);
			}
		},
		[adapter, persist, storageKeyPrefix]
	);

	const stateRef = useRef<ThemeState>({ theme, accent, textScale, uiGap, pageWidth, uiZoom, preferences });
	stateRef.current = { theme, accent, textScale, uiGap, pageWidth, uiZoom, preferences };

	const setTheme = useCallback(
		(nextTheme: ThemeMode) => {
			setThemeState(nextTheme);
			persistState({ ...stateRef.current, theme: nextTheme });
		},
		[persistState]
	);

	const setAccent = useCallback(
		(nextAccent: string) => {
			setAccentState(nextAccent);
			persistState({ ...stateRef.current, accent: nextAccent });
		},
		[persistState]
	);

	const setTextScale = useCallback(
		(nextScale: number) => {
			const clamped = Math.min(22, Math.max(10, nextScale));
			setTextScaleState(clamped);
			persistState({ ...stateRef.current, textScale: clamped });
		},
		[persistState]
	);

	const setUiGap = useCallback(
		(nextGap: number) => {
			const clamped = Math.min(32, Math.max(8, nextGap));
			setUiGapState(clamped);
			persistState({ ...stateRef.current, uiGap: clamped });
		},
		[persistState]
	);

	const setPageWidth = useCallback(
		(nextWidth: number | string) => {
			const parsed = parsePageWidthPercent(nextWidth);
			setPageWidthState(parsed);
			persistState({ ...stateRef.current, pageWidth: parsed });
		},
		[persistState]
	);

	const setUiZoom = useCallback(
		(nextZoom: number) => {
			const clamped = Math.min(150, Math.max(70, nextZoom));
			setUiZoomState(clamped);
			persistState({ ...stateRef.current, uiZoom: clamped });
		},
		[persistState]
	);

	const setPreferences = useCallback(
		(update: Partial<ThemePreferences> | ((prev: ThemePreferences) => ThemePreferences)) => {
			setPreferencesState((prev) => {
				const nextPrefs = typeof update === 'function' ? update(prev) : { ...prev, ...update };
				persistState({ ...stateRef.current, preferences: nextPrefs });
				return nextPrefs;
			});
		},
		[persistState]
	);

	const resetTheme = useCallback(() => {
		const nextState: ThemeState = {
			theme: defaultTheme,
			accent: defaultAccent,
			textScale: defaultTextScale,
			uiGap: defaultUiGap,
			pageWidth: parsePageWidthPercent(defaultPageWidth),
			uiZoom: defaultUiZoom,
			preferences: initialPrefs,
		};
		setThemeState(nextState.theme);
		setAccentState(nextState.accent);
		setTextScaleState(nextState.textScale);
		setUiGapState(nextState.uiGap);
		setPageWidthState(nextState.pageWidth);
		setUiZoomState(nextState.uiZoom);
		setPreferencesState(nextState.preferences);
		persistState(nextState);
	}, [defaultAccent, defaultPageWidth, defaultTextScale, defaultTheme, defaultUiGap, defaultUiZoom, initialPrefs, persistState]);

	const value = useMemo<ThemeContextValue>(
		() => ({
			theme,
			resolvedTheme,
			setTheme,
			accent: accentTokens.accent,
			accentReadable: accentTokens.accentReadable,
			accentContrast: accentTokens.accentContrast,
			setAccent,
			textScale,
			setTextScale,
			uiGap,
			setUiGap,
			pageWidth,
			setPageWidth,
			uiZoom,
			setUiZoom,
			preferences,
			setPreferences,
			resetTheme,
		}),
		[theme, resolvedTheme, setTheme, accentTokens, setAccent, textScale, setTextScale, uiGap, setUiGap, pageWidth, setPageWidth, uiZoom, setUiZoom, preferences, setPreferences, resetTheme]
	);

	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const FALLBACK_THEME_VALUE: ThemeContextValue = {
	theme: 'system',
	resolvedTheme: 'dark',
	setTheme: () => {},
	accent: XERNERX_DEFAULT_ACCENT,
	accentReadable: XERNERX_DEFAULT_ACCENT,
	accentContrast: '#fafafa',
	setAccent: () => {},
	textScale: 14,
	setTextScale: () => {},
	uiGap: 16,
	setUiGap: () => {},
	pageWidth: 90,
	setPageWidth: () => {},
	uiZoom: 100,
	setUiZoom: () => {},
	preferences: DEFAULT_THEME_PREFERENCES,
	setPreferences: () => {},
	resetTheme: () => {},
};

export function useTheme(): ThemeContextValue {
	const ctx = useContext(ThemeContext);
	if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
	return ctx;
}

export function useOptionalTheme(): ThemeContextValue {
	return useContext(ThemeContext) ?? FALLBACK_THEME_VALUE;
}

export function useEffectiveAlignment(): { effectiveAlignment: 'left' | 'right'; isRightAligned: boolean } {
	const { preferences } = useOptionalTheme();
	const { platform } = useOptionalPlatform();

	const effectiveAlignment: 'left' | 'right' = preferences.alignment === 'right' ? 'right' : preferences.alignment === 'left' ? 'left' : platform === 'macos' ? 'right' : 'left';

	return {
		effectiveAlignment,
		isRightAligned: effectiveAlignment === 'right',
	};
}

/**
 * Lightweight component that keeps <html> Light/Dark mode synced with the OS preference
 * when you do not need the full ThemeProvider state.
 */
export function SystemThemeSync({ accent = XERNERX_DEFAULT_ACCENT }: { accent?: string }) {
	useEffect(() => {
		applySystemTheme(accent);
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
		const mq = window.matchMedia('(prefers-color-scheme: light)');
		const onChange = () => applySystemTheme(accent);
		if (mq.addEventListener) {
			mq.addEventListener('change', onChange);
			return () => mq.removeEventListener('change', onChange);
		}
		mq.addListener(onChange);
		return () => mq.removeListener(onChange);
	}, [accent]);

	return null;
}
