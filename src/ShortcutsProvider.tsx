/** @format */

'use client';

import { Copy, HelpCircle, Rainbow, Save, Search, SidebarIcon } from 'lucide-react';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeLocale } from './LocaleProvider';
import { useSafePlatform } from './PlatformProvider';
import { useSafeSidebar } from './SidebarProvider';
import { useSafeTheme } from './ThemeProvider';
import { useSafeToast } from './ToastProvider';
import { ShortcutHelpModal, type ResolvedShortcutItem, type ShortcutItem, type ShortcutScope } from './ShortcutHelpModal';

export type { ResolvedShortcutItem, ShortcutItem, ShortcutScope };
export { ShortcutHelpModal };

export type ShortcutCustomModifier = 'alt' | 'ctrl' | 'any';
export type ActiveShortcutModifier = 'ctrl' | 'alt' | null;

export interface ShortcutsContextValue {
	isHelpOpen: boolean;
	setHelpOpen: (open: boolean) => void;
	isSearchOpen: boolean;
	setSearchOpen: (open: boolean) => void;
	/** Currently held shortcut modifier (`'ctrl' | 'alt' | null`) for popping up inline keycap hints on buttons/controls */
	activeModifier: ActiveShortcutModifier;
	/** Whether universal `Ctrl + ...` shortcuts automatically mirror onto `Alt + ...` */
	altMirror: boolean;
	setAltMirror: (enabled: boolean) => void;
	/** Whether Rainbow Mode (`r + a + i + n + b + o + w`) is currently active */
	isRainbowMode: boolean;
	toggleRainbowMode: () => void;
	/** Default modifier prefix applied to bare custom shortcut keys (`'alt'` by default) */
	customModifier: ShortcutCustomModifier;
	shortcuts: ResolvedShortcutItem[];
	registerShortcut: (shortcut: ShortcutItem) => () => void;
}

const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

interface ParsedCombo {
	ctrl: boolean;
	alt: boolean;
	shift: boolean;
	key: string;
}

function normalizeModifierToken(token: string): 'Ctrl' | 'Alt' | 'Shift' | null {
	const lower = token.trim().toLowerCase();
	if (lower === 'ctrl' || lower === 'control' || lower === 'cmd' || lower === 'meta' || lower === 'mod') return 'Ctrl';
	if (lower === 'alt' || lower === 'option') return 'Alt';
	if (lower === 'shift') return 'Shift';
	return null;
}

export function normalizeShortcutKey(rawKey: string, scope: ShortcutScope = 'custom', customModifier: ShortcutCustomModifier = 'alt'): string {
	const parts = rawKey
		.split('+')
		.map((part) => part.trim())
		.filter(Boolean);

	let hasCtrl = false;
	let hasAlt = false;
	let hasShift = false;
	let mainKey = '';

	for (const part of parts) {
		const mod = normalizeModifierToken(part);
		if (mod === 'Ctrl') hasCtrl = true;
		else if (mod === 'Alt') hasAlt = true;
		else if (mod === 'Shift') hasShift = true;
		else mainKey = part.length === 1 ? part.toUpperCase() : part;
	}

	if (!hasCtrl && !hasAlt && !hasShift && scope === 'custom' && customModifier !== 'any' && mainKey) {
		if (customModifier === 'alt') hasAlt = true;
		else if (customModifier === 'ctrl') hasCtrl = true;
	}

	const ordered: string[] = [];
	if (hasCtrl) ordered.push('Ctrl');
	if (hasAlt) ordered.push('Alt');
	if (hasShift) ordered.push('Shift');
	if (mainKey) ordered.push(mainKey);
	return ordered.join(' + ');
}

export function deriveAltMirrorKey(combo: string): string | undefined {
	const parsed = parseCombo(combo);
	if (!parsed || !parsed.ctrl || parsed.alt) return undefined;
	const parts: string[] = ['Alt'];
	if (parsed.shift) parts.push('Shift');
	parts.push(parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key);
	return parts.join(' + ');
}

