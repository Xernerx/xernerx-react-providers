/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
	XERNERX_DEFAULT_ACCENT,
	XERNERX_DEFAULT_ACCENT_SECONDARY,
	XERNERX_DEFAULT_ANIMATE,
	XERNERX_DEFAULT_GLOW,
	XERNERX_DEFAULT_GRADIENT,
	XERNERX_DEFAULT_SHAPE,
	XERNERX_DENSITY_GAPS,
	XERNERX_GRADIENT_PRESETS,
	applySystemTheme,
	computeAccentTokens,
	getControlSizeFromDensity,
	getLayoutDensityFromGap,
	getSystemThemeMode,
	normalizeRemScale,
	parsePageWidthPercent,
	parseXernerxAnimate,
	parseXernerxGlow,
	parseXernerxGradient,
	parseXernerxShape,
	readRootCssVar,
	resolveCssColor,
	type ControlSize,
	type LayoutAlignment,
	type LayoutDensity,
	type OverlaySkinType,
	type ResolvedTheme,
	type SurfaceStyleType,
	type ThemeMode,
	type UIIconStyle,
	type WindowControlsStyle,
	type XernerxAnimate,
	type XernerxGlow,
	type XernerxGradientPresetName,
	type XernerxGradientProfile,
	type XernerxShape,
} from './theme';
import { useSafePlatform } from './PlatformProvider';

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
	windowControls: 'minimal',
	uiIconStyle: 'standard',
	surfaceStyle: 'default',
	overlaySkin: 'default',
	showShortcutHints: true,
	developerMode: false,
};

export interface ThemeState {
	theme: ThemeMode;
	accent: string;
	accentSecondary: string | null;
	shape: XernerxShape;
	animate: XernerxAnimate;
	gradient: XernerxGradientProfile;
	glow: XernerxGlow;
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
	/** Resolved secondary gradient stop (auto-derived from accent unless explicitly set) */
	accentSecondary: string;
	/** Explicit user-selected secondary stop, or null when auto-derived */
	customAccentSecondary: string | null;
	/** Ready-to-use CSS linear-gradient(135deg, accent, accentSecondary) */
	accentGradient: string;
	accentReadable: string;
	accentContrast: string;
	setAccent: (accent: string) => void;
	setAccentSecondary: (secondary: string | null) => void;
	setAccentGradient: (from: string, to: string) => void;
	/** Global default corner geometry inherited from CSS `--shape` or set via `setShape()` (locally overridable per component) */
	shape: XernerxShape;
	setShape: (shape: XernerxShape) => void;
	/** Global default animation profile inherited from CSS `--animate` or set via `setAnimate()` (used when an element sets `animate={true}`; `'none'` disables opt-in animations globally) */
	animate: XernerxAnimate;
	setAnimate: (animate: XernerxAnimate) => void;
	/** Global gradient profile inherited from CSS `--gradient` or set via `setGradient()` (`'accent'`, preset name, or `'none'` kill-switch) */
	gradient: XernerxGradientProfile;
	setGradient: (gradient: XernerxGradientProfile) => void;
	/** `false` when global `gradient === 'none'`, otherwise `true` */
	gradientsEnabled: boolean;
	/** Global default glow profile inherited from CSS `--glow` or set via `setGlow()` (`'pulse'`, `'static'`, or `'none'` kill-switch; composes with `gradient` & `animate`) */
	glow: XernerxGlow;
	setGlow: (glow: XernerxGlow) => void;
	textScale: number;
	setTextScale: (scale: number) => void;
	uiGap: number;
	setUiGap: (gap: number) => void;
	density: LayoutDensity;
	setDensity: (density: LayoutDensity) => void;
	/** Default UI control size derived from layout density (compact -> sm, standard -> md, spacious -> lg) */
	controlSize: ControlSize;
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

function safeRemoveStorage(key: string): void {
	if (typeof window === 'undefined') return;
	try {
		window.localStorage.removeItem(key);
	} catch {}
}

export interface ThemeProviderProps {
	defaultTheme?: ThemeMode;
	defaultAccent?: string;
	defaultAccentSecondary?: string | null;
	defaultShape?: XernerxShape;
	defaultAnimate?: XernerxAnimate;
	defaultGradient?: XernerxGradientProfile;
	defaultGlow?: XernerxGlow;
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
	defaultAccent,
	defaultAccentSecondary,
	defaultShape,
	defaultAnimate,
	defaultGradient,
	defaultGlow,
	defaultTextScale = 1,
	defaultUiGap = 1,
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
	const [accentOverride, setAccentOverride] = useState<string | null>(defaultAccent ?? null);
	const [accentSecondaryOverride, setAccentSecondaryOverride] = useState<string | null>(defaultAccentSecondary ?? null);
	const [cssAccent, setCssAccent] = useState<string | null>(null);
	const [cssAccentSecondary, setCssAccentSecondary] = useState<string | null>(null);
	const [shapeOverride, setShapeOverride] = useState<XernerxShape | null>(defaultShape ?? null);
	const [animateOverride, setAnimateOverride] = useState<XernerxAnimate | null>(defaultAnimate ?? null);
	const [gradientOverride, setGradientOverride] = useState<XernerxGradientProfile | null>(defaultGradient ?? null);
	const [glowOverride, setGlowOverride] = useState<XernerxGlow | null>(defaultGlow ?? null);
	const [cssShape, setCssShape] = useState<XernerxShape | null>(null);
	const [cssAnimate, setCssAnimate] = useState<XernerxAnimate | null>(null);
	const [cssGradient, setCssGradient] = useState<XernerxGradientProfile | null>(null);
	const [cssGlow, setCssGlow] = useState<XernerxGlow | null>(null);
	const [textScale, setTextScaleState] = useState<number>(() => normalizeRemScale(defaultTextScale, 0.625, 1.5));
	const [uiGap, setUiGapState] = useState<number>(() => normalizeRemScale(defaultUiGap, 0.5, 2));
	const [pageWidth, setPageWidthState] = useState<number>(parsePageWidthPercent(defaultPageWidth));
	const [uiZoom, setUiZoomState] = useState<number>(defaultUiZoom);
	const [preferences, setPreferencesState] = useState<ThemePreferences>(initialPrefs);
	const hydratedRef = useRef(false);
	const wroteInlineAccentRef = useRef(false);
	const wroteInlineSecondaryRef = useRef(false);
	const wroteInlineShapeRef = useRef(false);
	const wroteInlineAnimateRef = useRef(false);
	const wroteInlineGradientRef = useRef(false);
	const wroteInlineGlowRef = useRef(false);

