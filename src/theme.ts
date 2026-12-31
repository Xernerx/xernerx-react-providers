/** @format */

import tinycolor from 'tinycolor2';
import {
	THEME_INIT_SCRIPT,
	XERNERX_ACCENT_PRESETS,
	XERNERX_ANIMATIONS,
	XERNERX_DEFAULT_ACCENT,
	XERNERX_DEFAULT_ACCENT_SECONDARY,
	XERNERX_DEFAULT_ANIMATE,
	XERNERX_DEFAULT_GLOW,
	XERNERX_DEFAULT_GRADIENT,
	XERNERX_DEFAULT_SHAPE,
	XERNERX_GLOWS,
	XERNERX_GRADIENT_PRESETS,
	XERNERX_SHAPES,
	XERNERX_THEME_INIT_SCRIPT,
	type XernerxAccentPresetName,
	type XernerxAnimate,
	type XernerxGlow,
	type XernerxGradientPresetName,
	type XernerxShape,
} from '@xernerx/styles';

export {
	THEME_INIT_SCRIPT,
	XERNERX_ACCENT_PRESETS,
	XERNERX_ANIMATIONS,
	XERNERX_DEFAULT_ACCENT,
	XERNERX_DEFAULT_ACCENT_SECONDARY,
	XERNERX_DEFAULT_ANIMATE,
	XERNERX_DEFAULT_GLOW,
	XERNERX_DEFAULT_GRADIENT,
	XERNERX_DEFAULT_SHAPE,
	XERNERX_GLOWS,
	XERNERX_GRADIENT_PRESETS,
	XERNERX_SHAPES,
	XERNERX_THEME_INIT_SCRIPT,
	type XernerxAccentPresetName,
	type XernerxAnimate,
	type XernerxGlow,
	type XernerxGradientPresetName,
	type XernerxShape,
};

export type XernerxGradientProfile = 'accent' | 'none' | XernerxGradientPresetName;

const VALID_SHAPES: ReadonlySet<string> = new Set(XERNERX_SHAPES);
const VALID_ANIMATES: ReadonlySet<string> = new Set(XERNERX_ANIMATIONS);
const VALID_GLOWS: ReadonlySet<string> = new Set(XERNERX_GLOWS);