function parseCombo(combo: string): ParsedCombo | null {
	const parts = combo
		.split('+')
		.map((part) => part.trim())
		.filter(Boolean);
	if (parts.length === 0) return null;

	let ctrl = false;
	let alt = false;
	let shift = false;
	let key = '';

	for (const part of parts) {
		const mod = normalizeModifierToken(part);
		if (mod === 'Ctrl') ctrl = true;
		else if (mod === 'Alt') alt = true;
		else if (mod === 'Shift') shift = true;
		else key = part.toLowerCase();
	}

	if (!key) return null;
	return { ctrl, alt, shift, key };
}

function codeMatchesKey(code: string | undefined, targetKey: string): boolean {
	if (!code) return false;
	if (targetKey.length === 1 && targetKey >= 'a' && targetKey <= 'z') {
		return code === `Key${targetKey.toUpperCase()}`;
	}
	if (targetKey.length === 1 && targetKey >= '0' && targetKey <= '9') {
		return code === `Digit${targetKey}`;
	}
	if (targetKey === '/') return code === 'Slash';
	if (targetKey === 'enter') return code === 'Enter' || code === 'NumpadEnter';
	if (targetKey === 'escape' || targetKey === 'esc') return code === 'Escape';
	if (targetKey === 'space') return code === 'Space';
	if (targetKey === 'arrowup' || targetKey === 'up') return code === 'ArrowUp';
	if (targetKey === 'arrowdown' || targetKey === 'down') return code === 'ArrowDown';
	if (targetKey === 'arrowleft' || targetKey === 'left') return code === 'ArrowLeft';
	if (targetKey === 'arrowright' || targetKey === 'right') return code === 'ArrowRight';
	return code.toLowerCase() === targetKey;
}

function matchesKeyboardEvent(e: KeyboardEvent, combo: ParsedCombo): boolean {
	const hasCtrlOrMeta = e.ctrlKey || e.metaKey;
	if (combo.ctrl !== hasCtrlOrMeta) return false;
	if (combo.alt !== e.altKey) return false;
	if (combo.shift !== e.shiftKey) return false;

	const eventKey = (e.key || '').toLowerCase();
	if (eventKey === combo.key) return true;
	if (combo.key === 'esc' && eventKey === 'escape') return true;
	if (combo.key === 'space' && (eventKey === ' ' || eventKey === 'spacebar')) return true;
	// On macOS, Option (Alt) + letter produces diacritics in e.key (e.g. 'å'); match physical e.code reliably
	if (combo.alt && codeMatchesKey(e.code, combo.key)) return true;
	return false;
}

