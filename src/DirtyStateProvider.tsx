/** @format */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, RotateCcw } from 'lucide-react';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSafeLocale } from './LocaleProvider';
import { parseToastLocation, type ToastLocation } from './location';
import { useSafeTheme } from './ThemeProvider';

export type DirtyStateShape = 'square' | 'sharp' | 'soft' | 'rounded' | 'deep' | 'squircle' | 'pill' | 'bevel' | 'chamfer';

export interface DirtyStateRegistration {
	/** Unique identifier for this form, editor, or settings section */
	id: string;
	/** Whether this source currently has unsaved changes */
	isDirty: boolean;
	/** Optional external saving state */
	saving?: boolean;
	/** Optional section/form label displayed in the floating unsaved-changes bar */
	label?: string;
	/** Called when the user clicks Save or presses Ctrl+S / Alt+S */
	onSave: () => Promise<void> | void;
	/** Called when the user clicks Reset or presses Alt+R */
	onReset: () => void;
}

export interface DirtyStateBarRenderProps {
	isDirty: boolean;
	dirtyCount: number;
	dirtyEntries: DirtyStateRegistration[];
	isSaving: boolean;
	shake: boolean;
	activeLabel?: string;
	onSaveAll: () => Promise<void>;
	onResetAll: () => void;
}

export interface ElectronDirtyBridge {
	isXernerxDesktop?: boolean;
	onBeforeClose?: (cb: () => void) => (() => void) | void;
	onCloseRequested?: (cb: () => void) => (() => void) | void;
	confirmClose?: () => void | Promise<void>;
	close?: () => void | Promise<void>;
}

function getElectronDirtyBridge(): ElectronDirtyBridge | undefined {
	if (typeof window === 'undefined') return undefined;
	return (window as unknown as { electron?: ElectronDirtyBridge }).electron;
}

export interface DirtyStateProviderProps {
	/** Warn via `beforeunload` when closing or reloading the browser tab with unsaved changes (default `true`; automatically skipped in Electron when `onBeforeClose` / `onCloseRequested` is available) */
	warnOnUnload?: boolean;
	/** Intercept same-origin `<a>` link clicks while dirty and shake the bar (default `true`) */
	blockNavigation?: boolean;
	/** Optional callback when navigation or Electron window close (`'window:close'`) is blocked — receives target `href` and a `proceed()` escape hatch (ideal for opening `<PreventLossConfirmation>`) */
	onBlockedNavigation?: (href: string, proceed: () => void) => void;
	/** Listen for Electron `window.electron.onBeforeClose` / `onCloseRequested` and `'xernerx:close-requested'` events to intercept native window close with custom UI (default `true`) */
	interceptElectronClose?: boolean;
	/** Enable global `Ctrl + S` / `Alt + S` (Save) and `Alt + R` (Reset) shortcuts while dirty (default `true`) */
	enableShortcuts?: boolean;
	/** Corner geometry for the floating bar (`'bevel' | 'chamfer' | 'square' | 'sharp' | 'soft' | 'squircle' | 'rounded' | 'deep' | 'pill'`, default `'rounded'`) */
	shape?: DirtyStateShape;
	/** Screen placement of the floating unsaved-changes bar (default `'middle bottom'`; supports 4 corners, 4 edges, `'middle'`, `'middle middle'`, and reversed word order) */
	location?: ToastLocation;
	/** Hide the default floating bar (headless mode) */
	hideBar?: boolean;
	/** Custom bar renderer replacing the default floating bottom bar */
	renderBar?: (props: DirtyStateBarRenderProps) => React.ReactNode;
	children: React.ReactNode;
}

export interface DirtyStateContextValue {
	isDirty: boolean;
	dirtyCount: number;
	dirtyEntries: DirtyStateRegistration[];
	isSaving: boolean;
	/** Effective bar placement (`'x y'`). */
	location: ToastLocation;
	/** Update the floating bar placement dynamically at runtime. */
	setLocation: (location: ToastLocation) => void;
	register: (entry: DirtyStateRegistration) => void;
	unregister: (id: string) => void;
	saveAll: () => Promise<void>;
	resetAll: () => void;
	triggerShake: () => void;
	/** Guard any programmatic navigation (sidebar buttons, brand clicks, router.push). Returns `true` if allowed immediately, `false` when blocked. */
	guardNavigation: (proceed: () => void, destination?: string) => boolean;
}