	const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;
	const accent = accentOverride ?? cssAccent ?? XERNERX_DEFAULT_ACCENT;
	const accentSecondary = accentSecondaryOverride ?? (accentOverride === null ? cssAccentSecondary : null);
	const shape: XernerxShape = shapeOverride ?? cssShape ?? XERNERX_DEFAULT_SHAPE;
	const animate: XernerxAnimate = animateOverride ?? cssAnimate ?? XERNERX_DEFAULT_ANIMATE;
	const gradient: XernerxGradientProfile = gradientOverride ?? cssGradient ?? XERNERX_DEFAULT_GRADIENT;
	const glow: XernerxGlow = glowOverride ?? cssGlow ?? XERNERX_DEFAULT_GLOW;
	const gradientsEnabled = gradient !== 'none';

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
				if (storedAccent) setAccentOverride(storedAccent);

				const storedSecondary = safeReadStorage(`${storageKeyPrefix}accentSecondary`);
				if (storedSecondary) setAccentSecondaryOverride(storedSecondary);

				const storedShape = parseXernerxShape(safeReadStorage(`${storageKeyPrefix}shape`));
				if (storedShape) setShapeOverride(storedShape);

				const storedAnimate = parseXernerxAnimate(safeReadStorage(`${storageKeyPrefix}animate`));
				if (storedAnimate) setAnimateOverride(storedAnimate);

				const storedGradient = parseXernerxGradient(safeReadStorage(`${storageKeyPrefix}gradient`));
				if (storedGradient) setGradientOverride(storedGradient);

				const storedGlow = parseXernerxGlow(safeReadStorage(`${storageKeyPrefix}glow`));
				if (storedGlow) setGlowOverride(storedGlow);

				const storedTextScale = safeReadStorage(`${storageKeyPrefix}textScale`);
				if (storedTextScale && !isNaN(Number(storedTextScale))) setTextScaleState(normalizeRemScale(Number(storedTextScale), 0.625, 1.5));

