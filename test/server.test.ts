/** @format */

import { describe, expect, it, vi } from 'vitest';
import {
	XERNERX_ENVIRONMENT_PRESET,
	getServerContextMenu,
	getServerCookie,
	getServerCookiePreferences,
	getServerCookies,
	getServerDirtyState,
	getServerEnvironment,
	getServerLoading,
	getServerLocale,
	getServerPlatform,
	getServerRefresh,
	getServerShortcuts,
	getServerSidebar,
	getServerTheme,
	getServerToast,
} from '../src/server';

describe('@xernerx/react-providers/server', () => {
	it('hydrates persisted theme cookies in getServerTheme()', () => {
		const headers = new Headers({
			cookie: 'xernerx_theme=light; xernerx_accent=%2310b981; xernerx_shape=bevel; xernerx_gradient=none; xernerx_uiGap=1.5; xernerx_pageWidth=80',
		});
		const theme = getServerTheme(headers);
		expect(theme.theme).toBe('light');
		expect(theme.resolvedTheme).toBe('light');
		expect(theme.accent).toBe('#10b981');
		expect(theme.shape).toBe('bevel');
		expect(theme.gradient).toBe('none');
		expect(theme.gradientsEnabled).toBe(false);
		expect(theme.uiGap).toBe(1.5);
		expect(theme.density).toBe('spacious');
		expect(theme.controlSize).toBe('lg');
		expect(theme.pageWidth).toBe(80);
	});

	it('parses cookies, opt-in categories, and consentVersion in getServerCookie*()', () => {
		const saved = encodeURIComponent(
			JSON.stringify({
				essential: true,
				functional: true,
				analytics: true,
				marketing: true,
				optional: true,
				agreedAt: '2026-06-01T12:00:00.000Z',
			})
		);
		const headers = new Headers({
			cookie: `theme=dark; xernerx-cookie-consent=${saved}`,
		});

		const result = getServerCookies(headers, {
			categories: { analytics: false, optional: true },
			consentVersion: '2026-01-01',
		});

		expect(result.getCookie('theme')).toBe('dark');
		expect(result.categories.map((c) => c.key)).toEqual(['essential', 'optional']);
		expect(result.preferences).toMatchObject({
			essential: true,
			functional: false,
			analytics: false,
			marketing: false,
			optional: true,
		});

		const stale = getServerCookies(`xernerx-cookie-consent=${saved}`, {
			consentVersion: '2026-12-01',
		});
		expect(stale.preferences).toBeNull();

		expect(getServerCookie(headers, 'theme')).toBe('dark');
		expect(getServerCookie('foo=hello%20world', 'foo')).toBe('hello world');
		expect(getServerCookie(null, 'theme')).toBeUndefined();
		expect(getServerCookiePreferences(headers, { categories: { analytics: false, optional: true } })).toMatchObject({
			essential: true,
			functional: false,
			analytics: false,
			marketing: false,
			optional: true,
		});
		expect(getServerCookiePreferences(`xernerx-cookie-consent=${saved}`, { consentVersion: '2026-12-01' })).toBeNull();
	});

	it('resolves nested keys, fallbacks, DEFAULT_UI_LOCALE, and interpolation in getServerLocale()', () => {
		const locale = getServerLocale({
			locale: 'nl-NL',
			locales: [
				{ code: 'en-GB', name: 'English' },
				{ code: 'nl-NL', name: 'Nederlands' },
			],
			dictionary: { greeting: { hi: 'Hoi {name}' } },
			fallbackDictionary: { greeting: { bye: 'Bye' } },
		});

		expect(locale.currentLocale).toBe('nl-NL');
		expect(locale.currentLanguage?.name).toBe('Nederlands');
		expect(locale.t('greeting.hi', { name: 'Alex' })).toBe('Hoi Alex');
		expect(locale.t('greeting.bye')).toBe('Bye');
		expect(locale.t('common.cancel')).toBe('Cancel');
		expect(locale.t('missing.path')).toBe('missing.path');
	});

	it('detects environment from headers and rewrites HTTP/WS URLs in getServerEnvironment()', () => {
		const stagingHeaders = new Headers({ 'x-forwarded-host': 'api.staging.xernerx.com:443' });
		const staging = getServerEnvironment({
			...XERNERX_ENVIRONMENT_PRESET,
			stages: ['dev', 'staging', 'canary', 'public'],
			headers: stagingHeaders,
		});

		expect(staging.hostname).toBe('api.staging.xernerx.com');
		expect(staging.environment).toBe('staging');
		expect(staging.isEnvironment('staging')).toBe(true);
		expect(staging.isLocal).toBe(false);
		expect(staging.getEnvUrl('https://api.xernerx.com/v1')).toBe('https://api.staging.xernerx.com/v1');

		const local = getServerEnvironment({
			...XERNERX_ENVIRONMENT_PRESET,
			headers: new Headers({ host: '[::1]:4173' }),
		});
		expect(local.hostname).toBe('[::1]');
		expect(local.isLocal).toBe(true);
		expect(local.isDev).toBe(true);
		expect(local.getEnvUrl('wss://api.xernerx.com/ws')).toBe('ws://[::1]:4001/ws');
	});

	it('detects desktop, mobile, tablet, and Electron signals in getServerPlatform()', () => {
		expect(getServerPlatform(null)).toEqual({ type: 'browser', platform: 'other', device: 'unknown' });
		expect(getServerPlatform(new Headers({ 'user-agent': 'Mozilla/5.0 (Windows NT 10.0)', 'sec-ch-ua-platform': '"Windows"' }))).toEqual({
			type: 'browser',
			platform: 'windows',
			device: 'desktop',
		});
		expect(getServerPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile')).toEqual({
			type: 'browser',
			platform: 'iphone',
			device: 'mobile',
		});
		expect(getServerPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X) Electron/34.0.0')).toEqual({
			type: 'application',
			platform: 'macos',
			device: 'desktop',
		});
	});

	it('provides inert SSR-safe defaults for Toast, Sidebar, Shortcuts, Loading, Refresh, DirtyState, and ContextMenu', async () => {
		const toast = getServerToast({ location: 'top left' });
		expect(toast.location).toBe('left top');
		expect(toast.toast()).toBe('');

		const sidebar = getServerSidebar('xernerx_sidebar_state=open', { view: 'overview' });
		expect(sidebar.state).toBe('open');
		expect(sidebar.isResolved).toBe(true);
		expect(sidebar.view).toBe('overview');

		const shortcuts = getServerShortcuts({ altMirror: false, customModifier: 'ctrl' });
		expect(shortcuts.altMirror).toBe(false);
		expect(shortcuts.customModifier).toBe('ctrl');
		expect(shortcuts.shortcuts).toEqual([]);

		const loading = getServerLoading();
		expect(loading.isLoading).toBe(false);
		expect(loading.activeLoaders).toEqual([]);

		const refresh = getServerRefresh();
		expect(refresh.isRefreshing).toBe(false);
		await expect(refresh.trackRefresh(async () => 'done')).resolves.toBe('done');

		const proceed = vi.fn();
		const dirty = getServerDirtyState({ location: 'bottom' });
		expect(dirty.location).toBe('middle bottom');
		expect(dirty.isDirty).toBe(false);
		expect(dirty.guardNavigation(proceed)).toBe(true);
		expect(proceed).toHaveBeenCalledTimes(1);

		const menu = getServerContextMenu();
		expect(menu.isOpen).toBe(false);
		expect(typeof menu.registerZone()).toBe('function');
	});
});