function isEditableElement(target: EventTarget | null): boolean {
	if (!target || !(target instanceof HTMLElement)) return false;
	const tag = target.tagName;
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export const RAINBOW_KEY_COLORS: string[] = [
	'#ef4444', // R - Red
	'#f97316', // A - Orange
	'#eab308', // I - Yellow
	'#22c55e', // N - Green
	'#3b82f6', // B - Blue
	'#6366f1', // O - Indigo
	'#a855f7', // W - Violet
];

const SEQUENCE_TIMEOUT_MS = 1600;

export const BASE_UNIVERSAL_SHORTCUTS: ShortcutItem[] = [
	{ key: 'Ctrl + /', description: 'common.shortcuts.items.toggleHelp', icon: HelpCircle, scope: 'universal', allowInInput: true },
	{ key: 'Ctrl + K', description: 'common.shortcuts.items.searchOrPalette', icon: Search, scope: 'universal', allowInInput: true },
	{ key: 'Ctrl + B', description: 'common.shortcuts.items.toggleSidebar', icon: SidebarIcon, scope: 'universal' },
	{ key: 'Ctrl + S', aliases: ['Ctrl + Enter'], description: 'common.shortcuts.items.saveChanges', icon: Save, scope: 'universal', allowInInput: true },
	{ key: 'Ctrl + Shift + C', description: 'common.shortcuts.items.copyUrl', icon: Copy, scope: 'universal' },
	{
		key: 'R + A + I + N + B + O + W',
		description: 'Toggle Rainbow Mode',
		icon: Rainbow,
		category: 'Easter Eggs',
		scope: 'universal',
		sequence: true,
		altMirror: false,
		keyColors: RAINBOW_KEY_COLORS,
	},
];

export interface ShortcutsProviderProps {
	/** Base universal shortcuts (`Ctrl + ...`). Override or extend for custom apps. */
	defaultShortcuts?: ShortcutItem[];
	/** Automatically mirror every universal `Ctrl + ...` shortcut onto `Alt + ...` so users can always use `Alt` (default `true`). */
	altMirror?: boolean;
	/** Show the pseudo-`Alt` mirror badges inside `ShortcutHelpModal` (default `true`). */
	showAltMirrorInHelp?: boolean;
	/** Delay in milliseconds before holding `Ctrl` or `Alt` reveals inline keycap badges on buttons/controls (default `180`). */
	modifierHintDelay?: number;
	/** Default modifier prefix automatically applied to bare keys in custom shortcuts (`'alt'` by default, or `'ctrl'` / `'any'`). */
	customModifier?: ShortcutCustomModifier;
	onCommandPalette?: () => void;
	onCopyUrl?: () => void;
	renderHelpModal?: boolean;
	children: React.ReactNode;
}

export function ShortcutsProvider({
	defaultShortcuts = BASE_UNIVERSAL_SHORTCUTS,
	altMirror: defaultAltMirror = true,
	showAltMirrorInHelp = true,
	modifierHintDelay = 180,
	customModifier = 'alt',
	onCommandPalette,
	onCopyUrl,
	renderHelpModal = true,
	children,
}: ShortcutsProviderProps) {
	const { t } = useSafeLocale();
	const { platform } = useSafePlatform();
	const sidebar = useSafeSidebar();
	const { preferences } = useSafeTheme();
	const { toast } = useSafeToast();

	const [isHelpOpen, setHelpOpen] = useState(false);
	const [isSearchOpen, setSearchOpen] = useState(false);
	const [isRainbowMode, setIsRainbowMode] = useState(false);
	const [altMirror, setAltMirror] = useState(defaultAltMirror);
	const [activeModifier, setActiveModifier] = useState<ActiveShortcutModifier>(null);
	const [customShortcuts, setCustomShortcuts] = useState<ShortcutItem[]>([]);
	const modifierTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const activeModifierRef = useRef<ActiveShortcutModifier>(null);
	const sequenceBufferRef = useRef<{ keys: string[]; lastTime: number }>({ keys: [], lastTime: 0 });
	activeModifierRef.current = activeModifier;

	const isRainbowModeRef = useRef(false);
	isRainbowModeRef.current = isRainbowMode;

	const toggleRainbowMode = useCallback(() => {
		const next = !isRainbowModeRef.current;
		isRainbowModeRef.current = next;
		setIsRainbowMode(next);
		if (typeof document !== 'undefined') {
			if (next) document.documentElement.setAttribute('data-rainbow', 'true');
			else document.documentElement.removeAttribute('data-rainbow');
		}
		toast({
			title: next ? 'Rainbow Mode enabled' : 'Rainbow Mode disabled',
			description: next ? 'Type r + a + i + n + b + o + w again to restore your theme.' : 'Restored your active accent palette.',
			type: next ? 'success' : 'info',
		});
	}, [toast]);

	useEffect(() => {
		setAltMirror(defaultAltMirror);
	}, [defaultAltMirror]);

	const registerShortcut = useCallback(
		(shortcut: ShortcutItem) => {
			const scope: ShortcutScope = shortcut.scope ?? 'custom';
			const normalizedKey = shortcut.sequence
				? shortcut.key
						.split('+')
						.map((p) => p.trim().toUpperCase())
						.filter(Boolean)
						.join(' + ')
				: normalizeShortcutKey(shortcut.key, scope, customModifier);
			const normalized: ShortcutItem = { ...shortcut, scope, key: normalizedKey };

			setCustomShortcuts((prev) => {
				const filtered = prev.filter((item) => item.key.toLowerCase() !== normalizedKey.toLowerCase());
				return [...filtered, normalized];
			});
			return () => {
				setCustomShortcuts((prev) => prev.filter((item) => item.key.toLowerCase() !== normalizedKey.toLowerCase()));
			};
		},
		[customModifier]
	);

	const builtInActions = useMemo<Record<string, () => void>>(
		() => ({
			'ctrl + /': () => setHelpOpen((prev) => !prev),
			'ctrl + k': () => {
				const searchInput = document.querySelector<HTMLInputElement>('[data-search-shortcut="k"]');
				if (searchInput) {
					searchInput.focus();
					searchInput.select();
				} else if (onCommandPalette) {
					onCommandPalette();
				} else {
					setSearchOpen(true);
				}
			},
			'ctrl + b': () => {
				sidebar?.toggle();
			},
			'ctrl + shift + c': () => {
				if (onCopyUrl) {
					onCopyUrl();
				} else if (typeof window !== 'undefined') {
					void navigator.clipboard?.writeText(window.location.href);
					toast({ title: t('common.shortcuts.copiedUrl'), type: 'success' });
				}
			},
			'r + a + i + n + b + o + w': () => toggleRainbowMode(),
		}),
		[onCommandPalette, onCopyUrl, sidebar, t, toast, toggleRainbowMode]
	);

	const shortcuts = useMemo<ResolvedShortcutItem[]>(() => {
		const map = new Map<string, ShortcutItem>();
		for (const item of defaultShortcuts) {
			const scope: ShortcutScope = item.scope ?? 'universal';
			const key = item.sequence
				? item.key
						.split('+')
						.map((p) => p.trim().toUpperCase())
						.filter(Boolean)
						.join(' + ')
				: normalizeShortcutKey(item.key, scope, customModifier);
			map.set(key.toLowerCase(), { ...item, scope, key });
		}
		for (const item of customShortcuts) {
			const scope: ShortcutScope = item.scope ?? 'custom';
			const key = item.sequence
				? item.key
						.split('+')
						.map((p) => p.trim().toUpperCase())
						.filter(Boolean)
						.join(' + ')
				: normalizeShortcutKey(item.key, scope, customModifier);
			map.set(key.toLowerCase(), { ...item, scope, key });
		}

		// Collect explicitly claimed keys so an explicit custom shortcut (e.g. Alt + K) cleanly wins over an auto-mirror
		const explicitKeys = new Set<string>();
		for (const item of map.values()) {
			explicitKeys.add(item.key.toLowerCase());
			for (const alias of item.aliases ?? []) {
				explicitKeys.add(normalizeShortcutKey(alias, item.scope ?? 'custom', customModifier).toLowerCase());
			}
		}

		return Array.from(map.values()).map((item) => {
			const scope: ShortcutScope = item.scope ?? 'custom';
			const category =
				item.category ??
				(scope === 'universal' ? t('common.shortcuts.category.universal') : t('common.shortcuts.category.custom'));
			const normalizedAliases = (item.aliases ?? []).map((a) => normalizeShortcutKey(a, scope, customModifier));
			const shouldMirror = (item.altMirror ?? altMirror) && scope === 'universal';
			const candidateMirror = shouldMirror ? deriveAltMirrorKey(item.key) : undefined;
			const altMirrorKey = candidateMirror && !explicitKeys.has(candidateMirror.toLowerCase()) ? candidateMirror : undefined;

			const allKeys = [item.key, ...normalizedAliases];
			if (altMirrorKey) allKeys.push(altMirrorKey);
			if (shouldMirror) {
				for (const alias of normalizedAliases) {
					const aliasMirror = deriveAltMirrorKey(alias);
					if (aliasMirror && !explicitKeys.has(aliasMirror.toLowerCase()) && !allKeys.includes(aliasMirror)) {
						allKeys.push(aliasMirror);
					}
				}
			}

			const defaultTrigger = item.onTrigger ?? item.action ?? builtInActions[item.key.toLowerCase()];

			return {
				...item,
				scope,
				category,
				allKeys,
				altMirrorKey,
				onTrigger: defaultTrigger,
			};
		});
	}, [altMirror, builtInActions, customModifier, customShortcuts, defaultShortcuts, t]);

	// Execute registered & built-in shortcuts
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.isComposing || e.keyCode === 229) return;
			const mod = e.ctrlKey || e.metaKey;

			// Support Ctrl/Alt + Shift + K -> Command Palette when provided
			if ((mod || (altMirror && e.altKey)) && e.shiftKey && (e.key.toLowerCase() === 'k' || codeMatchesKey(e.code, 'k')) && onCommandPalette) {
				e.preventDefault();
				onCommandPalette();
				return;
			}

			const inInput = isEditableElement(e.target);

			// First pass: match primary & explicit alias combos (highest priority)
			for (const item of shortcuts) {
				if (item.disabled || !item.onTrigger || item.sequence) continue;
				if (inInput && !item.allowInInput) continue;

				const explicitCombos = [item.key, ...(item.aliases ?? [])];
				for (const comboStr of explicitCombos) {
					const parsed = parseCombo(comboStr);
					if (parsed && matchesKeyboardEvent(e, parsed)) {
						if (item.key.toLowerCase() === 'ctrl + b' && !sidebar) continue;
						e.preventDefault();
						item.onTrigger(e);
						return;
					}
				}
			}

			// Sequential Easter-egg / chord shortcuts (e.g. r + a + i + n + b + o + w typed in succession)
			if (!inInput && !mod && !e.altKey && !e.repeat && e.key.length === 1) {
				const now = Date.now();
				const ch = e.key.toLowerCase();
				const buf = sequenceBufferRef.current;
				const nextKeys = now - buf.lastTime > SEQUENCE_TIMEOUT_MS ? [ch] : [...buf.keys, ch].slice(-16);
				buf.keys = nextKeys;
				buf.lastTime = now;

				for (const item of shortcuts) {
					if (item.disabled || !item.onTrigger || !item.sequence) continue;
					const tokens = item.key
						.split('+')
						.map((p) => p.trim().toLowerCase())
						.filter(Boolean);
					if (tokens.length === 0 || nextKeys.length < tokens.length) continue;
					const slice = nextKeys.slice(nextKeys.length - tokens.length);
					if (tokens.every((tok, idx) => slice[idx] === tok)) {
						buf.keys = [];
						buf.lastTime = 0;
						item.onTrigger(e);
						return;
					}
				}
			}

			// Second pass: match auto-derived pseudo-Alt mirrors for universal shortcuts
			if (altMirror) {
				for (const item of shortcuts) {
					if (item.disabled || !item.onTrigger) continue;
					if (inInput && !item.allowInInput) continue;
					if (!item.altMirrorKey) continue;

					const parsed = parseCombo(item.altMirrorKey);
					if (parsed && matchesKeyboardEvent(e, parsed)) {
						if (item.key.toLowerCase() === 'ctrl + b' && !sidebar) continue;
						e.preventDefault();
						item.onTrigger(e);
						return;
					}
				}
			}
		};

		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [altMirror, onCommandPalette, shortcuts, sidebar]);

	// Track held modifier ('ctrl' | 'alt') after short delay so inline keycap badges pop up directly on page buttons & controls
	useEffect(() => {
		const clearModTimer = () => {
			if (modifierTimerRef.current) {
				clearTimeout(modifierTimerRef.current);
				modifierTimerRef.current = null;
			}
		};

		const hideModifier = () => {
			clearModTimer();
			setActiveModifier(null);
		};

		if (!preferences.showShortcutHints || isHelpOpen) {
			hideModifier();
			return;
		}

		const onModKeyDown = (e: KeyboardEvent) => {
			if (e.repeat) return;
			const isCtrlTrigger = e.key === 'Control' || (platform === 'macos' && e.key === 'Meta');
			if (isCtrlTrigger && !e.altKey) {
				clearModTimer();
				if (modifierHintDelay <= 0) {
					setActiveModifier('ctrl');
				} else {
					modifierTimerRef.current = setTimeout(() => setActiveModifier('ctrl'), modifierHintDelay);
				}
			} else if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey) {
				clearModTimer();
				if (modifierHintDelay <= 0) {
					setActiveModifier('alt');
				} else {
					modifierTimerRef.current = setTimeout(() => setActiveModifier('alt'), modifierHintDelay);
				}
			} else if (e.key === 'Meta' && platform !== 'macos') {
				// Windows/Super key (e.g. Win + Shift + S Snipping Tool) must never trigger Ctrl shortcut hints
				hideModifier();
			} else if (e.key === 'Escape') {
				hideModifier();
			} else if (e.key !== 'Shift') {
				// If a non-modifier key is tapped quickly before the hold delay elapsed, cancel the pending timer.
				// If the modifier badges are already visible and the modifier is still held (e.g. Alt + ArrowUp/Down), keep them visible until keyup!
				if (activeModifierRef.current === null) {
					clearModTimer();
				} else if (
					(activeModifierRef.current === 'alt' && !e.altKey) ||
					(activeModifierRef.current === 'ctrl' && !e.ctrlKey && !(platform === 'macos' && e.metaKey))
				) {
					hideModifier();
				}
			}
		};

		const onModKeyUp = (e: KeyboardEvent) => {
			if (e.key === 'Control' || (platform === 'macos' && e.key === 'Meta') || e.key === 'Alt' || (!e.ctrlKey && !(platform === 'macos' && e.metaKey) && !e.altKey)) {
				hideModifier();
			}
		};

		window.addEventListener('keydown', onModKeyDown, true);
		window.addEventListener('keyup', onModKeyUp, true);
		window.addEventListener('blur', hideModifier);
		document.addEventListener('visibilitychange', hideModifier);
		return () => {
			clearModTimer();
			window.removeEventListener('keydown', onModKeyDown, true);
			window.removeEventListener('keyup', onModKeyUp, true);
			window.removeEventListener('blur', hideModifier);
			document.removeEventListener('visibilitychange', hideModifier);
		};
	}, [isHelpOpen, modifierHintDelay, platform, preferences.showShortcutHints]);

	const value = useMemo<ShortcutsContextValue>(
		() => ({
			isHelpOpen,
			setHelpOpen,
			isSearchOpen,
			setSearchOpen,
			activeModifier,
			altMirror,
			setAltMirror,
			isRainbowMode,
			toggleRainbowMode,
			customModifier,
			shortcuts,
			registerShortcut,
		}),
		[isHelpOpen, isSearchOpen, activeModifier, altMirror, isRainbowMode, toggleRainbowMode, customModifier, shortcuts, registerShortcut]
	);

	return (
		<ShortcutsContext.Provider value={value}>
			{children}
			{renderHelpModal && (
				<ShortcutHelpModal
					isOpen={isHelpOpen}
					onClose={() => setHelpOpen(false)}
					shortcuts={shortcuts}
					altMirror={altMirror}
					showAltMirror={showAltMirrorInHelp}
				/>
			)}
		</ShortcutsContext.Provider>
	);
}