				const storedUiGap = safeReadStorage(`${storageKeyPrefix}uiGap`);
				if (storedUiGap && !isNaN(Number(storedUiGap))) setUiGapState(normalizeRemScale(Number(storedUiGap), 0.5, 2));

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
					if (remote.accent) setAccentOverride(remote.accent);
					if (remote.accentSecondary !== undefined) setAccentSecondaryOverride(remote.accentSecondary);
					if (remote.shape) setShapeOverride(remote.shape);
					if (remote.animate) setAnimateOverride(remote.animate);
					if (remote.gradient) setGradientOverride(remote.gradient);
					if (remote.glow) setGlowOverride(remote.glow);
					if (typeof remote.textScale === 'number') setTextScaleState(normalizeRemScale(remote.textScale, 0.625, 1.5));
					if (typeof remote.uiGap === 'number') setUiGapState(normalizeRemScale(remote.uiGap, 0.5, 2));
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

	const accentTokens = useMemo(() => computeAccentTokens(accent, resolvedTheme, accentSecondary), [accent, resolvedTheme, accentSecondary]);

	// Apply CSS custom properties & data attributes to <html>
	useEffect(() => {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;

		if (resolvedTheme === 'dark') {
			root.classList.add('dark');
		} else {
			root.classList.remove('dark');
		}
		root.style.colorScheme = resolvedTheme;

		if (accentOverride !== null) {
			root.style.setProperty('--accent', accentTokens.accent);
			root.style.setProperty('--accent-secondary', accentTokens.accentSecondary);
			root.style.setProperty('--accent-gradient', accentTokens.accentGradient);
			root.style.setProperty('--accent-gradient-soft', accentTokens.accentGradientSoft);
			root.style.setProperty('--accent-contrast', accentTokens.accentContrast);
			if (accentTokens.accentReadable !== accentTokens.accent) {
				root.style.setProperty('--accent-readable', accentTokens.accentReadable);
				root.setAttribute('data-accent-readable', 'true');
			} else {
				root.style.removeProperty('--accent-readable');
				root.removeAttribute('data-accent-readable');
			}
			wroteInlineAccentRef.current = true;
			wroteInlineSecondaryRef.current = true;
		} else {
			if (wroteInlineAccentRef.current) {
				root.style.removeProperty('--accent');
				root.style.removeProperty('--accent-gradient');
				root.style.removeProperty('--accent-gradient-soft');
				wroteInlineAccentRef.current = false;
			}
			if (accentSecondaryOverride === null && wroteInlineSecondaryRef.current) {
				root.style.removeProperty('--accent-secondary');
				root.style.removeProperty('--accent-gradient');
				root.style.removeProperty('--accent-gradient-soft');
				wroteInlineSecondaryRef.current = false;
			}

			const detectedAccent = resolveCssColor(readRootCssVar('--accent'));
			const detectedSecondaryRaw = readRootCssVar('--accent-secondary');
			const parsedSecondary = resolveCssColor(detectedSecondaryRaw);
			const isUnchangedDefaultSecondary =
				parsedSecondary !== null &&
				parsedSecondary.toLowerCase() === XERNERX_DEFAULT_ACCENT_SECONDARY.toLowerCase() &&
				detectedAccent !== null &&
				detectedAccent.toLowerCase() !== XERNERX_DEFAULT_ACCENT.toLowerCase();
			const detectedSecondary = isUnchangedDefaultSecondary ? null : parsedSecondary;

			if (detectedAccent !== cssAccent) {
				setCssAccent(detectedAccent);
			}
			if (detectedSecondary !== cssAccentSecondary) {
				setCssAccentSecondary(detectedSecondary);
			}

			const liveTokens = computeAccentTokens(
				detectedAccent ?? XERNERX_DEFAULT_ACCENT,
				resolvedTheme,
				accentSecondaryOverride ?? detectedSecondary
			);

			root.style.setProperty('--accent-contrast', liveTokens.accentContrast);
			if (liveTokens.accentReadable !== liveTokens.accent) {
				root.style.setProperty('--accent-readable', liveTokens.accentReadable);
				root.setAttribute('data-accent-readable', 'true');
			} else {
				root.style.removeProperty('--accent-readable');
				root.removeAttribute('data-accent-readable');
			}

			if (accentSecondaryOverride !== null) {
				root.style.setProperty('--accent-secondary', liveTokens.accentSecondary);
				root.style.setProperty('--accent-gradient', liveTokens.accentGradient);
				root.style.setProperty('--accent-gradient-soft', liveTokens.accentGradientSoft);
				wroteInlineSecondaryRef.current = true;
			} else if (detectedAccent && detectedAccent.toLowerCase() !== XERNERX_DEFAULT_ACCENT.toLowerCase() && detectedSecondary === null) {
				const supportsRelativeColor =
					typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', 'oklch(from red l c h)');
				if (!supportsRelativeColor) {
					root.style.setProperty('--accent-secondary', liveTokens.accentSecondary);
					wroteInlineSecondaryRef.current = true;
				}
			}
		}

		root.style.setProperty('--text-scale', `${textScale}rem`);
		root.style.setProperty('--ui-gap', `${uiGap}rem`);
		root.style.setProperty('--page-width', `${pageWidth}%`);
		root.style.setProperty('--ui-scale', String(uiZoom));
		root.style.setProperty('--ui-zoom', String(uiZoom / 100));
		if (uiZoom !== 100) {
			root.setAttribute('data-ui-zoom', String(uiZoom));
		} else {
			root.removeAttribute('data-ui-zoom');
		}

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

		// Sync global --shape token (inherits CSS :root { --shape } when not overridden)
		if (shapeOverride !== null) {
			root.style.setProperty('--shape', shapeOverride);
			wroteInlineShapeRef.current = true;
		} else {
			if (wroteInlineShapeRef.current) {
				root.style.removeProperty('--shape');
				wroteInlineShapeRef.current = false;
			}
			const detectedShape = parseXernerxShape(readRootCssVar('--shape'));
			if (detectedShape !== cssShape) setCssShape(detectedShape);
		}
		root.setAttribute('data-shape', shape);

		// Sync global --animate token (inherits CSS :root { --animate } when not overridden)
		if (animateOverride !== null) {
			root.style.setProperty('--animate', animateOverride);
			wroteInlineAnimateRef.current = true;
		} else {
			if (wroteInlineAnimateRef.current) {
				root.style.removeProperty('--animate');
				wroteInlineAnimateRef.current = false;
			}
			const detectedAnimate = parseXernerxAnimate(readRootCssVar('--animate'));
			if (detectedAnimate !== cssAnimate) setCssAnimate(detectedAnimate);
		}
		root.setAttribute('data-animate', animate);

		// Sync global --gradient profile token & preset stops (--gradient-from / --gradient-to)
		if (gradientOverride !== null) {
			root.style.setProperty('--gradient', gradientOverride);
			wroteInlineGradientRef.current = true;
		} else {
			if (wroteInlineGradientRef.current) {
				root.style.removeProperty('--gradient');
				wroteInlineGradientRef.current = false;
			}
			const detectedGradient = parseXernerxGradient(readRootCssVar('--gradient'));
			if (detectedGradient !== cssGradient) setCssGradient(detectedGradient);
		}
		root.setAttribute('data-gradient', gradient);

		// Sync global --glow profile token (inherits CSS :root { --glow } when not overridden)
		if (glowOverride !== null) {
			root.style.setProperty('--glow', glowOverride);
			wroteInlineGlowRef.current = true;
		} else {
			if (wroteInlineGlowRef.current) {
				root.style.removeProperty('--glow');
				wroteInlineGlowRef.current = false;
			}
			const detectedGlow = parseXernerxGlow(readRootCssVar('--glow'));
			if (detectedGlow !== cssGlow) setCssGlow(detectedGlow);
		}
		root.setAttribute('data-glow', glow);

		const presetStops = gradient !== 'accent' && gradient !== 'none' && gradient in XERNERX_GRADIENT_PRESETS
			? XERNERX_GRADIENT_PRESETS[gradient as XernerxGradientPresetName]
			: null;
		if (presetStops) {
			root.style.setProperty('--gradient-from', presetStops.from);
			root.style.setProperty('--gradient-to', presetStops.to);
			root.style.setProperty('--accent-gradient', `linear-gradient(135deg, ${presetStops.from} 0%, ${presetStops.to} 100%)`);
			root.style.setProperty(
				'--accent-gradient-soft',
				`linear-gradient(135deg, color-mix(in srgb, ${presetStops.from} 16%, transparent) 0%, color-mix(in srgb, ${presetStops.to} 16%, transparent) 100%)`
			);
		} else {
			root.style.removeProperty('--gradient-from');
			root.style.removeProperty('--gradient-to');
			if (accentOverride === null && accentSecondaryOverride === null) {
				root.style.removeProperty('--accent-gradient');
				root.style.removeProperty('--accent-gradient-soft');
			}
		}
	}, [
		resolvedTheme,
		accentOverride,
		accentSecondaryOverride,
		accentTokens,
		cssAccent,
		cssAccentSecondary,
		shapeOverride,
		cssShape,
		shape,
		animateOverride,
		cssAnimate,
		animate,
		gradientOverride,
		cssGradient,
		gradient,
		glowOverride,
		cssGlow,
		glow,
		textScale,
		uiGap,
		pageWidth,
		uiZoom,
		preferences,
	]);

