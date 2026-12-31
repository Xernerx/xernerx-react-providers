/** @format */

import {
	DEFAULT_COOKIE_PREFERENCES,
	normalizePreferences,
	parseCookieHeader,
	resolveCookieCategories,
	type CookieCategoriesConfig,
	type CookieCategoryEntry,
	type CookieCategoryMeta,
	type CookiePreferences,
	type ResolvedCookieCategory,
} from './core/cookie';
import {
	DEFAULT_ENVIRONMENTS,
	XERNERX_ENVIRONMENT_PRESET,
	defaultDetectEnvironment,
	isIpOrLocalhost,
	normalizeStage,
	readProcessEnvironment,
	rewriteEnvUrl,
	type BuiltinEnvironment,
	type Environment,
	type EnvironmentPreset,
} from './core/environment';
import { DEFAULT_UI_LOCALE, createTranslator, type LocaleLanguage } from './core/locale';
import { DEFAULT_PLATFORM, detectPlatformFromSignals, type PlatformContextValue } from './core/platform';
import { parseToastLocation, type ToastLocation, type ToastLocationX, type ToastLocationY } from './location';
import {
	XERNERX_DEFAULT_ACCENT,
	XERNERX_DEFAULT_ACCENT_SECONDARY,
	XERNERX_DEFAULT_ANIMATE,
	XERNERX_DEFAULT_GLOW,
	XERNERX_DEFAULT_GRADIENT,
	XERNERX_DEFAULT_SHAPE,
	XERNERX_GRADIENT_PRESETS,
	computeAccentTokens,
	getControlSizeFromDensity,
	getLayoutDensityFromGap,
	normalizeRemScale,
	parsePageWidthPercent,
	parseXernerxAnimate,
	parseXernerxGlow,
	parseXernerxGradient,
	parseXernerxShape,
	type ControlSize,
	type LayoutDensity,
	type ResolvedTheme,
	type ThemeMode,
	type XernerxAnimate,
	type XernerxGlow,
	type XernerxGradientProfile,
	type XernerxShape,
} from './theme';

export { DEFAULT_ENVIRONMENTS, DEFAULT_PLATFORM, DEFAULT_UI_LOCALE, XERNERX_ENVIRONMENT_PRESET, parseToastLocation };
export type {
	BuiltinEnvironment,
	CookieCategoriesConfig,
	CookieCategoryEntry,
	CookieCategoryMeta,
	CookiePreferences,
	Environment,
	EnvironmentPreset,
	LocaleLanguage,
	PlatformContextValue,
	ResolvedCookieCategory,
	ToastLocation,
	ToastLocationX,
	ToastLocationY,
};

/** Structural match for Web `Headers` and Next.js `ReadonlyHeaders`. */
export interface HeadersLike {
	get(name: string): string | null | undefined;
}

function isHeadersLike(input: unknown): input is HeadersLike {
	return Boolean(input && typeof input === 'object' && typeof (input as HeadersLike).get === 'function');
}

function getCookieHeader(input?: string | HeadersLike | null): string | null | undefined {
	return isHeadersLike(input) ? input.get('cookie') : input;
}

function stripHostPort(rawHost: string): string {
	const first = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
	if (!first) return '';
	if (first.startsWith('[')) {
		const endBracket = first.indexOf(']');
		return endBracket !== -1 ? first.slice(0, endBracket + 1) : first;
	}
	const colonIdx = first.indexOf(':');
	return colonIdx !== -1 ? first.slice(0, colonIdx) : first;
}

function formatNormalizedLocation(raw: string | null | undefined, fallbackRightAligned = false, defaultY: ToastLocationY = 'bottom'): ToastLocation {
	const { x, y } = parseToastLocation(raw, fallbackRightAligned, defaultY);
	return `${x} ${y}` as ToastLocation;
}

// ---------------------------------------------------------------------------
// 1. ThemeProvider
// ---------------------------------------------------------------------------

export interface ServerThemeOptions {
	cookiePrefix?: string;
	defaultTheme?: ThemeMode;
	systemTheme?: ResolvedTheme;
	defaultAccent?: string;
	defaultAccentSecondary?: string | null;
	defaultShape?: XernerxShape;
	defaultAnimate?: XernerxAnimate;
	defaultGradient?: XernerxGradientProfile;
	defaultGlow?: XernerxGlow;
	defaultTextScale?: number;
	defaultUiGap?: number;
	defaultPageWidth?: number | string;
	defaultUiZoom?: number;
}

