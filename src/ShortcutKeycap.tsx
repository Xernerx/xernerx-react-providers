/** @format */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import React from 'react';
import { useSafePlatform } from './PlatformProvider';
import { useSafeShortcuts, type ActiveShortcutModifier, type ShortcutScope } from './ShortcutsProvider';
import { useSafeTheme } from './ThemeProvider';

function formatCompactKeyToken(token: string, isMac: boolean): string {
	const clean = token.trim();
	const lower = clean.toLowerCase();
	if (lower === 'shift') return isMac ? '⇧' : '⇧';
	if (lower === 'enter' || lower === 'return') return '↵';
	if (lower === 'escape' || lower === 'esc') return 'Esc';
	if (lower === 'arrowup' || lower === 'up') return '↑';
	if (lower === 'arrowdown' || lower === 'down') return '↓';
	if (lower === 'arrowleft' || lower === 'left') return '←';
	if (lower === 'arrowright' || lower === 'right') return '→';
	if (lower === 'space') return '␣';
	return clean.length === 1 ? clean.toUpperCase() : clean;
}

/**
 * Returns the compact keycap label (e.g. `'B'`, `'K'`, `'A'`, `'/'`, `'⇧C'`) when `activeModifier`
 * matches the given shortcut combo (including universal `Ctrl` -> `Alt` mirroring when `altMirror` is enabled),
 * or `null` when the keycap should stay hidden.
 */
export function getShortcutKeycapLabel(
	combo: string | undefined,
	activeModifier: ActiveShortcutModifier,
	options?: {
		scope?: ShortcutScope;
		altMirror?: boolean;
		isMac?: boolean;
	}
): string | null {
	if (!combo || !activeModifier) return null;

	const parts = combo
		.split('+')
		.map((part) => part.trim())
		.filter(Boolean);
	if (parts.length === 0) return null;

	let hasCtrl = false;
	let hasAlt = false;
	let hasShift = false;
	const rest: string[] = [];

	for (const part of parts) {
		const lower = part.toLowerCase();
		if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta' || lower === 'mod') {
			hasCtrl = true;
		} else if (lower === 'alt' || lower === 'option') {
			hasAlt = true;
		} else if (lower === 'shift') {
			hasShift = true;
		} else {
			rest.push(part);
		}
	}

	const scope: ShortcutScope = options?.scope ?? (hasCtrl ? 'universal' : 'custom');
	const altMirror = options?.altMirror ?? true;
	const isMac = options?.isMac ?? false;

	// Bare key under custom scope defaults to Alt
	if (!hasCtrl && !hasAlt && scope === 'custom') {
		hasAlt = true;
	}

	const matchesCtrl = activeModifier === 'ctrl' && hasCtrl && !hasAlt;
	const matchesAltDirect = activeModifier === 'alt' && hasAlt && !hasCtrl;
	const matchesAltMirror = activeModifier === 'alt' && altMirror && scope === 'universal' && hasCtrl && !hasAlt;

	if (!matchesCtrl && !matchesAltDirect && !matchesAltMirror) return null;

	const formattedRest = rest.map((token) => formatCompactKeyToken(token, isMac)).join('');
	if (!formattedRest) return null;
	return hasShift ? `${formatCompactKeyToken('shift', isMac)}${formattedRest}` : formattedRest;
}

/**
 * Returns the compact keycap label to reveal on a button or control while the user holds `Ctrl` or `Alt`.
 */
export function useShortcutKeycap(shortcut?: string, scope?: ShortcutScope): string | null {
	const shortcuts = useSafeShortcuts();
	const { preferences } = useSafeTheme();
	const { platform } = useSafePlatform();

	if (!shortcut || !shortcuts || !preferences.showShortcutHints) return null;

	return getShortcutKeycapLabel(shortcut, shortcuts.activeModifier, {
		scope,
		altMirror: shortcuts.altMirror,
		isMac: platform === 'macos',
	});
}

export interface ShortcutKeycapProps {
	/** Shortcut combo (e.g. `'Ctrl + B'`, `'Alt + A'`, `'Ctrl + /'`, or bare `'a'`) */
	shortcut?: string;
	/** Explicit shortcut scope (`'universal'` auto-mirrors `Ctrl` to `Alt` when `altMirror` is enabled) */
	scope?: ShortcutScope;
	/** Explicit label override (bypass combo parsing, still gated on `activeModifier`) */
	label?: string;
	/** `'inline'` (default — smoothly expands the host element horizontally) or `'corner'` (floating bottom-right badge) */
	placement?: 'inline' | 'corner';
	className?: string;
}

/**
 * Keycap badge that reveals directly inside buttons and controls when the user holds `Ctrl` or `Alt`.
 * Defaults to `'inline'` so the host button/control smoothly expands horizontally rather than overlapping its corners.
 */
export function ShortcutKeycap({ shortcut, scope, label, placement = 'inline', className = '' }: ShortcutKeycapProps) {
	const resolvedLabel = useShortcutKeycap(shortcut, scope);
	const display = resolvedLabel ? (label ?? resolvedLabel) : null;

	if (placement === 'corner') {
		if (!display) return null;
		return (
			<kbd
				data-xrx-shortcut-keycap=""
				className={`pointer-events-none absolute -bottom-1 -right-1 z-20 inline-flex h-[0.9375rem] min-w-[0.9375rem] items-center justify-center rounded border border-(--accent)/45 bg-(--background) px-1 font-mono text-[0.5625rem] font-semibold leading-none text-(--accent) shadow-2xs ${className}`.trim()}>
				{display}
			</kbd>
		);
	}

	return (
		<AnimatePresence initial={false}>
			{display && (
				<motion.span
					key="xrx-keycap"
					initial={{ width: 0, opacity: 0, marginLeft: 0 }}
					animate={{ width: 'auto', opacity: 1, marginLeft: '0.375rem' }}
					exit={{ width: 0, opacity: 0, marginLeft: 0 }}
					transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
					className="pointer-events-none inline-flex shrink-0 items-center overflow-hidden">
					<kbd
						data-xrx-shortcut-keycap=""
						className={`inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-md border border-(--accent)/45 bg-(--background)/90 px-1 font-mono text-[0.625rem] font-semibold leading-none text-(--accent) shadow-2xs ${className}`.trim()}>
						{display}
					</kbd>
				</motion.span>
			)}
		</AnimatePresence>
	);
}