const DirtyStateContext = createContext<DirtyStateContextValue | null>(null);

const BAR_SHAPES: Record<DirtyStateShape, { shell: string; button: string }> = {
	square: { shell: 'rounded-none', button: 'rounded-none' },
	sharp: { shell: 'rounded-[0.125rem]', button: 'rounded-[0.0625rem]' },
	soft: { shell: 'rounded-[0.5rem]', button: 'rounded-[0.25rem]' },
	bevel: { shell: 'rounded-[0.75rem] [corner-shape:bevel]', button: 'rounded-[0.375rem] [corner-shape:bevel]' },
	chamfer: { shell: 'rounded-tl-none rounded-br-none rounded-tr-[0.75rem] rounded-bl-[0.75rem] [corner-shape:bevel]', button: 'rounded-tl-none rounded-br-none rounded-tr-[0.375rem] rounded-bl-[0.375rem] [corner-shape:bevel]' },
	rounded: { shell: 'rounded-2xl', button: 'rounded-xl' },
	deep: { shell: 'rounded-[1.5rem]', button: 'rounded-[1rem]' },
	squircle: {
		shell: 'rounded-[1.25rem] [corner-shape:squircle]',
		button: 'rounded-[0.75rem] [corner-shape:squircle]',
	},
	pill: { shell: 'rounded-full', button: 'rounded-full' },
};