export function parseXernerxShape(value: string | null | undefined): XernerxShape | null {
	if (!value) return null;
	const clean = value.trim().toLowerCase().replace(/^["']|["']$/g, '');
	return VALID_SHAPES.has(clean) ? (clean as XernerxShape) : null;
}

export function parseXernerxAnimate(value: string | null | undefined): XernerxAnimate | null {
	if (!value) return null;
	const clean = value.trim().toLowerCase().replace(/^["']|["']$/g, '');
	return VALID_ANIMATES.has(clean) ? (clean as XernerxAnimate) : null;
}

export function parseXernerxGlow(value: string | null | undefined): XernerxGlow | null {
	if (!value) return null;
	const clean = value.trim().toLowerCase().replace(/^["']|["']$/g, '');
	if (clean === 'on' || clean === 'true') return 'static';
	if (clean === 'off' || clean === 'false') return 'none';
	return VALID_GLOWS.has(clean) ? (clean as XernerxGlow) : null;
}

export function parseXernerxGradient(value: string | null | undefined): XernerxGradientProfile | null {
	if (!value) return null;
	const clean = value.trim().toLowerCase().replace(/^["']|["']$/g, '');
	if (clean === 'accent' || clean === 'auto' || clean === 'default') return 'accent';
	if (clean === 'none' || clean === 'off' || clean === 'false') return 'none';
	if (clean in XERNERX_GRADIENT_PRESETS) return clean as XernerxGradientPresetName;
	return null;
}

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type LayoutDensity = 'compact' | 'standard' | 'spacious';
export type ControlSize = 'sm' | 'md' | 'lg';
export type LayoutAlignment = 'system' | 'left' | 'right';

export const XERNERX_DENSITY_GAPS: Record<LayoutDensity, number> = {
	compact: 0.625,
	standard: 1,
	spacious: 1.5,
};

export const XERNERX_TEXT_SCALES: Record<ControlSize, number> = {
	sm: 0.75,
	md: 1,
	lg: 1.25,
};

export const XERNERX_DENSITY_CONTROL_SIZES: Record<LayoutDensity, ControlSize> = {
	compact: 'sm',
	standard: 'md',
	spacious: 'lg',
};

export function normalizeRemScale(value: number, min: number, max: number): number {
	const inRem = value > 4 ? value / 16 : value;
	const clamped = Math.min(max, Math.max(min, inRem));
	return Number(clamped.toFixed(4));
}

export function getLayoutDensityFromGap(gap: number): LayoutDensity {
	const gapRem = gap > 4 ? gap / 16 : gap;
	if (gapRem <= 0.75) return 'compact';
	if (gapRem >= 1.25) return 'spacious';
	return 'standard';
}

export function getControlSizeFromDensity(density: LayoutDensity): ControlSize {
	return XERNERX_DENSITY_CONTROL_SIZES[density];
}
export type WindowControlsStyle = 'system' | 'windows' | 'macos' | 'circle' | 'capsule' | 'squircle' | 'minimal' | 'chamfer' | 'led' | 'tab' | 'keycap' | 'slanted' | 'hex' | 'cli' | 'notch' | 'inline' | 'chip' | 'endcap' | 'corner-notch' | 'split';
export type UIIconStyle = 'standard' | 'duotone' | 'bold' | 'precision';
export type SurfaceStyleType = 'default' | 'crystal' | 'holographic' | 'neon' | 'obsidian';
export type OverlaySkinType = 'default' | 'hud_tactical' | 'frosted_prism' | 'neon_arcade';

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

function clamp01(v: number): number {
	return Math.min(1, Math.max(0, v));
}

function wrapHue(h: number): number {
	const mod = h % 360;
	return mod < 0 ? mod + 360 : mod;
}

function srgbToLinear(c: number): number {
	const n = clamp01(c);
	return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
	const n = clamp01(c);
	return n <= 0.0031308 ? 12.92 * n : 1.055 * Math.pow(n, 1 / 2.4) - 0.055;
}

function rgbToOklch(r255: number, g255: number, b255: number): { l: number; c: number; h: number } {
	const r = srgbToLinear(r255 / 255);
	const g = srgbToLinear(g255 / 255);
	const b = srgbToLinear(b255 / 255);

	const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
	const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
	const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

	const l_ = Math.cbrt(l);
	const m_ = Math.cbrt(m);
	const s_ = Math.cbrt(s);

	const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
	const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
	const bLab = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

	const C = Math.sqrt(a * a + bLab * bLab);
	const H = C < 0.0001 ? 0 : wrapHue((Math.atan2(bLab, a) * 180) / Math.PI);
	return { l: clamp01(L), c: Math.max(0, C), h: H };
}

function oklabToLinearRgb(L: number, a: number, b: number): [number, number, number] {
	const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
	const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
	const s_ = L - 0.0894841775 * a - 1.291485548 * b;
	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
}

function oklchToHex(l: number, c: number, h: number): string {
	const L = clamp01(l);
	const targetC = Math.max(0, c);
	const rad = (wrapHue(h) * Math.PI) / 180;
	const cosH = Math.cos(rad);
	const sinH = Math.sin(rad);
	const inGamut = (rgb: [number, number, number]) => rgb[0] >= -0.0005 && rgb[0] <= 1.0005 && rgb[1] >= -0.0005 && rgb[1] <= 1.0005 && rgb[2] >= -0.0005 && rgb[2] <= 1.0005;

	let mappedC = targetC;
	let lin = oklabToLinearRgb(L, mappedC * cosH, mappedC * sinH);
	if (!inGamut(lin)) {
		let lo = 0;
		let hi = targetC;
		for (let i = 0; i < 16; i++) {
			const mid = (lo + hi) * 0.5;
			const trial = oklabToLinearRgb(L, mid * cosH, mid * sinH);
			if (inGamut(trial)) {
				lo = mid;
				lin = trial;
			} else {
				hi = mid;
			}
		}
		mappedC = lo;
		lin = oklabToLinearRgb(L, mappedC * cosH, mappedC * sinH);
	}

	const toByte = (v: number) => Math.round(clamp01(linearToSrgb(v)) * 255).toString(16).padStart(2, '0');
	return `#${toByte(lin[0])}${toByte(lin[1])}${toByte(lin[2])}`;
}

export function computeSecondaryAccent(accent: string, resolvedTheme: ResolvedTheme = 'dark'): string {
	const parsed = tinycolor(accent || XERNERX_DEFAULT_ACCENT);
	if (!parsed.isValid()) return XERNERX_DEFAULT_ACCENT_SECONDARY;
	const hex = parsed.toHexString().toLowerCase();
	if (hex === XERNERX_DEFAULT_ACCENT.toLowerCase()) return XERNERX_DEFAULT_ACCENT_SECONDARY;

	const rgb = parsed.toRgb();
	const base = rgbToOklch(rgb.r, rgb.g, rgb.b);

	// Intentionally neutral/grey accent: shift lightness decisively without injecting random hue
	if (base.c < 0.025) {
		const nextL = base.l > 0.55 ? Math.max(0.28, base.l - 0.24) : Math.min(0.84, base.l + 0.26);
		return oklchToHex(nextL, base.c, base.h);
	}

	// Vivid OKLCH fallback: +28° hue shift, guaranteed >= 0.14 ΔL, and minimum chroma floor
	const shiftedHue = wrapHue(base.h + 28);
	const isLight = base.l > 0.62;
	const minL = resolvedTheme === 'dark' ? 0.44 : 0.36;
	const maxL = resolvedTheme === 'light' ? 0.78 : 0.84;
	const targetL = isLight ? Math.max(minL, base.l - 0.14) : Math.min(maxL, base.l + 0.14);
	const targetC = Math.max(0.14, Math.min(0.27, isLight ? base.c * 1.1 : base.c * 1.04));

	return oklchToHex(targetL, targetC, shiftedHue);
}

export function computeAccentTokens(
	accent: string,
	resolvedTheme: ResolvedTheme,
	explicitSecondary?: string | null
): {
	accent: string;
	accentSecondary: string;
	accentGradient: string;
	accentGradientSoft: string;
	accentReadable: string;
	accentContrast: string;
} {
	const color = tinycolor(accent || XERNERX_DEFAULT_ACCENT);
	const hex = color.isValid() ? color.toHexString() : XERNERX_DEFAULT_ACCENT;
	const parsed = tinycolor(hex);
	const luminance = parsed.getLuminance();
	const accentContrast = luminance > 0.55 ? '#09090b' : '#fafafa';

	const secParsed = explicitSecondary ? tinycolor(explicitSecondary) : null;
	const accentSecondary = secParsed && secParsed.isValid() ? secParsed.toHexString() : computeSecondaryAccent(hex, resolvedTheme);
	const accentGradient = `linear-gradient(135deg, ${hex} 0%, ${accentSecondary} 100%)`;
	const accentGradientSoft = `linear-gradient(135deg, color-mix(in srgb, ${hex} 16%, transparent) 0%, color-mix(in srgb, ${accentSecondary} 16%, transparent) 100%)`;

	let accentReadable = hex;
	if (resolvedTheme === 'dark' && luminance < 0.08) {
		accentReadable = '#e4e4e7';
	} else if (resolvedTheme === 'light' && luminance > 0.82) {
		accentReadable = '#27272a';
	}

	return { accent: hex, accentSecondary, accentGradient, accentGradientSoft, accentReadable, accentContrast };
}

export function readRootCssVar(name: string): string | null {
	if (typeof document === 'undefined' || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
		return null;
	}
	const value = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	return value || null;
}

export function resolveCssColor(value: string | null): string | null {
	if (!value || value.includes('from ')) return null;
	const parsed = tinycolor(value);
	return parsed.isValid() ? parsed.toHexString() : null;
}

export function applySystemTheme(accent?: string, accentSecondary?: string | null): ResolvedTheme {
	const mode = getSystemThemeMode();
	if (typeof document === 'undefined') return mode;
	const root = document.documentElement;
	if (mode === 'dark') {
		root.classList.add('dark');
	} else {
		root.classList.remove('dark');
	}
	root.style.colorScheme = mode;

	const hasExplicitAccent = accent !== undefined;
	const effectiveAccent = accent ?? resolveCssColor(readRootCssVar('--accent')) ?? XERNERX_DEFAULT_ACCENT;
	const tokens = computeAccentTokens(effectiveAccent, mode, accentSecondary);

	if (hasExplicitAccent) {
		root.style.setProperty('--accent', tokens.accent);
		root.style.setProperty('--accent-secondary', tokens.accentSecondary);
		root.style.setProperty('--accent-gradient', tokens.accentGradient);
		root.style.setProperty('--accent-gradient-soft', tokens.accentGradientSoft);
	}

	root.style.setProperty('--accent-contrast', tokens.accentContrast);
	if (tokens.accentReadable !== tokens.accent) {
		root.style.setProperty('--accent-readable', tokens.accentReadable);
		root.setAttribute('data-accent-readable', 'true');
	} else {
		root.style.removeProperty('--accent-readable');
		root.removeAttribute('data-accent-readable');
	}

	return mode;
}