	const accentOverrideRef = useRef<string | null>(accentOverride);
	accentOverrideRef.current = accentOverride;
	const accentSecondaryOverrideRef = useRef<string | null>(accentSecondaryOverride);
	accentSecondaryOverrideRef.current = accentSecondaryOverride;
	const shapeOverrideRef = useRef<XernerxShape | null>(shapeOverride);
	shapeOverrideRef.current = shapeOverride;
	const animateOverrideRef = useRef<XernerxAnimate | null>(animateOverride);
	animateOverrideRef.current = animateOverride;
	const gradientOverrideRef = useRef<XernerxGradientProfile | null>(gradientOverride);
	gradientOverrideRef.current = gradientOverride;
	const glowOverrideRef = useRef<XernerxGlow | null>(glowOverride);
	glowOverrideRef.current = glowOverride;

	const persistState = useCallback(
		(next: ThemeState) => {
			if (persist) {
				safeWriteStorage(`${storageKeyPrefix}theme`, next.theme);
				if (accentOverrideRef.current !== null) {
					safeWriteStorage(`${storageKeyPrefix}accent`, next.accent);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}accent`);
				}
				if (accentSecondaryOverrideRef.current !== null && next.accentSecondary) {
					safeWriteStorage(`${storageKeyPrefix}accentSecondary`, next.accentSecondary);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}accentSecondary`);
				}
				if (shapeOverrideRef.current !== null) {
					safeWriteStorage(`${storageKeyPrefix}shape`, next.shape);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}shape`);
				}
				if (animateOverrideRef.current !== null) {
					safeWriteStorage(`${storageKeyPrefix}animate`, next.animate);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}animate`);
				}
				if (gradientOverrideRef.current !== null) {
					safeWriteStorage(`${storageKeyPrefix}gradient`, next.gradient);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}gradient`);
				}
				if (glowOverrideRef.current !== null) {
					safeWriteStorage(`${storageKeyPrefix}glow`, next.glow);
				} else {
					safeRemoveStorage(`${storageKeyPrefix}glow`);
				}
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

	const stateRef = useRef<ThemeState>({ theme, accent, accentSecondary, shape, animate, gradient, glow, textScale, uiGap, pageWidth, uiZoom, preferences });
	stateRef.current = { theme, accent, accentSecondary, shape, animate, gradient, glow, textScale, uiGap, pageWidth, uiZoom, preferences };

	const setTheme = useCallback(
		(nextTheme: ThemeMode) => {
			setThemeState(nextTheme);
			persistState({ ...stateRef.current, theme: nextTheme });
		},
		[persistState]
	);

	const setAccent = useCallback(
		(nextAccent: string) => {
			accentOverrideRef.current = nextAccent;
			accentSecondaryOverrideRef.current = null;
			setAccentOverride(nextAccent);
			setAccentSecondaryOverride(null);
			persistState({ ...stateRef.current, accent: nextAccent, accentSecondary: null });
		},
		[persistState]
	);

	const setAccentSecondary = useCallback(
		(nextSecondary: string | null) => {
			accentSecondaryOverrideRef.current = nextSecondary;
			setAccentSecondaryOverride(nextSecondary);
			persistState({ ...stateRef.current, accentSecondary: nextSecondary });
		},
		[persistState]
	);

	const setAccentGradient = useCallback(
		(from: string, to: string) => {
			accentOverrideRef.current = from;
			accentSecondaryOverrideRef.current = to;
			gradientOverrideRef.current = 'accent';
			setAccentOverride(from);
			setAccentSecondaryOverride(to);
			setGradientOverride('accent');
			persistState({ ...stateRef.current, accent: from, accentSecondary: to, gradient: 'accent' });
		},
		[persistState]
	);

	const setShape = useCallback(
		(nextShape: XernerxShape) => {
			shapeOverrideRef.current = nextShape;
			setShapeOverride(nextShape);
			persistState({ ...stateRef.current, shape: nextShape });
		},
		[persistState]
	);

	const setAnimate = useCallback(
		(nextAnimate: XernerxAnimate) => {
			animateOverrideRef.current = nextAnimate;
			setAnimateOverride(nextAnimate);
			persistState({ ...stateRef.current, animate: nextAnimate });
		},
		[persistState]
	);

	const setGradient = useCallback(
		(nextGradient: XernerxGradientProfile) => {
			gradientOverrideRef.current = nextGradient;
			setGradientOverride(nextGradient);
			persistState({ ...stateRef.current, gradient: nextGradient });
		},
		[persistState]
	);

	const setGlow = useCallback(
		(nextGlow: XernerxGlow) => {
			glowOverrideRef.current = nextGlow;
			setGlowOverride(nextGlow);
			persistState({ ...stateRef.current, glow: nextGlow });
		},
		[persistState]
	);

	const setTextScale = useCallback(
		(nextScale: number) => {
			const clamped = normalizeRemScale(nextScale, 0.625, 1.5);
			setTextScaleState(clamped);
			persistState({ ...stateRef.current, textScale: clamped });
		},
		[persistState]
	);

	const setUiGap = useCallback(
		(nextGap: number) => {
			const clamped = normalizeRemScale(nextGap, 0.5, 2);
			setUiGapState(clamped);
			persistState({ ...stateRef.current, uiGap: clamped });
		},
		[persistState]
	);

	const density = useMemo<LayoutDensity>(() => getLayoutDensityFromGap(uiGap), [uiGap]);
	const controlSize = useMemo<ControlSize>(() => getControlSizeFromDensity(density), [density]);

	const setDensity = useCallback(
		(nextDensity: LayoutDensity) => {
			setUiGap(XERNERX_DENSITY_GAPS[nextDensity]);
		},
		[setUiGap]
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
		const nextAccentOverride = defaultAccent ?? null;
		const nextSecondaryOverride = defaultAccentSecondary ?? null;
		const nextShapeOverride = defaultShape ?? null;
		const nextAnimateOverride = defaultAnimate ?? null;
		const nextGradientOverride = defaultGradient ?? null;
		const nextGlowOverride = defaultGlow ?? null;
		accentOverrideRef.current = nextAccentOverride;
		accentSecondaryOverrideRef.current = nextSecondaryOverride;
		shapeOverrideRef.current = nextShapeOverride;
		animateOverrideRef.current = nextAnimateOverride;
		gradientOverrideRef.current = nextGradientOverride;
		glowOverrideRef.current = nextGlowOverride;
		const nextState: ThemeState = {
			theme: defaultTheme,
			accent: nextAccentOverride ?? cssAccent ?? XERNERX_DEFAULT_ACCENT,
			accentSecondary: nextSecondaryOverride ?? (nextAccentOverride === null ? cssAccentSecondary : null),
			shape: nextShapeOverride ?? cssShape ?? XERNERX_DEFAULT_SHAPE,
			animate: nextAnimateOverride ?? cssAnimate ?? XERNERX_DEFAULT_ANIMATE,
			gradient: nextGradientOverride ?? cssGradient ?? XERNERX_DEFAULT_GRADIENT,
			glow: nextGlowOverride ?? cssGlow ?? XERNERX_DEFAULT_GLOW,
			textScale: defaultTextScale,
			uiGap: defaultUiGap,
			pageWidth: parsePageWidthPercent(defaultPageWidth),
			uiZoom: defaultUiZoom,
			preferences: initialPrefs,
		};
		setThemeState(nextState.theme);
		setAccentOverride(nextAccentOverride);
		setAccentSecondaryOverride(nextSecondaryOverride);
		setShapeOverride(nextShapeOverride);
		setAnimateOverride(nextAnimateOverride);
		setGradientOverride(nextGradientOverride);
		setGlowOverride(nextGlowOverride);
		setTextScaleState(nextState.textScale);
		setUiGapState(nextState.uiGap);
		setPageWidthState(nextState.pageWidth);
		setUiZoomState(nextState.uiZoom);
		setPreferencesState(nextState.preferences);
		persistState(nextState);
	}, [
		cssAccent,
		cssAccentSecondary,
		cssAnimate,
		cssGlow,
		cssGradient,
		cssShape,
		defaultAccent,
		defaultAccentSecondary,
		defaultAnimate,
		defaultGlow,
		defaultGradient,
		defaultPageWidth,
		defaultShape,
		defaultTextScale,
		defaultTheme,
		defaultUiGap,
		defaultUiZoom,
		initialPrefs,
		persistState,
	]);

	const resolvedAccentGradient = useMemo(() => {
		if (gradient !== 'accent' && gradient !== 'none' && gradient in XERNERX_GRADIENT_PRESETS) {
			const stops = XERNERX_GRADIENT_PRESETS[gradient as XernerxGradientPresetName];
			return `linear-gradient(135deg, ${stops.from} 0%, ${stops.to} 100%)`;
		}
		return accentTokens.accentGradient;
	}, [accentTokens.accentGradient, gradient]);

	const value = useMemo<ThemeContextValue>(
		() => ({
			theme,
			resolvedTheme,
			setTheme,
			accent: accentTokens.accent,
			accentSecondary: accentTokens.accentSecondary,
			customAccentSecondary: accentSecondary,
			accentGradient: resolvedAccentGradient,
			accentReadable: accentTokens.accentReadable,
			accentContrast: accentTokens.accentContrast,
			setAccent,
			setAccentSecondary,
			setAccentGradient,
			shape,
			setShape,
			animate,
			setAnimate,
			gradient,
			setGradient,
			gradientsEnabled,
			glow,
			setGlow,
			textScale,
			setTextScale,
			uiGap,
			setUiGap,
			density,
			setDensity,
			controlSize,
			pageWidth,
			setPageWidth,
			uiZoom,
			setUiZoom,
			preferences,
			setPreferences,
			resetTheme,
		}),
		[
			theme,
			resolvedTheme,
			setTheme,
			accentTokens,
			accentSecondary,
			resolvedAccentGradient,
			setAccent,
			setAccentSecondary,
			setAccentGradient,
			shape,
			setShape,
			animate,
			setAnimate,
			gradient,
			setGradient,
			gradientsEnabled,
			glow,
			setGlow,
			textScale,
			setTextScale,
			uiGap,
			setUiGap,
			density,
			setDensity,
			controlSize,
			pageWidth,
			setPageWidth,
			uiZoom,
			setUiZoom,
			preferences,
			setPreferences,
			resetTheme,
		]
	);

	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const FALLBACK_THEME_VALUE: ThemeContextValue = {
	theme: 'system',
	resolvedTheme: 'dark',
	setTheme: () => {},
	accent: XERNERX_DEFAULT_ACCENT,
	accentSecondary: '#a855f7',
	customAccentSecondary: null,
	accentGradient: `linear-gradient(135deg, ${XERNERX_DEFAULT_ACCENT} 0%, #a855f7 100%)`,
	accentReadable: XERNERX_DEFAULT_ACCENT,
	accentContrast: '#fafafa',
	setAccent: () => {},
	setAccentSecondary: () => {},
	setAccentGradient: () => {},
	shape: XERNERX_DEFAULT_SHAPE,
	setShape: () => {},
	animate: XERNERX_DEFAULT_ANIMATE,
	setAnimate: () => {},
	gradient: XERNERX_DEFAULT_GRADIENT,
	setGradient: () => {},
	gradientsEnabled: true,
	glow: XERNERX_DEFAULT_GLOW,
	setGlow: () => {},
	textScale: 1,
	setTextScale: () => {},
	uiGap: 1,
	setUiGap: () => {},
	density: 'standard',
	setDensity: () => {},
	controlSize: 'md',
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

export function useSafeTheme(): ThemeContextValue {
	return useContext(ThemeContext) ?? FALLBACK_THEME_VALUE;
}

export function useEffectiveAlignment(): { effectiveAlignment: 'left' | 'right'; isRightAligned: boolean } {
	const { preferences } = useSafeTheme();
	const { platform } = useSafePlatform();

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
export function SystemThemeSync({ accent }: { accent?: string }) {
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