export interface ServerThemeResult {
	theme: ThemeMode;
	resolvedTheme: ResolvedTheme;
	accent: string;
	accentSecondary: string;
	customAccentSecondary: string | null;
	accentGradient: string;
	accentReadable: string;
	accentContrast: string;
	shape: XernerxShape;
	animate: XernerxAnimate;
	gradient: XernerxGradientProfile;
	gradientsEnabled: boolean;
	glow: XernerxGlow;
	textScale: number;
	uiGap: number;
	density: LayoutDensity;
	controlSize: ControlSize;
	pageWidth: number;
	uiZoom: number;
	preferences: Record<string, unknown>;
}

const DEFAULT_SERVER_THEME_PREFERENCES = {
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

/**
 * Pure RSC-safe server helper matching `ThemeProvider`.
 * Optionally pass a raw `Cookie` header or `await headers()` to hydrate persisted theme cookies during SSR.
 */
export function getServerTheme(cookieHeaderOrHeaders?: string | HeadersLike | null, options: ServerThemeOptions = {}): ServerThemeResult {
	const {
		cookiePrefix = 'xernerx_',
		defaultTheme = 'system',
		systemTheme = 'dark',
		defaultAccent = XERNERX_DEFAULT_ACCENT,
		defaultAccentSecondary = null,
		defaultShape = XERNERX_DEFAULT_SHAPE,
		defaultAnimate = XERNERX_DEFAULT_ANIMATE,
		defaultGradient = XERNERX_DEFAULT_GRADIENT,
		defaultGlow = XERNERX_DEFAULT_GLOW,
		defaultTextScale = 1,
		defaultUiGap = 1,
		defaultPageWidth = 90,
		defaultUiZoom = 100,
	} = options;

	const cookies = parseCookieHeader(getCookieHeader(cookieHeaderOrHeaders));
	const rawTheme = cookies[`${cookiePrefix}theme`];
	const theme: ThemeMode = rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'system' ? rawTheme : defaultTheme;
	const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme;

	const accent = cookies[`${cookiePrefix}accent`] || defaultAccent;
	const customAccentSecondary = cookies[`${cookiePrefix}accentSecondary`] ?? defaultAccentSecondary;
	const shape = parseXernerxShape(cookies[`${cookiePrefix}shape`]) ?? defaultShape;
	const animate = parseXernerxAnimate(cookies[`${cookiePrefix}animate`]) ?? defaultAnimate;
	const gradient = parseXernerxGradient(cookies[`${cookiePrefix}gradient`]) ?? defaultGradient;
	const glow = parseXernerxGlow(cookies[`${cookiePrefix}glow`]) ?? defaultGlow;
	const gradientsEnabled = gradient !== 'none';

	const parsedTextScale = Number(cookies[`${cookiePrefix}textScale`]);
	const textScale = normalizeRemScale(Number.isFinite(parsedTextScale) && parsedTextScale > 0 ? parsedTextScale : defaultTextScale, 0.625, 1.5);
	const parsedUiGap = Number(cookies[`${cookiePrefix}uiGap`]);
	const uiGap = normalizeRemScale(Number.isFinite(parsedUiGap) && parsedUiGap > 0 ? parsedUiGap : defaultUiGap, 0.5, 2);
	const density = getLayoutDensityFromGap(uiGap);
	const controlSize = getControlSizeFromDensity(density);
	const pageWidth = parsePageWidthPercent(cookies[`${cookiePrefix}pageWidth`] ?? defaultPageWidth);
	const parsedUiZoom = Number(cookies[`${cookiePrefix}uiZoom`]);
	const uiZoom = Number.isFinite(parsedUiZoom) && parsedUiZoom > 0 ? parsedUiZoom : defaultUiZoom;

	let preferences: Record<string, unknown> = { ...DEFAULT_SERVER_THEME_PREFERENCES };
	const rawPrefs = cookies[`${cookiePrefix}preferences`];
	if (rawPrefs) {
		try {
			const parsed = JSON.parse(rawPrefs);
			if (parsed && typeof parsed === 'object') {
				preferences = { ...DEFAULT_SERVER_THEME_PREFERENCES, ...(parsed as Record<string, unknown>) };
			}
		} catch {
			// Ignore malformed cookie JSON
		}
	}

	const tokens = computeAccentTokens(accent, resolvedTheme);
	const presetStops = gradient !== 'accent' && gradient !== 'none' ? XERNERX_GRADIENT_PRESETS[gradient] : null;
	const effectiveFrom = presetStops ? presetStops.from : accent;
	const effectiveTo = customAccentSecondary ?? (presetStops ? presetStops.to : tokens.accentSecondary ?? XERNERX_DEFAULT_ACCENT_SECONDARY);
	const accentGradient = gradientsEnabled ? `linear-gradient(135deg, ${effectiveFrom}, ${effectiveTo})` : accent;

	return {
		theme,
		resolvedTheme,
		accent,
		accentSecondary: effectiveTo,
		customAccentSecondary,
		accentGradient,
		accentReadable: tokens.accentReadable,
		accentContrast: tokens.accentContrast,
		shape,
		animate,
		gradient,
		gradientsEnabled,
		glow,
		textScale,
		uiGap,
		density,
		controlSize,
		pageWidth,
		uiZoom,
		preferences,
	};
}

// ---------------------------------------------------------------------------
// 2. CookieProvider
// ---------------------------------------------------------------------------

export interface ServerCookieOptions {
	categories?: CookieCategoriesConfig;
	consentVersion?: number | string;
	cookieName?: string;
}

export interface ServerCookieResult {
	cookies: Record<string, string>;
	categories: ResolvedCookieCategory[];
	preferences: CookiePreferences | null;
	getCookie: (name: string) => string | undefined;
}

/**
 * Pure RSC-safe server helper matching `CookieProvider`.
 * Pass a raw `Cookie` header string or `await headers()` from `next/headers`.
 */
export function getServerCookies(cookieHeaderOrHeaders?: string | HeadersLike | null, options: ServerCookieOptions = {}): ServerCookieResult {
	const { categories: categoriesConfig, consentVersion, cookieName = 'xernerx-cookie-consent' } = options;
	const cookies = parseCookieHeader(getCookieHeader(cookieHeaderOrHeaders));
	const categories = resolveCookieCategories(categoriesConfig);

	const minConsentTime = consentVersion ? (typeof consentVersion === 'number' ? consentVersion : new Date(consentVersion).getTime()) : 0;

	let preferences: CookiePreferences | null = null;
	const savedConsent = cookies[cookieName];
	if (savedConsent) {
		try {
			const parsed: CookiePreferences = JSON.parse(savedConsent);
			const agreedTime = parsed.agreedAt ? new Date(parsed.agreedAt).getTime() : 0;
			if (!(minConsentTime > 0 && agreedTime < minConsentTime)) {
				preferences = normalizePreferences(parsed, categories);
			}
		} catch {
			preferences = DEFAULT_COOKIE_PREFERENCES;
		}
	}

	return {
		cookies,
		categories,
		preferences,
		getCookie: (name: string) => cookies[name],
	};
}

/**
 * Pure RSC-safe helper to read a single decoded cookie by name.
 * Pass a raw `Cookie` header string or `await headers()` from `next/headers`.
 */
export function getServerCookie(cookieHeaderOrHeaders: string | HeadersLike | null | undefined, name: string): string | undefined {
	return parseCookieHeader(getCookieHeader(cookieHeaderOrHeaders))[name];
}

/**
 * Pure RSC-safe helper returning validated `CookiePreferences | null` for the active categories & consent version.
 * Pass a raw `Cookie` header string or `await headers()` from `next/headers`.
 */
export function getServerCookiePreferences(cookieHeaderOrHeaders?: string | HeadersLike | null, options: ServerCookieOptions = {}): CookiePreferences | null {
	return getServerCookies(cookieHeaderOrHeaders, options).preferences;
}

// ---------------------------------------------------------------------------
// 3. LocaleProvider
// ---------------------------------------------------------------------------

export interface ServerLocaleOptions {
	dictionary?: Record<string, unknown>;
	fallbackDictionary?: Record<string, unknown>;
	locale?: string;
	locales?: LocaleLanguage[];
}

export interface ServerLocaleResult {
	dictionary: Record<string, unknown>;
	currentLocale: string;
	locales: LocaleLanguage[];
	currentLanguage?: LocaleLanguage;
	t: (path: string, variables?: Record<string, string | number>) => string;
}

/**
 * Pure RSC-safe server helper matching `LocaleProvider`.
 */
export function getServerLocale(options: ServerLocaleOptions = {}): ServerLocaleResult {
	const { dictionary = {}, fallbackDictionary, locale = 'en-GB', locales = [] } = options;
	const currentLanguage = locales.find((language) => language.code === locale);
	return {
		dictionary,
		currentLocale: locale,
		locales,
		currentLanguage,
		t: createTranslator(dictionary, fallbackDictionary),
	};
}

// ---------------------------------------------------------------------------
// 4. EnvironmentProvider
// ---------------------------------------------------------------------------

export interface ServerEnvironmentOptions extends Partial<EnvironmentPreset> {
	/** Explicit hostname override (takes precedence over `headers`). */
	hostname?: string;
	/** Request headers (`x-forwarded-host` or `host`) from `next/headers` or `Request.headers`. */
	headers?: HeadersLike | null;
	/** Explicit stage override. */
	environment?: Environment;
	/** Custom environment detector for non-standard hostnames. */
	detectEnvironment?: (hostname: string) => Environment;
	/** Force local port-based URL routing regardless of hostname. */
	forceLocalRouting?: boolean;
}

export interface ServerEnvironmentResult {
	environment: Environment;
	environments: Environment[];
	isDev: boolean;
	isCanary: boolean;
	isPublic: boolean;
	isEnvironment: (stage: Environment) => boolean;
	isLocal: boolean;
	hostname: string;
	getEnvUrl: (baseUrl: string) => string;
}

/**
 * Pure RSC-safe server helper matching `EnvironmentProvider`.
 */
export function getServerEnvironment(options: ServerEnvironmentOptions = {}): ServerEnvironmentResult {
	const {
		hostname: explicitHostname,
		headers,
		environment: controlledEnvironment,
		domain: configuredDomain,
		domainAliases = [],
		stages: configuredStages,
		publicStage: configuredPublicStage = 'public',
		devStage: configuredDevStage = 'dev',
		localPorts,
		defaultLocalPort = 3000,
		subdomainEnvironments = true,
		detectEnvironment,
		forceLocalRouting,
	} = options;

	const publicStage = normalizeStage(configuredPublicStage) || 'public';
	const devStage = normalizeStage(configuredDevStage) || 'dev';
	const rawStages = configuredStages && configuredStages.length > 0 ? configuredStages : [...DEFAULT_ENVIRONMENTS];
	const environments = Array.from(new Set(rawStages.map(normalizeStage).filter(Boolean)));

	const rawHost = explicitHostname ?? headers?.get('x-forwarded-host') ?? headers?.get('host') ?? '';
	const hostname = stripHostPort(rawHost);

	const resolved = controlledEnvironment
		? normalizeStage(controlledEnvironment)
		: hostname
			? detectEnvironment
				? normalizeStage(detectEnvironment(hostname))
				: defaultDetectEnvironment(hostname, environments, devStage, publicStage)
			: readProcessEnvironment(environments, devStage, publicStage);

	const environment = resolved || publicStage;

	return {
		environment,
		environments,
		isDev: environment === devStage,
		isCanary: environment === 'canary',
		isPublic: environment === publicStage,
		isEnvironment: (stage: Environment) => environment === normalizeStage(stage),
		isLocal: isIpOrLocalhost(hostname),
		hostname,
		getEnvUrl: (baseUrl: string) =>
			rewriteEnvUrl(baseUrl, {
				environment,
				environments,
				publicStage,
				devStage,
				configuredDomain,
				domainAliases,
				localPorts,
				defaultLocalPort,
				subdomainEnvironments,
				forceLocalRouting,
				hostname,
			}),
	};
}

// ---------------------------------------------------------------------------
// 5. PlatformProvider
// ---------------------------------------------------------------------------

/**
 * Pure RSC-safe server helper matching `PlatformProvider`.
 * Pass a `User-Agent` string or `await headers()` from `next/headers`.
 */
export function getServerPlatform(userAgentOrHeaders?: string | HeadersLike | null): PlatformContextValue {
	if (!userAgentOrHeaders) return DEFAULT_PLATFORM;
	const userAgent = isHeadersLike(userAgentOrHeaders) ? userAgentOrHeaders.get('user-agent') : userAgentOrHeaders;
	const uaDataPlatform = isHeadersLike(userAgentOrHeaders) ? userAgentOrHeaders.get('sec-ch-ua-platform') : undefined;
	if (!userAgent && !uaDataPlatform) return DEFAULT_PLATFORM;
	return detectPlatformFromSignals({
		userAgent,
		uaDataPlatform,
		isElectron: (userAgent || '').toLowerCase().includes('electron'),
	});
}

// ---------------------------------------------------------------------------
// 6. ToastProvider
// ---------------------------------------------------------------------------

export interface ServerToastOptions {
	location?: ToastLocation;
}

export interface ServerToastResult {
	location: ToastLocation;
	toast: () => string;
	dismiss: () => void;
	remind: () => void;
	setLocation: () => void;
}

/**
 * Pure RSC-safe server helper matching `ToastProvider` (returns inert defaults during SSR).
 */
export function getServerToast(options: ServerToastOptions = {}): ServerToastResult {
	return {
		location: formatNormalizedLocation(options.location ?? 'right bottom'),
		toast: () => '',
		dismiss: () => {},
		remind: () => {},
		setLocation: () => {},
	};
}

// ---------------------------------------------------------------------------
// 7. SidebarProvider
// ---------------------------------------------------------------------------

export interface ServerSidebarOptions {
	defaultState?: 'open' | 'closed' | 'hidden';
	stateCookieName?: string;
	view?: string | null;
}

export interface ServerSidebarResult {
	state: 'open' | 'closed' | 'hidden';
	isResolved: boolean;
	isMobileOpen: boolean;
	view: string | null;
	navItems: never[];
	topSlot: null;
	bottomSlot: null;
	accountSlot: null;
	accountCards: Record<string, never>;
	toggle: () => void;
	setMobileOpen: () => void;
	hide: () => void;
	show: () => void;
	setNavItems: () => void;
	clearNavItems: () => void;
	setTopSlot: () => void;
	setBottomSlot: () => void;
	setAccountSlot: () => void;
	registerAccountCard: () => () => void;
	setView: () => void;
}

/**
 * Pure RSC-safe server helper matching `SidebarProvider`.
 * Optionally reads a persisted `'open' | 'closed' | 'hidden'` state cookie.
 */
export function getServerSidebar(cookieHeaderOrHeaders?: string | HeadersLike | null, options: ServerSidebarOptions = {}): ServerSidebarResult {
	const { defaultState = 'hidden', stateCookieName = 'xernerx_sidebar_state', view = null } = options;
	const rawState = parseCookieHeader(getCookieHeader(cookieHeaderOrHeaders))[stateCookieName];
	const state: 'open' | 'closed' | 'hidden' = rawState === 'open' || rawState === 'closed' || rawState === 'hidden' ? rawState : defaultState;

	return {
		state,
		isResolved: rawState === 'open' || rawState === 'closed' || rawState === 'hidden',
		isMobileOpen: false,
		view,
		navItems: [],
		topSlot: null,
		bottomSlot: null,
		accountSlot: null,
		accountCards: {},
		toggle: () => {},
		setMobileOpen: () => {},
		hide: () => {},
		show: () => {},
		setNavItems: () => {},
		clearNavItems: () => {},
		setTopSlot: () => {},
		setBottomSlot: () => {},
		setAccountSlot: () => {},
		registerAccountCard: () => () => {},
		setView: () => {},
	};
}

// ---------------------------------------------------------------------------
// 8. ShortcutsProvider
// ---------------------------------------------------------------------------

export interface ServerShortcutsOptions {
	altMirror?: boolean;
	customModifier?: 'alt' | 'ctrl' | 'any';
}

export interface ServerShortcutsResult {
	isHelpOpen: boolean;
	isSearchOpen: boolean;
	activeModifier: null;
	altMirror: boolean;
	customModifier: 'alt' | 'ctrl' | 'any';
	shortcuts: never[];
	setHelpOpen: () => void;
	setSearchOpen: () => void;
	setAltMirror: () => void;
	registerShortcut: () => () => void;
}

/**
 * Pure RSC-safe server helper matching `ShortcutsProvider` (returns inert defaults during SSR).
 */
export function getServerShortcuts(options: ServerShortcutsOptions = {}): ServerShortcutsResult {
	return {
		isHelpOpen: false,
		isSearchOpen: false,
		activeModifier: null,
		altMirror: options.altMirror ?? true,
		customModifier: options.customModifier ?? 'alt',
		shortcuts: [],
		setHelpOpen: () => {},
		setSearchOpen: () => {},
		setAltMirror: () => {},
		registerShortcut: () => () => {},
	};
}

// ---------------------------------------------------------------------------
// 9. LoadingProvider
// ---------------------------------------------------------------------------

export interface ServerLoadingResult {
	isLoading: boolean;
	message: undefined;
	activeLoaders: never[];
	setLoading: () => void;
	registerLoader: () => void;
	unregisterLoader: () => void;
}

/**
 * Pure RSC-safe server helper matching `LoadingProvider` (returns inert defaults during SSR).
 */
export function getServerLoading(): ServerLoadingResult {
	return {
		isLoading: false,
		message: undefined,
		activeLoaders: [],
		setLoading: () => {},
		registerLoader: () => {},
		unregisterLoader: () => {},
	};
}

// ---------------------------------------------------------------------------
// 10. RefreshProvider
// ---------------------------------------------------------------------------

export interface ServerRefreshResult {
	isRefreshing: boolean;
	activeCount: number;
	completedTasks: number;
	totalTasks: number;
	progress: number;
	tasks: never[];
	lastTasks: never[];
	beginRefresh: () => string;
	updateRefreshProgress: () => void;
	endRefresh: () => void;
	trackRefresh: <T>(work: Promise<T> | (() => Promise<T>)) => Promise<T>;
	registerRefreshHandler: () => () => void;
	triggerRefresh: () => Promise<void>;
}

/**
 * Pure RSC-safe server helper matching `RefreshProvider` (`trackRefresh` executes work directly during SSR).
 */
export function getServerRefresh(): ServerRefreshResult {
	return {
		isRefreshing: false,
		activeCount: 0,
		completedTasks: 0,
		totalTasks: 0,
		progress: 0,
		tasks: [],
		lastTasks: [],
		beginRefresh: () => '',
		updateRefreshProgress: () => {},
		endRefresh: () => {},
		trackRefresh: async <T>(work: Promise<T> | (() => Promise<T>)) => (typeof work === 'function' ? await work() : await work),
		registerRefreshHandler: () => () => {},
		triggerRefresh: async () => {},
	};
}

// ---------------------------------------------------------------------------
// 11. DirtyStateProvider
// ---------------------------------------------------------------------------

export interface ServerDirtyStateOptions {
	location?: ToastLocation;
}

export interface ServerDirtyStateResult {
	isDirty: boolean;
	dirtyCount: number;
	dirtyEntries: never[];
	isSaving: boolean;
	location: ToastLocation;
	setLocation: () => void;
	register: () => void;
	unregister: () => void;
	saveAll: () => Promise<void>;
	resetAll: () => void;
	triggerShake: () => void;
	guardNavigation: (proceed: () => void) => boolean;
}

/**
 * Pure RSC-safe server helper matching `DirtyStateProvider` (returns clean defaults during SSR).
 */
export function getServerDirtyState(options: ServerDirtyStateOptions = {}): ServerDirtyStateResult {
	return {
		isDirty: false,
		dirtyCount: 0,
		dirtyEntries: [],
		isSaving: false,
		location: formatNormalizedLocation(options.location ?? 'middle bottom'),
		setLocation: () => {},
		register: () => {},
		unregister: () => {},
		saveAll: async () => {},
		resetAll: () => {},
		triggerShake: () => {},
		guardNavigation: (proceed: () => void) => {
			proceed();
			return true;
		},
	};
}

// ---------------------------------------------------------------------------
// 12. ContextMenuProvider
// ---------------------------------------------------------------------------

export interface ServerContextMenuResult {
	isOpen: boolean;
	open: () => void;
	close: () => void;
	registerZone: () => () => void;
	registerPageItems: () => () => void;
}

/**
 * Pure RSC-safe server helper matching `ContextMenuProvider` (returns inert defaults during SSR).
 */
export function getServerContextMenu(): ServerContextMenuResult {
	return {
		isOpen: false,
		open: () => {},
		close: () => {},
		registerZone: () => () => {},
		registerPageItems: () => () => {},
	};
}
