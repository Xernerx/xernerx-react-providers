/** @format */

'use client';

import { AlertCircle, Check, CheckCircle2, Code2, Copy, FileText, Globe, Loader2, Lock, Terminal, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSafeLocale } from './LocaleProvider';
import { useSafeDirtyState } from './DirtyStateProvider';
import { parseToastLocation, type ToastLocation, type ToastLocationX, type ToastLocationY } from './location';
import { useEffectiveAlignment } from './ThemeProvider';
import { ToastItem, formatErrorPayload, parseToastError } from './ToastItem';

export type ToastType = 'success' | 'error' | 'info' | 'warning';
export { parseToastLocation, type ToastLocation, type ToastLocationX, type ToastLocationY };

export interface Toast {
	id: string;
	title: string;
	/** Body text (alias: `message`) */
	description?: string;
	/** Human-readable message displayed in the toast and the Error Inspector's Message tab */
	message?: string;
	/** Technical stack trace, Error instance, or structured payload rendered as read-only code in the Stack tab */
	stack?: string | Error | Record<string, unknown>;
	type?: ToastType;
	/** Auto-dismiss delay in ms. Pass `0` or `Infinity` to keep the toast persistent until manually dismissed. */
	duration?: number;
	createdAt?: number;
	action?: {
		label: string;
		onClick: () => void;
	};
}

export interface ToastStackCodeRenderProps {
	code: string;
	language: string;
	label: string;
}

export interface ToastProviderProps {
	children: React.ReactNode;
	/** Screen placement of the toast stack (`'right bottom'` default; supports 4 corners, 4 edges, `'middle'` → `'middle bottom'`, `'middle middle'`, and reversed word order). */
	location?: ToastLocation;
	/** Maximum number of simultaneous toasts kept in the viewport-fit stack (default `30`). */
	maxToasts?: number;
	/** Optional custom read-only code renderer for the Error Inspector Stack tab (e.g. `<CodeBlock index tabs={[{ label, language, code, readOnly: true }]} />`) */
	renderStackCode?: (props: ToastStackCodeRenderProps) => React.ReactNode;
}