export function DirtyStateProvider({
	warnOnUnload = true,
	blockNavigation = true,
	onBlockedNavigation,
	interceptElectronClose = true,
	enableShortcuts = true,
	shape: explicitShape,
	location: locationProp = 'middle bottom',
	hideBar = false,
	renderBar,
	children,
}: DirtyStateProviderProps) {
	const { t } = useSafeLocale();
	const { shape: themeShape } = useSafeTheme();
	const shape: DirtyStateShape = explicitShape ?? themeShape;
	const [entries, setEntries] = useState<Record<string, DirtyStateRegistration>>({});
	const [locationOverride, setLocationOverride] = useState<ToastLocation | null>(null);
	const [internalSaving, setInternalSaving] = useState(false);
	const [shake, setShake] = useState(false);
	const bypassNextUnloadRef = useRef(false);
	const shakeTimerRef = useRef<number | null>(null);

	const triggerShake = useCallback(() => {
		setShake(true);
		if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
		shakeTimerRef.current = window.setTimeout(() => {
			setShake(false);
			shakeTimerRef.current = null;
		}, 420);
	}, []);

	useEffect(() => {
		return () => {
			if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
		};
	}, []);

	const register = useCallback((entry: DirtyStateRegistration) => {
		setEntries((prev) => {
			if (!entry.isDirty) {
				if (!prev[entry.id]) return prev;
				const next = { ...prev };
				delete next[entry.id];
				return next;
			}
			const existing = prev[entry.id];
			if (
				existing &&
				existing.isDirty === entry.isDirty &&
				existing.saving === entry.saving &&
				existing.label === entry.label &&
				existing.onSave === entry.onSave &&
				existing.onReset === entry.onReset
			) {
				return prev;
			}
			return { ...prev, [entry.id]: entry };
		});
	}, []);

	const unregister = useCallback((id: string) => {
		setEntries((prev) => {
			if (!prev[id]) return prev;
			const next = { ...prev };
			delete next[id];
			return next;
		});
	}, []);

	const dirtyEntries = useMemo(() => Object.values(entries).filter((e) => e.isDirty), [entries]);
	const isDirty = dirtyEntries.length > 0;
	const dirtyCount = dirtyEntries.length;
	const isSaving = internalSaving || dirtyEntries.some((e) => Boolean(e.saving));

	const dirtyEntriesRef = useRef(dirtyEntries);
	dirtyEntriesRef.current = dirtyEntries;
	const isSavingRef = useRef(isSaving);
	isSavingRef.current = isSaving;
	const onBlockedRef = useRef(onBlockedNavigation);
	onBlockedRef.current = onBlockedNavigation;

	const saveAll = useCallback(async () => {
		const list = dirtyEntriesRef.current;
		if (list.length === 0 || isSavingRef.current) return;
		setInternalSaving(true);
		try {
			for (const entry of list) {
				await entry.onSave();
			}
		} finally {
			setInternalSaving(false);
		}
	}, []);

	const resetAll = useCallback(() => {
		const list = dirtyEntriesRef.current;
		if (list.length === 0 || isSavingRef.current) return;
		for (const entry of list) {
			entry.onReset();
		}
	}, []);

	const guardNavigation = useCallback(
		(proceed: () => void, destination?: string): boolean => {
			if (dirtyEntriesRef.current.length === 0 || !blockNavigation) {
				proceed();
				return true;
			}
			triggerShake();
			if (onBlockedRef.current) {
				onBlockedRef.current(destination ?? '', () => {
					bypassNextUnloadRef.current = true;
					setEntries({});
					proceed();
				});
			}
			return false;
		},
		[blockNavigation, triggerShake]
	);

	// 1. Warn on browser tab close/reload when dirty (bypassed in Electron when native close bridge is wired)
	useEffect(() => {
		if (!isDirty || !warnOnUnload) return;
		const bridge = getElectronDirtyBridge();
		if (interceptElectronClose && bridge && (typeof bridge.onBeforeClose === 'function' || typeof bridge.onCloseRequested === 'function')) {
			return;
		}
		const onBeforeUnload = (e: BeforeUnloadEvent) => {
			if (bypassNextUnloadRef.current) return;
			e.preventDefault();
			e.returnValue = '';
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => window.removeEventListener('beforeunload', onBeforeUnload);
	}, [isDirty, warnOnUnload, interceptElectronClose]);

	// 1b. Electron window close-request bridge (`window.electron.onBeforeClose` / `onCloseRequested` / `'xernerx:close-requested'`)
	useEffect(() => {
		if (!interceptElectronClose || typeof window === 'undefined') return;
		const bridge = getElectronDirtyBridge();

		const handleCloseRequest = () => {
			const proceedClose = () => {
				bypassNextUnloadRef.current = true;
				const currentBridge = getElectronDirtyBridge();
				void (currentBridge?.confirmClose?.() ?? currentBridge?.close?.());
			};
			guardNavigation(proceedClose, 'window:close');
		};

		const unsubBeforeClose = bridge?.onBeforeClose?.(handleCloseRequest);
		const unsubCloseRequested = bridge?.onCloseRequested?.(handleCloseRequest);
		window.addEventListener('xernerx:close-requested', handleCloseRequest);

		return () => {
			window.removeEventListener('xernerx:close-requested', handleCloseRequest);
			if (typeof unsubBeforeClose === 'function') unsubBeforeClose();
			if (typeof unsubCloseRequested === 'function') unsubCloseRequested();
		};
	}, [interceptElectronClose, guardNavigation]);

	// 2. Intercept same-origin <a> navigation attempts while dirty
	useEffect(() => {
		if (!isDirty || !blockNavigation) return;
		const handleNavigationAttempt = (e: MouseEvent) => {
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
			const target = e.target as HTMLElement | null;
			const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
			if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
			if (!anchor.href || anchor.href === window.location.href) return;
			if (anchor.getAttribute('href')?.startsWith('#')) return;

			e.preventDefault();
			e.stopPropagation();
			triggerShake();

			if (onBlockedRef.current) {
				const destination = anchor.href;
				onBlockedRef.current(destination, () => {
					bypassNextUnloadRef.current = true;
					setEntries({});
					window.location.assign(destination);
				});
			}
		};

		document.addEventListener('click', handleNavigationAttempt, true);
		return () => document.removeEventListener('click', handleNavigationAttempt, true);
	}, [isDirty, blockNavigation, triggerShake]);

	// 3. Global Ctrl + S / Alt + S (Save) and Alt + R (Reset) while dirty
	useEffect(() => {
		if (!isDirty || !enableShortcuts) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (isSavingRef.current) return;
			const key = e.key.toLowerCase();
			const mod = e.ctrlKey || e.metaKey;
			const isSaveCombo =
				(mod && !e.altKey && (key === 's' || key === 'enter')) ||
				(e.altKey && !mod && (key === 's' || e.code === 'KeyS'));
			const isResetCombo = e.altKey && !mod && (key === 'r' || e.code === 'KeyR');

			if (isSaveCombo) {
				e.preventDefault();
				void saveAll();
			} else if (isResetCombo) {
				e.preventDefault();
				resetAll();
			}
		};

		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [isDirty, enableShortcuts, saveAll, resetAll]);

	const activeLabel = useMemo(() => {
		if (dirtyCount > 1) return t('common.dirtyState.unsavedCount', { count: dirtyCount });
		return dirtyEntries.find((e) => e.label)?.label;
	}, [dirtyCount, dirtyEntries, t]);

	const shapeSpec = BAR_SHAPES[shape] ?? BAR_SHAPES.rounded;

	useEffect(() => {
		setLocationOverride(null);
	}, [locationProp]);

	const setLocation = useCallback((next: ToastLocation) => {
		setLocationOverride(next);
	}, []);

	const resolvedCoords = useMemo(() => parseToastLocation(locationOverride ?? locationProp), [locationOverride, locationProp]);
	const location = `${resolvedCoords.x} ${resolvedCoords.y}` as ToastLocation;
	const isTop = resolvedCoords.y === 'top';
	const isCenterX = resolvedCoords.x === 'middle';
	const isCenterY = resolvedCoords.y === 'middle';

	const contextValue = useMemo<DirtyStateContextValue>(
		() => ({
			isDirty,
			dirtyCount,
			dirtyEntries,
			isSaving,
			location,
			setLocation,
			register,
			unregister,
			saveAll,
			resetAll,
			triggerShake,
			guardNavigation,
		}),
		[isDirty, dirtyCount, dirtyEntries, isSaving, location, setLocation, register, unregister, saveAll, resetAll, triggerShake, guardNavigation]
	);

	const barProps: DirtyStateBarRenderProps = {
		isDirty,
		dirtyCount,
		dirtyEntries,
		isSaving,
		shake,
		activeLabel,
		onSaveAll: saveAll,
		onResetAll: resetAll,
	};

	return (
		<DirtyStateContext.Provider value={contextValue}>
			{children}

			{!hideBar &&
				(renderBar ? (
					renderBar(barProps)
				) : (
					<AnimatePresence>
						{isDirty && (
							<div
								data-dirty-location={location}
								className="pointer-events-none fixed z-[9998] w-fit max-w-[calc(100vw-2rem)]"
								style={{
									...(isTop
										? { top: 'calc(var(--ui-gap) + var(--xrx-dock-top-offset, 0rem) + env(safe-area-inset-top, 0rem))', bottom: 'auto' }
										: isCenterY
											? { top: '50%', bottom: 'auto' }
											: { bottom: 'calc(1.25rem + var(--xrx-dock-bottom-offset, 0rem) + env(safe-area-inset-bottom, 0rem))', top: 'auto' }),
									...(resolvedCoords.x === 'left'
										? { left: 'calc(var(--ui-gap) + env(safe-area-inset-left, 0rem))', right: 'auto' }
										: isCenterX
											? { left: '50%', right: 'auto' }
											: { right: 'calc(var(--ui-gap) + env(safe-area-inset-right, 0rem))', left: 'auto' }),
									...(isCenterX && isCenterY
										? { transform: 'translate(-50%, -50%)' }
										: isCenterX
											? { transform: 'translateX(-50%)' }
											: isCenterY
												? { transform: 'translateY(-50%)' }
												: {}),
								}}>
								<motion.div
									role="region"
									aria-label={t('common.dirtyState.unsavedChanges')}
									data-xrx-dirty-bar="true"
									data-dirty-location={location}
									data-shape={shape}
									initial={{ opacity: 0, y: isTop ? -24 : 24, scale: 0.97 }}
									animate={{
										opacity: 1,
										y: 0,
										scale: 1,
										x: shake ? [0, -8, 8, -6, 6, -3, 3, 0] : 0,
									}}
									exit={{ opacity: 0, y: isTop ? -20 : 20, scale: 0.97 }}
									transition={{
										duration: shake ? 0.4 : 0.18,
										ease: 'easeOut',
									}}
									className="pointer-events-auto">
									<div
										className={`xrx-overlay-surface flex flex-wrap items-center justify-between gap-4 border border-(--border)/20 bg-(--foreground) px-4 py-2.5 text-(--text) shadow-2xl sm:flex-nowrap ${shapeSpec.shell}`}>
										<div className="flex min-w-0 items-center gap-2.5">
											<span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-(--accent-orange)" />
											<p className="truncate text-xs font-semibold text-(--text) sm:text-sm">{t('common.dirtyState.unsavedChanges')}</p>
											{activeLabel && (
												<span className="hidden shrink-0 rounded-full border border-(--border)/15 bg-(--background)/70 px-2 py-0.5 text-[0.6875rem] font-semibold text-(--text-muted) sm:inline-flex">
													{activeLabel}
												</span>
											)}
										</div>

										<div className="ml-auto flex shrink-0 items-center gap-2">
											<button
												type="button"
												onClick={resetAll}
												disabled={isSaving}
												title="Alt + R"
												className={`inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--background)/75 hover:text-(--text) disabled:pointer-events-none disabled:opacity-50 ${shapeSpec.button}`}>
												<RotateCcw className="h-3.5 w-3.5" />
												<span>{t('common.dirtyState.resetBtn')}</span>
											</button>

											<button
												type="button"
												onClick={() => void saveAll()}
												disabled={isSaving}
												title="Ctrl + S / Alt + S"
												className={`inline-flex h-8 cursor-pointer items-center gap-1.5 bg-(--accent) px-3.5 text-xs font-semibold text-(--accent-contrast) shadow-sm transition-colors hover:bg-(--hover-accent) disabled:pointer-events-none disabled:opacity-60 ${shapeSpec.button}`}>
												{isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
												<span>{isSaving ? t('common.dirtyState.savingBtn') : t('common.dirtyState.saveBtn')}</span>
											</button>
										</div>
									</div>
								</motion.div>
							</div>
						)}
					</AnimatePresence>
				))}
		</DirtyStateContext.Provider>
	);
}

export function useDirtyState(): DirtyStateContextValue {
	const ctx = useContext(DirtyStateContext);
	if (!ctx) throw new Error('useDirtyState must be used within a DirtyStateProvider');
	return ctx;
}

export function useSafeDirtyState(): DirtyStateContextValue | null {
	return useContext(DirtyStateContext);
}

/**
 * Declaratively registers a form, editor, or settings section with `DirtyStateProvider`
 * and automatically unregisters it on unmount.
 */
export function useDirtyTracker(entry: DirtyStateRegistration) {
	const ctx = useContext(DirtyStateContext);
	const saveRef = useRef(entry.onSave);
	const resetRef = useRef(entry.onReset);
	saveRef.current = entry.onSave;
	resetRef.current = entry.onReset;

	const registerFn = ctx?.register;
	const unregisterFn = ctx?.unregister;

	useEffect(() => {
		if (!registerFn) return;
		registerFn({
			id: entry.id,
			isDirty: entry.isDirty,
			saving: entry.saving,
			label: entry.label,
			onSave: () => saveRef.current(),
			onReset: () => resetRef.current(),
		});
	}, [registerFn, entry.id, entry.isDirty, entry.saving, entry.label]);

	useEffect(() => {
		return () => {
			unregisterFn?.(entry.id);
		};
	}, [unregisterFn, entry.id]);
}
