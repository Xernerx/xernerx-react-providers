/** @format */

import tinycolor from 'tinycolor2';
import { XERNERX_ACCENT_PRESETS, XERNERX_DEFAULT_ACCENT, type XernerxAccentPresetName } from '@xernerx/styles';

export { XERNERX_ACCENT_PRESETS, XERNERX_DEFAULT_ACCENT, type XernerxAccentPresetName };

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type LayoutAlignment = 'system' | 'left' | 'right';
export type WindowControlsStyle = 'system' | 'windows' | 'macos' | 'xernerx' | 'capsule' | 'squircle' | 'minimal';
export type UIIconStyle = 'standard' | 'duotone' | 'bold' | 'precision';
export type SurfaceStyleType = 'default' | 'crystal' | 'holographic' | 'neon' | 'obsidian';
export type OverlaySkinType = 'default' | 'hud_tactical' | 'frosted_prism' | 'neon_arcade' | 'minimal_pill';

const LEGACY_PAGE_WIDTH_PERCENT: Record<string, number> = {
	compact: 75,
	default: 90,
	wide: 95,
	full: 100,
};

export function parsePageWidthPercent(raw: unknown): number {
	if (typeof raw === 'number' && Number.isFinite(raw)) {
		return Math.min(100, Math.max(60, Math.round(raw / 5) * 5));
	}
	if (typeof raw === 'string') {
		const trimmed = raw.trim().toLowerCase();
		if (trimmed in LEGACY_PAGE_WIDTH_PERCENT) {
			return LEGACY_PAGE_WIDTH_PERCENT[trimmed];
		}
		const num = parseInt(trimmed.replace('%', ''), 10);
		if (!isNaN(num)) {
			return Math.min(100, Math.max(60, Math.round(num / 5) * 5));
		}
	}
	return 90;
}

export function getSystemThemeMode(): ResolvedTheme {
	if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
	return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function computeAccentTokens(accent: string, resolvedTheme: ResolvedTheme): { accent: string; accentReadable: string; accentContrast: string } {
	const color = tinycolor(accent || XERNERX_DEFAULT_ACCENT);
	const hex = color.isValid() ? color.toHexString() : XERNERX_DEFAULT_ACCENT;
	const parsed = tinycolor(hex);
	const luminance = parsed.getLuminance();
	const accentContrast = luminance > 0.55 ? '#09090b' : '#fafafa';

	let accentReadable = hex;
	if (resolvedTheme === 'dark' && luminance < 0.08) {
		accentReadable = '#e4e4e7';
	} else if (resolvedTheme === 'light' && luminance > 0.82) {
		accentReadable = '#27272a';
	}

	return { accent: hex, accentReadable, accentContrast };
}

export function applySystemTheme(accent: string = XERNERX_DEFAULT_ACCENT): ResolvedTheme {
	const mode = getSystemThemeMode();
	if (typeof document === 'undefined') return mode;
	const root = document.documentElement;
	if (mode === 'dark') {
		root.classList.add('dark');
	} else {
		root.classList.remove('dark');
	}
	const tokens = computeAccentTokens(accent, mode);
	root.style.setProperty('--accent', tokens.accent);
	root.style.setProperty('--accent-readable', tokens.accentReadable);
	root.style.setProperty('--accent-contrast', tokens.accentContrast);
	return mode;
}

/**
 * Inline script string to sync Light/Dark mode with OS/device preference before first paint.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var mq=window.matchMedia('(prefers-color-scheme: light)');var sync=function(){var r=document.documentElement;if(mq.matches)r.classList.remove('dark');else r.classList.add('dark');r.style.setProperty('--accent','${XERNERX_DEFAULT_ACCENT}');r.style.setProperty('--accent-readable','${XERNERX_DEFAULT_ACCENT}');r.style.setProperty('--accent-contrast','#fafafa');};sync();if(mq.addEventListener)mq.addEventListener('change',sync);else if(mq.addListener)mq.addListener(sync);}catch(e){document.documentElement.classList.add('dark');}})();`;