export interface ToastContextValue {
	toast: (toast: Omit<Toast, 'id'>) => string;
	dismiss: (id: string) => void;
	remind: (dirty: boolean, onSave?: () => void, onReset?: () => void, isSaving?: boolean) => void;
	/** Effective stack location (`'x y'`). */
	location: ToastLocation;
	/** Update the toast stack location dynamically at runtime. */
	setLocation: (location: ToastLocation) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const TOAST_STAGE_SPRING = { type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.85 };

function ReadOnlyStackCode({
	code,
	language,
	label,
	readOnlyLabel,
	copyLabel,
	copiedLabel,
}: {
	code: string;
	language: string;
	label: string;
	readOnlyLabel: string;
	copyLabel: string;
	copiedLabel: string;
}) {
	const [copied, setCopied] = useState(false);
	const lines = useMemo(() => code.split('\n'), [code]);

	const handleCopy = () => {
		void navigator.clipboard?.writeText(code);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	return (
		<div className="flex flex-col overflow-hidden rounded-2xl border border-(--border)/12 bg-(--background)/80 backdrop-blur-md">
			<div className="flex items-center justify-between gap-2 border-b border-(--border)/10 bg-(--foreground)/45 px-3 py-2">
				<div className="flex min-w-0 items-center gap-2">
					<Code2 size={14} className="shrink-0 text-(--accent)" />
					<span className="truncate font-mono text-xs font-semibold text-(--text)">{label}</span>
					<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-(--border)/15 bg-(--background)/60 px-2 py-0.5 text-[0.6875rem] font-medium text-(--text-muted)">
						<Lock size={10} />
						{readOnlyLabel}
					</span>
				</div>
				<button
					type="button"
					onClick={handleCopy}
					className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--foreground)/60 hover:text-(--text)">
					{copied ? <Check size={13} className="text-(--accent)" /> : <Copy size={13} />}
					<span>{copied ? copiedLabel : copyLabel}</span>
				</button>
			</div>

			<div
				className="flex max-h-[42dvh] overflow-auto bg-(--background)/75 font-mono text-xs"
				style={{
					fontFamily: 'var(--font-cascadia), ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
					lineHeight: '1.3125rem',
					tabSize: 2,
				}}
				data-language={language}
				data-readonly="true">
				<div
					aria-hidden="true"
					className="shrink-0 select-none border-r border-(--border)/10 bg-(--foreground)/25 py-3.5 pl-3 pr-3 text-right text-(--text-muted)/55">
					{lines.map((_, idx) => (
						<div key={idx + 1}>{idx + 1}</div>
					))}
				</div>
				<pre className="m-0 flex-1 select-text overflow-visible whitespace-pre py-3.5 pl-4 pr-4 text-(--text)">
					<code>{code}</code>
				</pre>
			</div>
		</div>
	);
}

export function ToastProvider({ children, location: locationProp, maxToasts = 30, renderStackCode }: ToastProviderProps) {
	const { t } = useSafeLocale();
	const dirtyState = useSafeDirtyState();
	const { isRightAligned } = useEffectiveAlignment();
	const [toasts, setToasts] = useState<Toast[]>([]);
	const [toastHeights, setToastHeights] = useState<Record<string, number>>({});
	const [locationOverride, setLocationOverride] = useState<ToastLocation | null>(null);
	const [isStackHovered, setIsStackHovered] = useState(false);
	const [isStackFocused, setIsStackFocused] = useState(false);
	const [activeToastId, setActiveToastId] = useState<string | null>(null);
	const [viewportHeight, setViewportHeight] = useState<number>(() => (typeof window !== 'undefined' ? window.innerHeight : 900));
	const [isMobileViewport, setIsMobileViewport] = useState(false);
	const [inspectedError, setInspectedError] = useState<Toast | null>(null);
	const [errorModalTab, setErrorModalTab] = useState<'message' | 'stack'>('message');
	const [modalCopied, setModalCopied] = useState(false);
	const [srAnnouncement, setSrAnnouncement] = useState('');

	const popoverRef = React.useRef<HTMLDivElement>(null);
	const toastStageRef = React.useRef<HTMLDivElement>(null);
	const toastsRef = React.useRef<Toast[]>([]);
	const activeToastIdRef = React.useRef<string | null>(null);
	const stackDirectionRef = React.useRef<'up' | 'down'>('up');
	const isStackExpandedRef = React.useRef(false);
	const lastTouchScrubAtRef = React.useRef(0);
	const lastSwitchPointerYRef = React.useRef<number | null>(null);
	const lastFocusBeforeToastRef = React.useRef<HTMLElement | null>(null);
	const announceTimerRef = React.useRef<number | null>(null);
	const hoverLeaveTimerRef = React.useRef<number | null>(null);
	const lastAnnouncementRef = React.useRef('');
	const latestToastIdRef = React.useRef<string | null>(null);
	const isStackExpanded = isStackHovered || isStackFocused;
	toastsRef.current = toasts;
	activeToastIdRef.current = activeToastId;
	isStackExpandedRef.current = isStackExpanded;

	const rawRegionLabel = t('common.toastprovider.regionLabel');
	const regionLabel = rawRegionLabel && rawRegionLabel !== 'common.toastprovider.regionLabel' ? rawRegionLabel : 'Notifications';

	const [reminder, setReminder] = useState<{
		dirty: boolean;
		onSave?: () => void;
		onReset?: () => void;
		isSaving?: boolean;
	}>({ dirty: false });
	const [shake, setShake] = useState(false);

	const isDelegatedToDirtyState = dirtyState !== null;

	useEffect(() => {
		if (!reminder.dirty || isDelegatedToDirtyState) return;
		const handleNavigationAttempt = (e: MouseEvent) => {
			const target = e.target as HTMLElement;
			const anchor = target.closest('a');

			if (anchor && anchor.href && !anchor.target && anchor.href !== window.location.href) {
				e.preventDefault();
				e.stopPropagation();
				setShake(true);
				setTimeout(() => setShake(false), 400);
			}
		};

		document.addEventListener('click', handleNavigationAttempt, true);
		return () => document.removeEventListener('click', handleNavigationAttempt, true);
	}, [reminder.dirty, isDelegatedToDirtyState]);

	useEffect(() => {
		if (!reminder.dirty || reminder.isSaving || isDelegatedToDirtyState) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			const isSaveCombo =
				((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key === 's' || e.key === 'S')) ||
				(e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 's' || e.key === 'S' || e.code === 'KeyS' || e.key === 'Enter'));
			const isResetCombo = e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'r' || e.key === 'R' || e.code === 'KeyR');

			if (isSaveCombo) {
				e.preventDefault();
				reminder.onSave?.();
			} else if (isResetCombo) {
				e.preventDefault();
				reminder.onReset?.();
			}
		};
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, [reminder, isDelegatedToDirtyState]);

	const dirtyRegister = dirtyState?.register;
	const dirtyUnregister = dirtyState?.unregister;

	const announceToast = useCallback((newToast: Omit<Toast, 'id'>) => {
		if (typeof document === 'undefined') return;
		const bodyText = newToast.message?.trim() || newToast.description?.trim() || (newToast.stack instanceof Error ? newToast.stack.message : '');
		let announcement = [newToast.title?.trim(), bodyText].filter(Boolean).join('. ');
		if (!announcement) return;
		if (newToast.action) announcement += ' Actions available.';

		const docWithNotify = document as Document & { ariaNotify?: (text: string) => void };
		if (typeof docWithNotify.ariaNotify === 'function') {
			docWithNotify.ariaNotify(announcement);
			return;
		}
		if (announcement === lastAnnouncementRef.current) {
			announcement += '\u00A0';
		}
		lastAnnouncementRef.current = announcement;
		if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
		setSrAnnouncement('');
		announceTimerRef.current = window.setTimeout(() => setSrAnnouncement(announcement), 16);
	}, []);

	useEffect(() => {
		return () => {
			if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
			if (hoverLeaveTimerRef.current !== null) window.clearTimeout(hoverLeaveTimerRef.current);
		};
	}, []);

	// Promote toast container into the browser Top Layer (popover="manual") above open <dialog>.showModal() overlays,
	// and demote/hide it while ToastProvider's own Error Inspector modal is open so the modal always sits cleanly in front.
	useEffect(() => {
		const el = popoverRef.current;
		if (!el || typeof el.showPopover !== 'function' || typeof el.hidePopover !== 'function') return;

		if (toasts.length > 0 && !inspectedError) {
			try {
				if (el.matches(':popover-open')) {
					// Only re-promote the Top Layer when a modal <dialog> is actually open (avoids tearing down 15 GPU layers per click)
					if (latestToastIdRef.current && toasts[0]?.id === latestToastIdRef.current && document.querySelector('dialog[open]')) {
						latestToastIdRef.current = null;
						el.hidePopover();
						el.showPopover();
					}
				} else {
					latestToastIdRef.current = null;
					el.showPopover();
				}
			} catch {
				// Ignore browsers/test environments that reject popover transitions
			}
		} else {
			try {
				if (el.matches(':popover-open')) el.hidePopover();
			} catch {
				// Ignore if already closed
			}
		}
	}, [toasts, inspectedError]);

	const toast = useCallback(
		(newToast: Omit<Toast, 'id'>): string => {
			if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement && !popoverRef.current?.contains(document.activeElement)) {
				lastFocusBeforeToastRef.current = document.activeElement;
			}
			const id = Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
			latestToastIdRef.current = id;
			const keepPrev = Math.max(0, maxToasts - 1);
			setToasts((prev) => [{ ...newToast, id, createdAt: Date.now() }, ...prev.slice(0, keepPrev)]);
			announceToast(newToast);
			return id;
		},
		[announceToast, maxToasts]
	);

	const handleMeasureHeight = useCallback((id: string, height: number) => {
		setToastHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
	}, []);

	const dismiss = useCallback((id: string) => {
		const container = popoverRef.current;
		const focusedInside = Boolean(container && document.activeElement instanceof HTMLElement && container.contains(document.activeElement));

		setToastHeights((prev) => {
			if (!(id in prev)) return prev;
			const next = { ...prev };
			delete next[id];
			return next;
		});

		setToasts((prev) => {
			const next = prev.filter((item) => item.id !== id);
			if (focusedInside) {
				window.requestAnimationFrame(() => {
					if (next.length > 0) {
						const nextClose = container?.querySelector<HTMLButtonElement>('[data-xrx-toast-dismiss]');
						nextClose?.focus({ preventScroll: true });
					} else if (lastFocusBeforeToastRef.current?.isConnected) {
						lastFocusBeforeToastRef.current.focus({ preventScroll: true });
					}
				});
			}
			if (next.length === 0) {
				setIsStackHovered(false);
				setIsStackFocused(false);
			}
			return next;
		});
	}, []);

	const clearAllToasts = useCallback(() => {
		const container = popoverRef.current;
		const focusedInside = Boolean(container && document.activeElement instanceof HTMLElement && container.contains(document.activeElement));
		setToasts([]);
		setToastHeights({});
		setIsStackHovered(false);
		setIsStackFocused(false);
		if (focusedInside && lastFocusBeforeToastRef.current?.isConnected) {
			window.requestAnimationFrame(() => {
				lastFocusBeforeToastRef.current?.focus({ preventScroll: true });
			});
		}
	}, []);

	const remind = useCallback(
		(dirty: boolean, onSave?: () => void, onReset?: () => void, isSaving?: boolean) => {
			if (dirtyRegister && dirtyUnregister) {
				if (dirty) {
					dirtyRegister({
						id: '__toast_remind__',
						isDirty: true,
						saving: isSaving,
						onSave: () => onSave?.(),
						onReset: () => onReset?.(),
					});
				} else {
					dirtyUnregister('__toast_remind__');
				}
				setReminder({ dirty: false });
				return;
			}
			setReminder({ dirty, onSave, onReset, isSaving });
		},
		[dirtyRegister, dirtyUnregister]
	);

	const effectiveLocationProp = locationOverride ?? locationProp;
	const resolvedCoords = useMemo(() => parseToastLocation(effectiveLocationProp, isRightAligned), [effectiveLocationProp, isRightAligned]);
	const location = `${resolvedCoords.x} ${resolvedCoords.y}` as ToastLocation;
	const isTop = resolvedCoords.y === 'top';
	const isCenterX = isMobileViewport || resolvedCoords.x === 'middle';
	const isCenterY = resolvedCoords.y === 'middle';
	const stackDirection: 'up' | 'down' = isTop ? 'down' : 'up';
	stackDirectionRef.current = stackDirection;
	const isBarVisible = Boolean(dirtyState?.isDirty || (!isDelegatedToDirtyState && reminder.dirty));
	const barCoords = parseToastLocation(dirtyState?.location ?? 'middle bottom');
	const isBottomBarOffset = isBarVisible && !isTop && !isCenterY && barCoords.y === 'bottom';
	const isTopBarOffset = isBarVisible && isTop && barCoords.y === 'top';

	useEffect(() => {
		if (typeof window === 'undefined') return;
		const onResize = () => {
			setViewportHeight(window.innerHeight);
			setIsMobileViewport(window.innerWidth < 640);
		};
		onResize();
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	}, []);

	useEffect(() => {
		if (!isStackExpanded) {
			lastSwitchPointerYRef.current = null;
			setActiveToastId(null);
		}
	}, [isStackExpanded]);

	// Instant pointer-delta gated activation: responds in 0ms when moving the cursor, ignores synthetic mouseenter from sliding cards or touch scrub
	const handleActivateToast = useCallback((id: string, clientY?: number, force = false) => {
		if (!force && Date.now() - lastTouchScrubAtRef.current < 350) return;
		if (!force && clientY !== undefined && lastSwitchPointerYRef.current !== null && Math.abs(clientY - lastSwitchPointerYRef.current) < 4) {
			return;
		}
		if (clientY !== undefined) lastSwitchPointerYRef.current = clientY;
		setActiveToastId((prev) => (prev === id ? prev : id));
	}, []);

	// Smooth delta-based finger scrubbing through expanded toast decks on touch devices (leaves mouse hover 100% untouched)
	useEffect(() => {
		const stage = toastStageRef.current;
		if (!stage || !isStackExpanded || toasts.length <= 1) return;

		let startY = 0;
		let startRow = 0;
		let stepPx = 30;
		let displayOrder: number[] = [];
		let isScrubbing = false;
		let activeTouch = false;

		const onTouchStart = (e: TouchEvent) => {
			if (e.touches.length !== 1 || !isStackExpandedRef.current || toastsRef.current.length <= 1) return;
			const touch = e.touches[0]!;
			const list = toastsRef.current;
			const count = list.length;
			const dir = stackDirectionRef.current;
			displayOrder = dir === 'up' ? Array.from({ length: count }, (_, r) => count - 1 - r) : Array.from({ length: count }, (_, r) => r);
			const currentIdx = activeToastIdRef.current ? list.findIndex((item) => item.id === activeToastIdRef.current) : 0;
			const safeIdx = currentIdx >= 0 ? currentIdx : 0;
			startRow = Math.max(0, displayOrder.indexOf(safeIdx));
			startY = touch.clientY;
			const rect = stage.getBoundingClientRect();
			stepPx = Math.max(24, Math.min(40, (rect.height * 0.72) / Math.max(1, count - 1)));
			isScrubbing = false;
			activeTouch = true;
		};

		const onTouchMove = (e: TouchEvent) => {
			if (!activeTouch || e.touches.length !== 1) return;
			const touch = e.touches[0]!;
			const deltaY = touch.clientY - startY;
			if (!isScrubbing && Math.abs(deltaY) < 6) return;
			isScrubbing = true;
			lastTouchScrubAtRef.current = Date.now();
			e.preventDefault();

			const count = displayOrder.length;
			if (count <= 1) return;
			const targetRow = Math.max(0, Math.min(count - 1, startRow + Math.round(deltaY / stepPx)));
			const targetIdx = displayOrder[targetRow];
			const targetId = targetIdx !== undefined ? toastsRef.current[targetIdx]?.id : undefined;
			if (targetId && targetId !== activeToastIdRef.current) {
				activeToastIdRef.current = targetId;
				setActiveToastId(targetId);
			}
		};

		const onTouchEnd = () => {
			if (isScrubbing) lastTouchScrubAtRef.current = Date.now();
			activeTouch = false;
			isScrubbing = false;
		};

		stage.addEventListener('touchstart', onTouchStart, { passive: true });
		stage.addEventListener('touchmove', onTouchMove, { passive: false });
		stage.addEventListener('touchend', onTouchEnd, { passive: true });
		stage.addEventListener('touchcancel', onTouchEnd, { passive: true });
		return () => {
			stage.removeEventListener('touchstart', onTouchStart);
			stage.removeEventListener('touchmove', onTouchMove);
			stage.removeEventListener('touchend', onTouchEnd);
			stage.removeEventListener('touchcancel', onTouchEnd);
		};
	}, [isStackExpanded, toasts.length]);

	useEffect(() => {
		setLocationOverride(null);
	}, [locationProp]);

	const setLocation = useCallback((next: ToastLocation) => {
		setLocationOverride(next);
	}, []);

	const contextValue = React.useMemo<ToastContextValue>(() => ({ toast, dismiss, remind, location, setLocation }), [toast, dismiss, remind, location, setLocation]);

	const inspectedRoute = typeof window !== 'undefined' ? window.location.href : undefined;
	const parsedInspectedError = useMemo(
		() => (inspectedError ? parseToastError(inspectedError, inspectedRoute) : null),
		[inspectedError, inspectedRoute]
	);

	const handleInspectError = useCallback((errToast: Toast) => {
		setInspectedError(errToast);
		setErrorModalTab('message');
		setModalCopied(false);
	}, []);

	const handleCopyModalError = () => {
		if (!inspectedError) return;
		const fullText = formatErrorPayload(
			inspectedError.title,
			inspectedError.message ?? inspectedError.description,
			inspectedRoute,
			inspectedError.createdAt,
			inspectedError.stack
		);
		void navigator.clipboard?.writeText(fullText);
		setModalCopied(true);
		setTimeout(() => setModalCopied(false), 2000);
	};

	return (
		<ToastContext.Provider value={contextValue}>
			{children}

			<div role="region" aria-label={regionLabel}>
				<p className="sr-only">{regionLabel}</p>
				<div aria-live="polite" aria-atomic="true" className="sr-only">
					{srAnnouncement}
				</div>

				<div
					ref={popoverRef}
					data-xrx-toast-region=""
					data-toast-location={location}
					data-toast-bar-offset={isBottomBarOffset || isTopBarOffset ? 'true' : undefined}
					popover="manual"
					onMouseEnter={() => {
						if (hoverLeaveTimerRef.current !== null) {
							window.clearTimeout(hoverLeaveTimerRef.current);
							hoverLeaveTimerRef.current = null;
						}
						setIsStackHovered(true);
					}}
					onMouseLeave={() => {
						if (hoverLeaveTimerRef.current !== null) window.clearTimeout(hoverLeaveTimerRef.current);
						hoverLeaveTimerRef.current = window.setTimeout(() => {
							hoverLeaveTimerRef.current = null;
							setIsStackHovered(false);
						}, 120);
					}}
					onFocusCapture={() => setIsStackFocused(true)}
					onBlurCapture={(e) => {
						if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
							setIsStackFocused(false);
						}
					}}
					className={`xrx-toast-region fixed z-[9999] flex flex-col overflow-visible transition-[top,bottom] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] print:hidden ${
						toasts.length === 0 || inspectedError ? 'pointer-events-none hidden' : isStackExpanded ? 'pointer-events-auto' : 'pointer-events-none'
					} ${isTop ? 'flex-col-reverse' : ''} ${isStackExpanded ? '' : isTop ? 'pb-7' : 'pt-7'}`}
					style={{
						width: 'min(24.5rem, calc(100vw - var(--ui-gap) * 2))',
						...(isTop
							? {
									top: isTopBarOffset
										? 'calc(5.75rem + var(--xrx-dock-top-offset, 0rem) + env(safe-area-inset-top, 0rem))'
										: isCenterX
											? 'calc(var(--ui-gap) + var(--xrx-dock-top-offset, 0rem) + env(safe-area-inset-top, 0rem))'
											: 'calc(var(--ui-gap) + env(safe-area-inset-top, 0rem))',
									bottom: 'auto',
								}
							: isCenterY
								? { top: '50%', bottom: 'auto' }
								: {
										bottom: isBottomBarOffset
											? 'calc(5.75rem + var(--xrx-dock-bottom-offset, 0rem) + env(safe-area-inset-bottom, 0rem))'
											: isCenterX
												? 'calc(var(--ui-gap) + var(--xrx-dock-bottom-offset, 0rem) + env(safe-area-inset-bottom, 0rem))'
												: 'calc(var(--ui-gap) + env(safe-area-inset-bottom, 0rem))',
										top: 'auto',
									}),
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
						gap: isStackExpanded ? '0.5rem' : '0rem',
					}}>
					{toasts.length > 0 && (
						<>
							<AnimatePresence>
								{isStackExpanded && toasts.length > 1 && (
									<motion.div
										initial={{ opacity: 0, y: isTop ? -8 : 8 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0, y: isTop ? -8 : 8 }}
										transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
										className={`flex shrink-0 items-center ${
											resolvedCoords.x === 'left' ? 'justify-start' : isCenterX ? 'justify-center' : 'justify-end'
										}`}>
										<button
											type="button"
											onClick={clearAllToasts}
											className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-(--border)/15 bg-(--foreground)/95 px-3 py-1 text-xs font-semibold text-(--text-muted) shadow-md backdrop-blur-md transition-colors hover:border-(--accent)/40 hover:text-(--text)">
											<Trash2 size={12} />
											{t('common.toastprovider.clearAll', { count: toasts.length })}
										</button>
									</motion.div>
								)}
							</AnimatePresence>

							{(() => {
								const STACK_GAP_PX = 10;
								const ACTIVE_GAP_PX = 8;
								const COMPACT_STRIP_PX = 38;
								const CLEAR_ALL_RESERVE_PX = toasts.length > 1 ? 42 : 0;
								const VIEWPORT_RESERVE_PX = isBottomBarOffset || isTopBarOffset ? 176 : 96;
								const budgetHeight = Math.max(240, viewportHeight - VIEWPORT_RESERVE_PX - CLEAR_ALL_RESERVE_PX);
								const estimateHeight = (item: Toast) => (item.type === 'error' ? 130 : item.action ? 108 : 72);

								const count = toasts.length;
								const heights = toasts.map((item) => toastHeights[item.id] ?? estimateHeight(item));
								const frontHeight = heights[0] ?? 72;
								const offsets: number[] = [];
								let running = 0;
								for (let i = 0; i < count; i += 1) {
									offsets.push(running);
									running += heights[i]! + STACK_GAP_PX;
								}
								const totalExpandedHeight = Math.max(frontHeight, running - STACK_GAP_PX);
								const isCompressed = isStackExpanded && count > 1 && totalExpandedHeight > budgetHeight;
								const resolvedActiveIndex = activeToastId ? toasts.findIndex((item) => item.id === activeToastId) : -1;
								const safeActiveIndex = resolvedActiveIndex >= 0 ? resolvedActiveIndex : 0;
								const dockOrigin = resolvedCoords.x === 'left' ? 'left' : isCenterX ? 'center' : 'right';

								const collapsedPeekHeight = frontHeight + Math.min(Math.max(0, count - 1), 2) * 12;
								const topByIndex: number[] = new Array(count).fill(0);
								const zByIndex: number[] = new Array(count).fill(20);
								let stageHeight = isStackExpanded ? totalExpandedHeight : collapsedPeekHeight;

								if (isCompressed) {
									// Visual top-to-bottom order: oldest at top when stacking up, newest at top when stacking down
									const displayIndices =
										stackDirection === 'up' ? Array.from({ length: count }, (_, r) => count - 1 - r) : Array.from({ length: count }, (_, r) => r);
									const activeRow = displayIndices.indexOf(safeActiveIndex);
									const aboveCount = activeRow;
									const belowCount = count - 1 - activeRow;
									const activeNaturalH = heights[safeActiveIndex] ?? 72;
									const activeH = Math.min(activeNaturalH, Math.max(112, budgetHeight * 0.45));
									const gapsAroundActive = (aboveCount > 0 ? ACTIVE_GAP_PX : 0) + (belowCount > 0 ? ACTIVE_GAP_PX : 0);
									const stepDenom = aboveCount + Math.max(0, belowCount - 1);
									const nonActiveSpace = Math.max(0, budgetHeight - activeH - gapsAroundActive - (belowCount > 0 ? COMPACT_STRIP_PX : 0));
									const rawStep = stepDenom > 0 ? nonActiveSpace / stepDenom : COMPACT_STRIP_PX;
									// Sleek 1-line preview strips that smoothly fan/overlap as toast count grows
									const step = Math.min(COMPACT_STRIP_PX + 6, Math.max(18, rawStep));
									const aboveHeight = aboveCount * step;
									const activeTopY = aboveHeight + (aboveCount > 0 ? ACTIVE_GAP_PX : 0);
									const belowHeight = belowCount > 0 ? Math.max(0, belowCount - 1) * step + COMPACT_STRIP_PX : 0;
									stageHeight = activeTopY + activeH + (belowCount > 0 ? ACTIVE_GAP_PX : 0) + belowHeight;

									for (let r = 0; r < count; r += 1) {
										const itemIdx = displayIndices[r]!;
										if (r < activeRow) {
											topByIndex[itemIdx] = r * step;
											zByIndex[itemIdx] = 10 + r;
										} else if (r === activeRow) {
											topByIndex[itemIdx] = activeTopY;
											zByIndex[itemIdx] = 80;
										} else {
											topByIndex[itemIdx] = activeTopY + activeH + ACTIVE_GAP_PX + (r - activeRow - 1) * step;
											// Keep top-edge strips visible down the fan below the active card
											zByIndex[itemIdx] = 10 + r;
										}
									}
								} else {
									for (let i = 0; i < count; i += 1) {
										topByIndex[i] = stackDirection === 'up' ? totalExpandedHeight - offsets[i]! - heights[i]! : offsets[i]!;
										const d = Math.abs(i - safeActiveIndex);
										zByIndex[i] = d === 0 && isStackExpanded ? 80 : isStackExpanded ? Math.max(10, 70 - d) : 50 - i;
									}
								}

								return (
									<motion.div
										ref={toastStageRef}
										initial={false}
										animate={{ height: stageHeight }}
										transition={TOAST_STAGE_SPRING}
										style={isStackExpanded && count > 1 ? { touchAction: 'none' } : undefined}
										className={`relative w-full shrink-0 ${isStackExpanded && count > 1 ? 'touch-none' : ''}`.trim()}>
										<AnimatePresence initial={false}>
											{toasts.map((item, index) => {
												const isActive = isStackExpanded && index === safeActiveIndex;
												const isCompact = isCompressed && !isActive;
												const collapsedTopY =
													stackDirection === 'up' ? collapsedPeekHeight - frontHeight - Math.min(index, 2) * 12 : Math.min(index, 2) * 12;
												const dockDistance = isStackExpanded && count > 1 ? Math.abs(index - safeActiveIndex) : null;

												return (
													<ToastItem
														key={item.id}
														toast={item}
														index={index}
														totalCount={count}
														isStackHovered={isStackExpanded}
														isPaused={isStackHovered || isStackFocused || Boolean(inspectedError)}
														stackDirection={stackDirection}
														expandedTopY={topByIndex[index] ?? 0}
														collapsedTopY={collapsedTopY}
														collapsedHeight={frontHeight}
														expandedHeight={heights[index]!}
														isCompressed={isCompressed}
														isCompact={isCompact}
														isActive={isActive}
														compactHeight={COMPACT_STRIP_PX}
														stackZIndex={zByIndex[index] ?? 50 - index}
														dockDistance={dockDistance}
														dockOrigin={dockOrigin}
														onActivate={handleActivateToast}
														onMeasureHeight={handleMeasureHeight}
														onDismiss={dismiss}
														onInspectError={handleInspectError}
													/>
												);
											})}
										</AnimatePresence>
									</motion.div>
								);
							})()}
						</>
					)}
				</div>
			</div>

			<AnimatePresence>
				{inspectedError && parsedInspectedError && (
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						className="fixed inset-0 z-[100040] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
						onClick={() => setInspectedError(null)}>
						<motion.div
							initial={{ opacity: 0, scale: 0.95, y: 12 }}
							animate={{ opacity: 1, scale: 1, y: 0 }}
							exit={{ opacity: 0, scale: 0.95, y: 12 }}
							onClick={(e) => e.stopPropagation()}
							className="flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-(--border)/15 bg-(--foreground) shadow-2xl"
							style={{
								padding: 'var(--ui-gap)',
								gap: 'var(--ui-gap)',
								['--xrx-inner-radius' as string]: '1rem',
							}}>
							<div className="flex items-start justify-between gap-3">
								<div className="flex min-w-0 items-center gap-3">
									<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-(--accent-red)/25 bg-(--accent-red)/15 text-(--accent-red)">
										<AlertCircle size={22} />
									</div>
									<div className="flex min-w-0 flex-col">
										<h3 className="truncate text-lg font-extrabold text-(--text)" style={{ fontFamily: 'var(--font-fredoka)' }}>
											{inspectedError.title || t('common.toastprovider.errorModalTitle')}
										</h3>
										<p className="text-xs text-(--text-muted)">{t('common.toastprovider.errorModalSubtitle')}</p>
									</div>
								</div>
								<button
									type="button"
									onClick={() => setInspectedError(null)}
									aria-label={t('common.toastprovider.closeModal')}
									className="cursor-pointer rounded-xl p-1.5 text-(--text-muted) transition-colors hover:bg-(--background)/60 hover:text-(--text)">
									<X size={18} />
								</button>
							</div>

							<div
								role="tablist"
								aria-label="Error inspector views"
								className="inline-flex w-fit items-center gap-1 rounded-2xl border border-(--border)/12 bg-(--background)/65 p-1">
								{(
									[
										{ id: 'message', label: t('common.toastprovider.tabMessage'), icon: FileText },
										{ id: 'stack', label: t('common.toastprovider.tabStack'), icon: Terminal },
									] as const
								).map((tab) => {
									const Icon = tab.icon;
									const isActive = errorModalTab === tab.id;
									return (
										<button
											key={tab.id}
											type="button"
											role="tab"
											aria-selected={isActive}
											onClick={() => setErrorModalTab(tab.id)}
											className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
												isActive ? 'text-(--accent-contrast)' : 'text-(--text-muted) hover:text-(--text)'
											}`}>
											{isActive && (
												<motion.span
													layoutId="xrx-toast-error-tab"
													transition={{ type: 'spring', stiffness: 420, damping: 32 }}
													className="absolute inset-0 rounded-xl bg-(--accent) shadow-sm"
												/>
											)}
											<Icon size={13} className="relative z-10" />
											<span className="relative z-10">{tab.label}</span>
										</button>
									);
								})}
							</div>

							{errorModalTab === 'message' ? (
								<div role="tabpanel" className="flex max-h-[50dvh] flex-col gap-3 overflow-auto rounded-2xl border border-(--border)/10 bg-(--background)/70 p-4">
									<p className="m-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-(--text)">{parsedInspectedError.message}</p>

									{parsedInspectedError.details && Object.keys(parsedInspectedError.details).length > 0 && (
										<div className="grid grid-cols-1 gap-2 border-t border-(--border)/10 pt-3 sm:grid-cols-2">
											{Object.entries(parsedInspectedError.details).map(([key, val]) => (
												<div key={key} className="flex flex-col gap-0.5 rounded-xl border border-(--border)/10 bg-(--foreground)/45 px-3 py-2">
													<span className="text-[0.6875rem] font-semibold uppercase tracking-wide text-(--text-muted)">{key}</span>
													<span className="break-all font-mono text-xs font-medium text-(--text)">
														{typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val)}
													</span>
												</div>
											))}
										</div>
									)}

									{(inspectedRoute || inspectedError.createdAt) && (
										<div className="flex flex-col gap-1.5 border-t border-(--border)/10 pt-3 text-xs text-(--text-muted)">
											{inspectedRoute && (
												<div className="flex items-center gap-2">
													<Globe size={13} className="shrink-0 opacity-70" />
													<span className="shrink-0 font-semibold">{t('common.toastprovider.location')}:</span>
													<span className="truncate font-mono text-(--text)">{inspectedRoute}</span>
												</div>
											)}
											{inspectedError.createdAt && (
												<div className="flex items-center gap-2">
													<AlertCircle size={13} className="shrink-0 opacity-70" />
													<span className="shrink-0 font-semibold">{t('common.toastprovider.timestamp')}:</span>
													<span className="font-mono text-(--text)">{new Date(inspectedError.createdAt).toISOString()}</span>
												</div>
											)}
										</div>
									)}
								</div>
							) : (
								<div role="tabpanel" className="min-w-0">
									{renderStackCode ? (
										renderStackCode({
											code: parsedInspectedError.stackCode,
											language: parsedInspectedError.stackLanguage,
											label: parsedInspectedError.stackLabel,
										})
									) : (
										<ReadOnlyStackCode
											code={parsedInspectedError.stackCode}
											language={parsedInspectedError.stackLanguage}
											label={parsedInspectedError.stackLabel}
											readOnlyLabel={t('common.toastprovider.readOnly')}
											copyLabel={t('common.copy')}
											copiedLabel={t('common.copied')}
										/>
									)}
								</div>
							)}

							<div className="flex items-center justify-end gap-2.5">
								<button
									type="button"
									onClick={handleCopyModalError}
									className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-(--accent) px-4 py-2.5 text-xs font-bold text-(--accent-contrast) shadow-sm transition-colors hover:bg-(--hover-accent)">
									{modalCopied ? <Check size={15} /> : <Copy size={15} />}
									{modalCopied ? t('common.toastprovider.copiedError') : t('common.toastprovider.copyFullError')}
								</button>
								<button
									type="button"
									onClick={() => setInspectedError(null)}
									className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border border-(--border)/15 bg-(--background)/60 px-4 py-2.5 text-xs font-semibold text-(--text) transition-colors hover:bg-(--background)">
									{t('common.toastprovider.closeModal')}
								</button>
							</div>
						</motion.div>
					</motion.div>
				)}
			</AnimatePresence>

			<AnimatePresence>
				{!isDelegatedToDirtyState && reminder.dirty && (
					<motion.div
						initial={{ opacity: 0, y: 50, scale: 0.95 }}
						animate={shake ? { x: [-10, 10, -10, 10, 0], opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: 0, scale: 1, x: 0 }}
						exit={{ opacity: 0, y: 50, scale: 0.95 }}
						transition={{
							duration: shake ? 0.4 : 0.3,
							type: shake ? 'tween' : 'spring',
							stiffness: 300,
							damping: 30,
						}}
						className="fixed left-1/2 z-[9998] flex w-[90%] max-w-3xl -translate-x-1/2 items-center justify-between overflow-hidden rounded-3xl border border-(--border)/20 bg-(--foreground)/50 p-4 px-6 text-(--text) shadow-2xl backdrop-blur-xl"
						style={{ bottom: 'calc(1.5rem + var(--xrx-dock-bottom-offset, 0rem) + env(safe-area-inset-bottom, 0rem))' }}>
						<div className="ml-2 flex flex-col">
							<span className="text-sm font-bold tracking-wide">{t('common.toastprovider.description')}</span>
						</div>
						<div className="flex items-center gap-4">
							<button
								type="button"
								onClick={() => reminder.onReset?.()}
								disabled={reminder.isSaving}
								className="cursor-pointer text-sm font-medium text-(--text-muted) transition-colors hover:text-(--text) hover:underline">
								{t('common.toastprovider.button')}
							</button>
							<button
								type="button"
								onClick={() => reminder.onSave?.()}
								disabled={reminder.isSaving}
								className="flex cursor-pointer items-center gap-2 rounded-2xl bg-(--accent) px-5 py-2.5 text-sm font-bold text-(--accent-contrast) shadow-[0_0_0.9375rem_color-mix(in_srgb,var(--accent)_40%,transparent)] transition-colors hover:bg-(--hover-accent) disabled:cursor-not-allowed disabled:opacity-50">
								{reminder.isSaving && <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
								{t('common.toastprovider.button2')}
							</button>
						</div>
					</motion.div>
				)}
			</AnimatePresence>
		</ToastContext.Provider>
	);
}

const NOOP_TOAST: ToastContextValue = {
	toast: () => '',
	dismiss: () => {},
	remind: () => {},
	location: 'right bottom',
	setLocation: () => {},
};

export function useToast(): ToastContextValue {
	const ctx = useContext(ToastContext);
	if (!ctx) throw new Error('useToast must be used within a ToastProvider');
	return ctx;
}

export function useSafeToast(): ToastContextValue {
	return useContext(ToastContext) ?? NOOP_TOAST;
}

export type ToastBannerVariant = 'ok' | 'err' | 'pending';

/**
 * Lightweight standalone toast banner for controlled state (e.g. single status notifications).
 */
export function ToastBanner({ toast }: { toast: { type: ToastBannerVariant; text: string } | null }) {
	if (!toast) return null;
	const variantClasses =
		toast.type === 'pending'
			? 'border-(--accent)/45 bg-(--foreground)/95 text-(--text)'
			: toast.type === 'ok'
				? 'border-[var(--accent-green)]/40 bg-(--foreground)/95 text-[var(--accent-green)]'
				: 'border-[var(--accent-red)]/40 bg-(--foreground)/95 text-[var(--accent-red)]';

	return (
		<div className="fixed bottom-5 right-5 z-[60]">
			<div className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl backdrop-blur-xl ${variantClasses}`}>
				{toast.type === 'pending' ? (
					<Loader2 className="h-4 w-4 shrink-0 animate-spin text-(--accent)" />
				) : toast.type === 'ok' ? (
					<CheckCircle2 className="h-4 w-4 shrink-0" />
				) : (
					<AlertCircle className="h-4 w-4 shrink-0" />
				)}
				<span>{toast.text}</span>
			</div>
		</div>
	);
}

export { formatErrorPayload };