export function useShortcuts(): ShortcutsContextValue {
	const ctx = useContext(ShortcutsContext);
	if (!ctx) throw new Error('useShortcuts must be used within a ShortcutsProvider');
	return ctx;
}

export function useSafeShortcuts(): ShortcutsContextValue | null {
	return useContext(ShortcutsContext);
}

/**
 * Declarative hook to register an active keyboard shortcut (auto-prefixed with `Alt +` by default for custom shortcuts)
 * and automatically unregister it on unmount.
 */
export function useShortcut(
	key: string,
	onTrigger: (event?: KeyboardEvent) => void,
	options?: Omit<ShortcutItem, 'key' | 'onTrigger' | 'action'> & { enabled?: boolean }
): void {
	const ctx = useSafeShortcuts();
	const registerShortcut = ctx?.registerShortcut;
	const handlerRef = useRef(onTrigger);
	handlerRef.current = onTrigger;

	const enabled = options?.enabled ?? true;
	const description = options?.description ?? key;
	const icon = options?.icon;
	const category = options?.category;
	const scope = options?.scope ?? 'custom';
	const allowInInput = options?.allowInInput;
	const disabled = options?.disabled;
	const altMirror = options?.altMirror;
	const aliasesKey = (options?.aliases ?? []).join('|');

	useEffect(() => {
		if (!registerShortcut || !enabled) return;
		return registerShortcut({
			key,
			aliases: aliasesKey ? aliasesKey.split('|') : undefined,
			description,
			icon,
			category,
			scope,
			allowInInput,
			disabled,
			altMirror,
			onTrigger: (event) => handlerRef.current(event),
		});
	}, [registerShortcut, enabled, key, aliasesKey, description, icon, category, scope, allowInInput, disabled, altMirror]);
}
