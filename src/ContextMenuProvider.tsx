/** @format */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
	ArrowLeft,
	ArrowRight,
	Check,
	ChevronRight,
	ClipboardPaste,
	Code2,
	Copy,
	ExternalLink,
	Keyboard,
	Link2,
	Monitor,
	Moon,
	PanelLeft,
	Printer,
	RefreshCw,
	RotateCw,
	Scissors,
	Sun,
	TextSelect,
} from 'lucide-react';
import React, { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSafeLocale } from './LocaleProvider';
import { useSafePlatform } from './PlatformProvider';
import { useSafeRefresh } from './RefreshProvider';
import { useSafeShortcuts } from './ShortcutsProvider';
import { useSafeSidebar } from './SidebarProvider';
import { useSafeTheme } from './ThemeProvider';
import { useSafeToast } from './ToastProvider';

export type ContextMenuShape = 'square' | 'sharp' | 'soft' | 'rounded' | 'deep' | 'squircle' | 'pill' | 'bevel' | 'chamfer';
export type ContextMenuAccent = 'default' | 'accent' | 'success' | 'warning' | 'danger';

export interface ContextMenuEventContext {
	x: number;
	y: number;
	target: HTMLElement | null;
	selectedText: string;
	linkHref: string | null;
	isEditable: boolean;
}

export interface ContextMenuDivider {
	type: 'divider';
	id?: string;
}

export interface ContextMenuLabel {
	type: 'label';
	id?: string;
	label: string;
}

export interface ContextMenuActionItem {
	type?: 'item';
	id?: string;
	label: string;
	icon?: React.ElementType;
	shortcut?: string;
	hint?: string;
	badge?: string | number;
	accent?: ContextMenuAccent;
	danger?: boolean;
	disabled?: boolean;
	/** Renders a check indicator beside the label */
	checked?: boolean;
	/** Keeps the context menu open after selecting (useful for toggles) */
	keepOpen?: boolean;
	/** Nested submenu items */
	children?: ContextMenuEntry[];
	onSelect?: (ctx: ContextMenuEventContext) => void | Promise<void>;
}

export type ContextMenuEntry = ContextMenuActionItem | ContextMenuDivider | ContextMenuLabel;

export type ContextMenuItemsSource = ContextMenuEntry[] | ((ctx: ContextMenuEventContext) => ContextMenuEntry[]);

export interface ContextMenuZoneOptions {
	/** When `true`, hides outer zones, smart contextual items, and global defaults for this zone */
	replace?: boolean;
	/** Temporarily disable this zone */
	disabled?: boolean;
}

export interface ContextMenuOpenOptions {
	/** Replace global defaults when opening imperatively (default `true`) */
	replace?: boolean;
	target?: HTMLElement | null;
}

export interface ContextMenuContextValue {
	isOpen: boolean;
	/** Programmatically open the context menu at a mouse event or `{ x, y }` coordinate */
	open: (
		eventOrPoint: MouseEvent | React.MouseEvent | { x: number; y: number },
		items: ContextMenuEntry[],
		options?: ContextMenuOpenOptions
	) => void;
	close: () => void;
	/** Internal zone registration (prefer `<ContextMenu>` or `useContextMenuZone()`) */
	registerZone: (id: string, getItems: () => ContextMenuItemsSource, options?: ContextMenuZoneOptions) => () => void;
	/** Register page-wide context menu entries appended above global defaults */
	registerPageItems: (id: string, getItems: () => ContextMenuItemsSource) => () => void;
}

export interface ContextMenuProviderProps {
	/** Enable global right-click takeover (default `true`; Shift + Right-click always opens native browser menu) */
	enabled?: boolean;
	/** Automatically inject contextual items for text selection, inputs, and links (default `true`) */
	includeSmartItems?: boolean;
	/** Customize or disable global default items (`false` disables them; pass array or transform function) */
	defaultItems?: ContextMenuEntry[] | ((defaults: ContextMenuEntry[], ctx: ContextMenuEventContext) => ContextMenuEntry[]) | false;
	/** Corner geometry for the floating menu surface (`'bevel' | 'chamfer' | 'square' | 'sharp' | 'soft' | 'squircle' | 'rounded' | 'deep' | 'pill'`, default `'rounded'`) */
	shape?: ContextMenuShape;
	/** Show a subtle footer hint reminding users that Shift + Right-click opens the browser menu (default `true`) */
	showNativeHint?: boolean;
	children: React.ReactNode;
}

interface ZoneRecord {
	getItems: () => ContextMenuItemsSource;
	options?: ContextMenuZoneOptions;
}

interface OpenMenuState {
	x: number;
	y: number;
	items: ContextMenuEntry[];
	ctx: ContextMenuEventContext;
}

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null);

const MENU_SHAPES: Record<ContextMenuShape, { panel: string; item: string }> = {
	square: { panel: 'rounded-none', item: 'rounded-none' },
	sharp: { panel: 'rounded-[0.125rem]', item: 'rounded-[0.0625rem]' },
	soft: { panel: 'rounded-[0.5rem]', item: 'rounded-[0.25rem]' },
	bevel: { panel: 'rounded-[0.75rem] [corner-shape:bevel]', item: 'rounded-[0.375rem] [corner-shape:bevel]' },
	chamfer: { panel: 'rounded-tl-none rounded-br-none rounded-tr-[0.75rem] rounded-bl-[0.75rem] [corner-shape:bevel]', item: 'rounded-tl-none rounded-br-none rounded-tr-[0.375rem] rounded-bl-[0.375rem] [corner-shape:bevel]' },
	rounded: { panel: 'rounded-2xl', item: 'rounded-xl' },
	deep: { panel: 'rounded-[1.5rem]', item: 'rounded-[1rem]' },
	squircle: {
		panel: 'rounded-[1.25rem] [corner-shape:squircle]',
		item: 'rounded-[0.75rem] [corner-shape:squircle]',
	},
	pill: { panel: 'rounded-3xl', item: 'rounded-full' },
};

const ACCENT_CLASSES: Record<ContextMenuAccent, string> = {
	default: 'text-(--text) hover:bg-(--background)/80 data-[highlighted=true]:bg-(--background)/80',
	accent: 'text-(--accent) hover:bg-(--accent)/12 data-[highlighted=true]:bg-(--accent)/12',
	success: 'text-(--accent-green) hover:bg-(--accent-green)/12 data-[highlighted=true]:bg-(--accent-green)/12',
	warning: 'text-(--accent-orange) hover:bg-(--accent-orange)/12 data-[highlighted=true]:bg-(--accent-orange)/12',
	danger: 'text-(--accent-red) hover:bg-(--accent-red)/14 data-[highlighted=true]:bg-(--accent-red)/14',
};

function isDivider(entry: ContextMenuEntry): entry is ContextMenuDivider {
	return entry.type === 'divider';
}

function isLabel(entry: ContextMenuEntry): entry is ContextMenuLabel {
	return entry.type === 'label';
}

function isActionItem(entry: ContextMenuEntry): entry is ContextMenuActionItem {
	return !isDivider(entry) && !isLabel(entry);
}

function normalizeEntries(groups: ContextMenuEntry[][]): ContextMenuEntry[] {
	const result: ContextMenuEntry[] = [];
	for (const group of groups) {
		const cleaned = group.filter(Boolean);
		if (cleaned.length === 0) continue;
		if (result.length > 0 && !isDivider(result[result.length - 1]!) && !isDivider(cleaned[0]!)) {
			result.push({ type: 'divider', id: `sep-${result.length}` });
		}
		for (const entry of cleaned) {
			if (isDivider(entry)) {
				if (result.length === 0 || isDivider(result[result.length - 1]!)) continue;
			}
			result.push(entry);
		}
	}
	while (result.length > 0 && isDivider(result[result.length - 1]!)) {
		result.pop();
	}
	return result;
}

function formatShortcutLabel(shortcut: string, isMac: boolean): string {
	if (!isMac) return shortcut.replace(/\s*\+\s*/g, ' + ');
	return shortcut
		.replace(/\bCtrl\b/gi, '⌘')
		.replace(/\bAlt\b/gi, '⌥')
		.replace(/\bShift\b/gi, '⇧')
		.replace(/\s*\+\s*/g, '');
}

function resolveItems(source: ContextMenuItemsSource, ctx: ContextMenuEventContext): ContextMenuEntry[] {
	return typeof source === 'function' ? source(ctx) : source;
}

function isEditableNode(el: HTMLElement | null): el is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
	if (!el) return false;
	const tag = el.tagName;
	if (tag === 'TEXTAREA') return !(el as HTMLTextAreaElement).readOnly && !(el as HTMLTextAreaElement).disabled;
	if (tag === 'INPUT') {
		const input = el as HTMLInputElement;
		const textTypes = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number', '']);
		return textTypes.has((input.type || '').toLowerCase()) && !input.readOnly && !input.disabled;
	}
	return el.isContentEditable;
}

interface ContextMenuPanelProps {
	items: ContextMenuEntry[];
	x: number;
	y: number;
	ctx: ContextMenuEventContext;
	shape: ContextMenuShape;
	showNativeHint?: boolean;
	nativeHintText?: string;
	isMac: boolean;
	isSubmenu?: boolean;
	anchorRect?: DOMRect;
	onClose: () => void;
	onCloseSubmenu?: () => void;
}

function ContextMenuPanel({
	items,
	x,
	y,
	ctx,
	shape,
	showNativeHint = false,
	nativeHintText,
	isMac,
	isSubmenu = false,
	anchorRect,
	onClose,
	onCloseSubmenu,
}: ContextMenuPanelProps) {
	const panelRef = useRef<HTMLDivElement | null>(null);
	const [pos, setPos] = useState<{ left: number; top: number }>({ left: x, top: y });
	const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
	const [openSubIndex, setOpenSubIndex] = useState<number | null>(null);
	const [subAnchorRect, setSubAnchorRect] = useState<DOMRect | null>(null);
	const itemRefs = useRef<Record<number, HTMLButtonElement | null>>({});

	const shapeSpec = MENU_SHAPES[shape] ?? MENU_SHAPES.rounded;

	useLayoutEffect(() => {
		const el = panelRef.current;
		if (!el || typeof window === 'undefined') return;

		const rect = el.getBoundingClientRect();
		const width = el.offsetWidth || rect.width;
		const height = el.offsetHeight || rect.height;
		const margin = 8;
		const vw = window.innerWidth;
		const vh = window.innerHeight;

		let nextLeft = x;
		let nextTop = y;

		if (isSubmenu && anchorRect) {
			nextLeft = anchorRect.right + 4;
			nextTop = anchorRect.top - 6;
			if (nextLeft + width + margin > vw) {
				nextLeft = Math.max(margin, anchorRect.left - width - 4);
			}
			if (nextTop + height + margin > vh) {
				nextTop = Math.max(margin, vh - height - margin);
			}
		} else {
			if (nextLeft + width + margin > vw) {
				nextLeft = Math.max(margin, vw - width - margin);
			}
			if (nextTop + height + margin > vh) {
				nextTop = Math.max(margin, vh - height - margin);
			}
		}

		setPos({ left: Math.max(margin, nextLeft), top: Math.max(margin, nextTop) });
	}, [x, y, items, isSubmenu, anchorRect]);

	const navigableIndices = useMemo(
		() =>
			items.reduce<number[]>((acc, entry, idx) => {
				if (isActionItem(entry) && !entry.disabled) acc.push(idx);
				return acc;
			}, []),
		[items]
	);

	const triggerItem = useCallback(
		(entry: ContextMenuActionItem, idx: number) => {
			if (entry.disabled) return;
			if (entry.children && entry.children.length > 0) {
				const btn = itemRefs.current[idx];
				setOpenSubIndex(idx);
				setSubAnchorRect(btn ? btn.getBoundingClientRect() : null);
				return;
			}
			void entry.onSelect?.(ctx);
			if (!entry.keepOpen) {
				onClose();
			}
		},
		[ctx, onClose]
	);

	useEffect(() => {
		// Only handle keyboard on the deepest open menu level
		if (openSubIndex !== null) return;

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				if (isSubmenu && onCloseSubmenu) onCloseSubmenu();
				else onClose();
				return;
			}
			if (e.key === 'ArrowLeft' && isSubmenu && onCloseSubmenu) {
				e.preventDefault();
				onCloseSubmenu();
				return;
			}
			if (navigableIndices.length === 0) return;

			if (e.key === 'ArrowDown') {
				e.preventDefault();
				setHighlightedIndex((prev) => {
					const posInList = navigableIndices.indexOf(prev);
					return navigableIndices[(posInList + 1) % navigableIndices.length]!;
				});
				return;
			}
			if (e.key === 'ArrowUp') {
				e.preventDefault();
				setHighlightedIndex((prev) => {
					const posInList = navigableIndices.indexOf(prev);
					return navigableIndices[(posInList - 1 + navigableIndices.length) % navigableIndices.length]!;
				});
				return;
			}
			if (e.key === 'ArrowRight' && highlightedIndex >= 0) {
				const active = items[highlightedIndex];
				if (active && isActionItem(active) && active.children && active.children.length > 0) {
					e.preventDefault();
					const btn = itemRefs.current[highlightedIndex];
					setOpenSubIndex(highlightedIndex);
					setSubAnchorRect(btn ? btn.getBoundingClientRect() : null);
				}
				return;
			}
			if ((e.key === 'Enter' || e.key === ' ') && highlightedIndex >= 0) {
				const active = items[highlightedIndex];
				if (active && isActionItem(active)) {
					e.preventDefault();
					triggerItem(active, highlightedIndex);
				}
			}
		};

		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [highlightedIndex, isSubmenu, items, navigableIndices, onClose, onCloseSubmenu, openSubIndex, triggerItem]);

	const openSubEntry = openSubIndex !== null ? items[openSubIndex] : undefined;
	const openSubChildren = openSubEntry && isActionItem(openSubEntry) ? openSubEntry.children : undefined;

	return (
		<>
			<motion.div
				ref={panelRef}
				role="menu"
				data-xrx-context-menu={isSubmenu ? 'submenu' : 'root'}
				data-shape={shape}
				initial={{ opacity: 0, scale: 0.96, y: isSubmenu ? 0 : -4 }}
				animate={{ opacity: 1, scale: 1, y: 0 }}
				exit={{ opacity: 0, scale: 0.97 }}
				transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
				onContextMenu={(e) => {
					e.preventDefault();
					e.stopPropagation();
				}}
				onPointerDown={(e) => e.stopPropagation()}
				className={`xrx-overlay-surface fixed z-[100100] flex w-max min-w-[15rem] max-w-[22rem] flex-col border border-(--border)/18 bg-(--foreground) p-1.5 shadow-2xl print:hidden ${shapeSpec.panel}`}
				style={{ left: pos.left, top: pos.top }}>
				<div className="flex max-h-[70dvh] flex-col gap-0.5 overflow-y-auto">
					{items.map((entry, idx) => {
						if (isDivider(entry)) {
							return <div key={entry.id ?? `div-${idx}`} role="separator" className="my-1 h-px bg-(--border)/12" />;
						}
						if (isLabel(entry)) {
							return (
								<div
									key={entry.id ?? `lbl-${idx}`}
									className="px-2.5 pb-0.5 pt-1.5 text-[0.625rem] font-bold uppercase tracking-wider text-(--text-muted)">
									{entry.label}
								</div>
							);
						}

						const Icon = entry.icon;
						const hasSubmenu = Boolean(entry.children && entry.children.length > 0);
						const itemAccent: ContextMenuAccent = entry.danger ? 'danger' : (entry.accent ?? 'default');
						const isHighlighted = highlightedIndex === idx || openSubIndex === idx;
						const hasCheckSlot = entry.checked !== undefined;

						return (
							<button
								key={entry.id ?? `${entry.label}-${idx}`}
								ref={(node) => {
									itemRefs.current[idx] = node;
								}}
								type="button"
								role={hasCheckSlot ? 'menuitemcheckbox' : 'menuitem'}
								aria-checked={hasCheckSlot ? entry.checked : undefined}
								aria-haspopup={hasSubmenu ? 'menu' : undefined}
								aria-expanded={hasSubmenu ? openSubIndex === idx : undefined}
								disabled={entry.disabled}
								data-highlighted={isHighlighted ? 'true' : 'false'}
								onMouseEnter={() => {
									setHighlightedIndex(idx);
									if (hasSubmenu) {
										const btn = itemRefs.current[idx];
										setOpenSubIndex(idx);
										setSubAnchorRect(btn ? btn.getBoundingClientRect() : null);
									} else {
										setOpenSubIndex(null);
									}
								}}
								onClick={() => triggerItem(entry, idx)}
								className={`flex w-full cursor-pointer items-center justify-between gap-3 px-2.5 py-1.5 text-left text-xs font-medium outline-none transition-colors disabled:pointer-events-none disabled:opacity-40 ${shapeSpec.item} ${ACCENT_CLASSES[itemAccent]}`}>
								<span className="flex min-w-0 items-center gap-2">
									{hasCheckSlot ? (
										<span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-(--accent)">
											{entry.checked && <Check className="h-3.5 w-3.5" />}
										</span>
									) : (
										Icon && <Icon className={`h-3.5 w-3.5 shrink-0 ${itemAccent === 'default' ? 'text-(--text-muted)' : ''}`} />
									)}
									<span className="truncate">{entry.label}</span>
								</span>

								<span className="flex shrink-0 items-center gap-1.5">
									{entry.badge !== undefined && (
										<span className="rounded-md border border-(--border)/15 bg-(--background)/70 px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold text-(--text-muted)">
											{entry.badge}
										</span>
									)}
									{entry.hint && <span className="text-[0.6875rem] text-(--text-muted)">{entry.hint}</span>}
									{entry.shortcut && (
										<kbd className="rounded-md border border-(--border)/15 bg-(--background)/70 px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold text-(--text-muted)">
											{formatShortcutLabel(entry.shortcut, isMac)}
										</kbd>
									)}
									{hasSubmenu && <ChevronRight className="h-3.5 w-3.5 text-(--text-muted)" />}
								</span>
							</button>
						);
					})}
				</div>

				{!isSubmenu && showNativeHint && nativeHintText && (
					<div className="mt-1 border-t border-(--border)/10 px-2.5 pt-1.5 text-[0.625rem] text-(--text-muted)/80">{nativeHintText}</div>
				)}
			</motion.div>

			{openSubChildren && openSubChildren.length > 0 && subAnchorRect && (
				<ContextMenuPanel
					items={openSubChildren}
					x={subAnchorRect.right + 4}
					y={subAnchorRect.top}
					ctx={ctx}
					shape={shape}
					isMac={isMac}
					isSubmenu
					anchorRect={subAnchorRect}
					onClose={onClose}
					onCloseSubmenu={() => setOpenSubIndex(null)}
				/>
			)}
		</>
	);
}

export function ContextMenuProvider({
	enabled = true,
	includeSmartItems = true,
	defaultItems,
	shape: explicitShape,
	showNativeHint = true,
	children,
}: ContextMenuProviderProps) {
	const { t } = useSafeLocale();
	const { platform } = useSafePlatform();
	const themeCtx = useSafeTheme();
	const toastCtx = useSafeToast();
	const refreshCtx = useSafeRefresh();
	const sidebarCtx = useSafeSidebar();
	const shortcutsCtx = useSafeShortcuts();

	const shape: ContextMenuShape = explicitShape ?? themeCtx.shape;

	const isMac = platform === 'macos';
	const [menuState, setMenuState] = useState<OpenMenuState | null>(null);
	const [mounted, setMounted] = useState(false);

	const zonesRef = useRef<Map<string, ZoneRecord>>(new Map());
	const pageItemsRef = useRef<Map<string, () => ContextMenuItemsSource>>(new Map());

	useEffect(() => {
		setMounted(true);
	}, []);

	const close = useCallback(() => {
		setMenuState(null);
	}, []);

	const registerZone = useCallback((id: string, getItems: () => ContextMenuItemsSource, options?: ContextMenuZoneOptions) => {
		zonesRef.current.set(id, { getItems, options });
		return () => {
			zonesRef.current.delete(id);
		};
	}, []);

	const registerPageItems = useCallback((id: string, getItems: () => ContextMenuItemsSource) => {
		pageItemsRef.current.set(id, getItems);
		return () => {
			pageItemsRef.current.delete(id);
		};
	}, []);

	const buildSmartItems = useCallback(
		(ctx: ContextMenuEventContext): ContextMenuEntry[] => {
			const smart: ContextMenuEntry[] = [];

			if (ctx.isEditable && ctx.target) {
				const targetEl = ctx.target;
				const hasSelection =
					ctx.selectedText.length > 0 ||
					((targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement) &&
						targetEl.selectionStart !== null &&
						targetEl.selectionEnd !== null &&
						targetEl.selectionStart !== targetEl.selectionEnd);

				smart.push(
					{
						id: 'smart-cut',
						label: t('common.contextMenu.cut'),
						icon: Scissors,
						shortcut: 'Ctrl + X',
						disabled: !hasSelection,
						onSelect: () => {
							targetEl.focus();
							if (ctx.selectedText) void navigator.clipboard?.writeText(ctx.selectedText);
							document.execCommand?.('cut');
						},
					},
					{
						id: 'smart-copy',
						label: t('common.contextMenu.copySelection'),
						icon: Copy,
						shortcut: 'Ctrl + C',
						disabled: !hasSelection,
						onSelect: () => {
							if (ctx.selectedText) {
								void navigator.clipboard?.writeText(ctx.selectedText);
							} else if (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement) {
								const s = targetEl.selectionStart ?? 0;
								const e = targetEl.selectionEnd ?? 0;
								if (e > s) void navigator.clipboard?.writeText(targetEl.value.slice(s, e));
							}
						},
					},
					{
						id: 'smart-paste',
						label: t('common.contextMenu.paste'),
						icon: ClipboardPaste,
						shortcut: 'Ctrl + V',
						onSelect: async () => {
							try {
								const clip = await navigator.clipboard?.readText();
								if (!clip) return;
								targetEl.focus();
								if (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement) {
									const start = targetEl.selectionStart ?? targetEl.value.length;
									const end = targetEl.selectionEnd ?? targetEl.value.length;
									const nextVal = targetEl.value.slice(0, start) + clip + targetEl.value.slice(end);
									const proto = targetEl instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
									const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
									setter?.call(targetEl, nextVal);
									targetEl.dispatchEvent(new Event('input', { bubbles: true }));
								} else {
									document.execCommand?.('insertText', false, clip);
								}
							} catch {}
						},
					},
					{
						id: 'smart-select-all',
						label: t('common.contextMenu.selectAll'),
						icon: TextSelect,
						shortcut: 'Ctrl + A',
						onSelect: () => {
							targetEl.focus();
							if (targetEl instanceof HTMLInputElement || targetEl instanceof HTMLTextAreaElement) {
								targetEl.select();
							} else {
								document.execCommand?.('selectAll');
							}
						},
					}
				);
			} else if (ctx.selectedText) {
				smart.push({
					id: 'smart-copy-selection',
					label: t('common.contextMenu.copySelection'),
					icon: Copy,
					shortcut: 'Ctrl + C',
					onSelect: () => {
						void navigator.clipboard?.writeText(ctx.selectedText);
						toastCtx.toast({ title: t('common.copied'), type: 'success' });
					},
				});
			}

			if (ctx.linkHref) {
				const href = ctx.linkHref;
				smart.push(
					{
						id: 'smart-open-link',
						label: t('common.contextMenu.openLinkNewTab'),
						icon: ExternalLink,
						onSelect: () => {
							window.open(href, '_blank', 'noopener,noreferrer');
						},
					},
					{
						id: 'smart-copy-link',
						label: t('common.contextMenu.copyLink'),
						icon: Link2,
						onSelect: () => {
							void navigator.clipboard?.writeText(href);
							toastCtx.toast({ title: t('common.contextMenu.linkCopied'), description: href, type: 'success' });
						},
					}
				);
			}

			return smart;
		},
		[t, toastCtx]
	);

	const buildGlobalDefaults = useCallback(
		(ctx: ContextMenuEventContext): ContextMenuEntry[] => {
			if (defaultItems === false) return [];

			const hasWindow = typeof window !== 'undefined';
			const navApi = hasWindow
				? (window as unknown as { navigation?: { canGoBack?: boolean; canGoForward?: boolean } }).navigation
				: undefined;
			const canGoBack = hasWindow ? (typeof navApi?.canGoBack === 'boolean' ? navApi.canGoBack : window.history.length > 1) : false;
			const canGoForward = hasWindow ? (typeof navApi?.canGoForward === 'boolean' ? navApi.canGoForward : window.history.length > 1) : false;

			const defaults: ContextMenuEntry[] = [
				{
					id: 'global-back',
					label: t('common.contextMenu.back'),
					icon: ArrowLeft,
					shortcut: 'Alt + ←',
					disabled: !canGoBack,
					onSelect: () => {
						if (typeof window !== 'undefined') window.history.back();
					},
				},
				{
					id: 'global-forward',
					label: t('common.contextMenu.forward'),
					icon: ArrowRight,
					shortcut: 'Alt + →',
					disabled: !canGoForward,
					onSelect: () => {
						if (typeof window !== 'undefined') window.history.forward();
					},
				},
				{
					id: 'global-refresh',
					label: t('common.contextMenu.refresh'),
					icon: RefreshCw,
					onSelect: () => {
						if (refreshCtx) {
							void refreshCtx.triggerRefresh();
						} else if (typeof window !== 'undefined') {
							window.location.reload();
						}
					},
				},
			];

			if (refreshCtx) {
				defaults.push({
					id: 'global-reload',
					label: t('common.contextMenu.reload'),
					icon: RotateCw,
					shortcut: 'Ctrl + R',
					onSelect: () => {
						if (typeof window !== 'undefined') window.location.reload();
					},
				});
			}

			defaults.push(
				{ type: 'divider', id: 'global-page-divider' },
				{
					id: 'global-copy-url',
					label: t('common.contextMenu.copyUrl'),
					icon: Copy,
					shortcut: 'Ctrl + Shift + C',
					onSelect: () => {
						if (typeof window === 'undefined') return;
						void navigator.clipboard?.writeText(window.location.href);
						toastCtx.toast({ title: t('common.shortcuts.copiedUrl'), description: window.location.href, type: 'success' });
					},
				},
				{
					id: 'global-print',
					label: t('common.contextMenu.print'),
					icon: Printer,
					shortcut: 'Ctrl + P',
					onSelect: () => {
						if (typeof window !== 'undefined') {
							window.setTimeout(() => window.print(), 180);
						}
					},
				},
				{ type: 'divider', id: 'global-app-divider' }
			);

			if (themeCtx) {
				defaults.push({
					id: 'global-theme',
					label: t('common.contextMenu.theme'),
					icon: themeCtx.resolvedTheme === 'dark' ? Moon : Sun,
					children: [
						{
							id: 'theme-light',
							label: t('common.contextMenu.themeLight'),
							icon: Sun,
							checked: themeCtx.theme === 'light',
							onSelect: () => themeCtx.setTheme('light'),
						},
						{
							id: 'theme-dark',
							label: t('common.contextMenu.themeDark'),
							icon: Moon,
							checked: themeCtx.theme === 'dark',
							onSelect: () => themeCtx.setTheme('dark'),
						},
						{
							id: 'theme-system',
							label: t('common.contextMenu.themeSystem'),
							icon: Monitor,
							checked: themeCtx.theme === 'system',
							onSelect: () => themeCtx.setTheme('system'),
						},
					],
				});
			}

			if (sidebarCtx && sidebarCtx.state !== 'hidden') {
				defaults.push({
					id: 'global-sidebar',
					label: t('common.contextMenu.toggleSidebar'),
					icon: PanelLeft,
					shortcut: 'Ctrl + B',
					onSelect: () => sidebarCtx.toggle(),
				});
			}

			if (shortcutsCtx) {
				defaults.push({
					id: 'global-shortcuts',
					label: t('common.contextMenu.shortcuts'),
					icon: Keyboard,
					shortcut: 'Ctrl + /',
					onSelect: () => shortcutsCtx.setHelpOpen(true),
				});
			}

			const electronBridge = hasWindow
				? (window as unknown as { electron?: { inspectElement?: (x: number, y: number) => void; openDevTools?: () => void } }).electron
				: undefined;
			if (electronBridge && (typeof electronBridge.inspectElement === 'function' || typeof electronBridge.openDevTools === 'function')) {
				defaults.push(
					{ type: 'divider', id: 'global-devtools-divider' },
					{
						id: 'global-inspect',
						label: t('common.contextMenu.inspect'),
						icon: Code2,
						onSelect: (menuCtx) => {
							if (typeof electronBridge.inspectElement === 'function') {
								electronBridge.inspectElement(menuCtx.x, menuCtx.y);
							} else {
								electronBridge.openDevTools?.();
							}
						},
					}
				);
			}

			if (typeof defaultItems === 'function') {
				return defaultItems(defaults, ctx);
			}
			if (Array.isArray(defaultItems)) {
				return defaultItems;
			}
			return defaults;
		},
		[defaultItems, refreshCtx, shortcutsCtx, sidebarCtx, t, themeCtx, toastCtx]
	);

	const open = useCallback(
		(
			eventOrPoint: MouseEvent | React.MouseEvent | { x: number; y: number },
			items: ContextMenuEntry[],
			options?: ContextMenuOpenOptions
		) => {
			let x = 0;
			let y = 0;
			let target: HTMLElement | null = options?.target ?? null;

			if ('clientX' in eventOrPoint) {
				eventOrPoint.preventDefault();
				eventOrPoint.stopPropagation();
				x = eventOrPoint.clientX;
				y = eventOrPoint.clientY;
				target = target ?? (eventOrPoint.target instanceof HTMLElement ? eventOrPoint.target : null);
			} else {
				x = eventOrPoint.x;
				y = eventOrPoint.y;
			}

			const selectedText = typeof window !== 'undefined' ? (window.getSelection()?.toString().trim() ?? '') : '';
			const anchorEl = target?.closest<HTMLAnchorElement>('a[href]') ?? null;
			const ctx: ContextMenuEventContext = {
				x,
				y,
				target,
				selectedText,
				linkHref: anchorEl?.href ?? null,
				isEditable: isEditableNode(target),
			};

			const replace = options?.replace ?? true;
			const groups: ContextMenuEntry[][] = [items];
			if (!replace) {
				if (includeSmartItems) groups.push(buildSmartItems(ctx));
				for (const getPageItems of pageItemsRef.current.values()) {
					groups.push(resolveItems(getPageItems(), ctx));
				}
				groups.push(buildGlobalDefaults(ctx));
			}

			const normalized = normalizeEntries(groups);
			if (normalized.length === 0) return;
			setMenuState({ x, y, items: normalized, ctx });
		},
		[buildGlobalDefaults, buildSmartItems, includeSmartItems]
	);

	// Global right-click listener
	useEffect(() => {
		if (!enabled || typeof window === 'undefined') return;

		const handleContextMenu = (e: MouseEvent) => {
			// Shift + Right-Click ALWAYS preserves the native browser context menu
			if (e.shiftKey) return;

			const target = e.target instanceof HTMLElement ? e.target : null;
			if (target?.closest('[data-xrx-native-context-menu="true"]')) return;

			const selectedText = window.getSelection()?.toString().trim() ?? '';
			const anchorEl = target?.closest<HTMLAnchorElement>('a[href]') ?? null;
			const editableTarget = target?.closest<HTMLElement>('input, textarea, [contenteditable="true"]') ?? null;
			const ctx: ContextMenuEventContext = {
				x: e.clientX,
				y: e.clientY,
				target: editableTarget ?? target,
				selectedText,
				linkHref: anchorEl?.href ?? null,
				isEditable: isEditableNode(editableTarget ?? target),
			};

			const groups: ContextMenuEntry[][] = [];
			let replaced = false;

			// Walk DOM ancestors from innermost target up to documentElement, collecting registered zones
			let node: HTMLElement | null = target;
			while (node) {
				const zoneId = node.getAttribute?.('data-xrx-context-zone');
				if (zoneId) {
					const record = zonesRef.current.get(zoneId);
					if (record && !record.options?.disabled) {
						const zoneItems = resolveItems(record.getItems(), ctx);
						if (zoneItems.length > 0) {
							groups.push(zoneItems);
						}
						if (record.options?.replace) {
							replaced = true;
							break;
						}
					}
				}
				node = node.parentElement;
			}

			if (!replaced) {
				if (includeSmartItems) {
					const smart = buildSmartItems(ctx);
					if (smart.length > 0) groups.push(smart);
				}

				for (const getPageItems of pageItemsRef.current.values()) {
					const pageEntries = resolveItems(getPageItems(), ctx);
					if (pageEntries.length > 0) groups.push(pageEntries);
				}

				const globals = buildGlobalDefaults(ctx);
				if (globals.length > 0) groups.push(globals);
			}

			const normalized = normalizeEntries(groups);
			if (normalized.length === 0) return;

			e.preventDefault();
			setMenuState({ x: e.clientX, y: e.clientY, items: normalized, ctx });
		};

		window.addEventListener('contextmenu', handleContextMenu);
		return () => window.removeEventListener('contextmenu', handleContextMenu);
	}, [buildGlobalDefaults, buildSmartItems, enabled, includeSmartItems]);

	// Close on outside click, scroll, resize, or blur
	useEffect(() => {
		if (!menuState || typeof window === 'undefined') return;
		const dismiss = () => setMenuState(null);
		window.addEventListener('pointerdown', dismiss);
		window.addEventListener('scroll', dismiss, true);
		window.addEventListener('resize', dismiss);
		window.addEventListener('blur', dismiss);
		return () => {
			window.removeEventListener('pointerdown', dismiss);
			window.removeEventListener('scroll', dismiss, true);
			window.removeEventListener('resize', dismiss);
			window.removeEventListener('blur', dismiss);
		};
	}, [menuState]);

	const value = useMemo<ContextMenuContextValue>(
		() => ({
			isOpen: Boolean(menuState),
			open,
			close,
			registerZone,
			registerPageItems,
		}),
		[menuState, open, close, registerZone, registerPageItems]
	);

	return (
		<ContextMenuContext.Provider value={value}>
			{children}
			{mounted &&
				typeof document !== 'undefined' &&
				createPortal(
					<AnimatePresence>
						{menuState && (
							<ContextMenuPanel
								key={`${menuState.x}-${menuState.y}`}
								items={menuState.items}
								x={menuState.x}
								y={menuState.y}
								ctx={menuState.ctx}
								shape={shape}
								showNativeHint={showNativeHint}
								nativeHintText={t('common.contextMenu.nativeHint')}
								isMac={isMac}
								onClose={close}
							/>
						)}
					</AnimatePresence>,
					document.body
				)}
		</ContextMenuContext.Provider>
	);
}

const NOOP_CONTEXT_MENU: ContextMenuContextValue = {
	isOpen: false,
	open: () => {},
	close: () => {},
	registerZone: () => () => {},
	registerPageItems: () => () => {},
};

export function useContextMenu(): ContextMenuContextValue {
	const ctx = useContext(ContextMenuContext);
	if (!ctx) throw new Error('useContextMenu must be used within a ContextMenuProvider');
	return ctx;
}

export function useSafeContextMenu(): ContextMenuContextValue {
	return useContext(ContextMenuContext) ?? NOOP_CONTEXT_MENU;
}

/**
 * Registers a context menu zone without requiring an extra wrapper element.
 * Spread the returned props directly onto any element (`<tr {...zoneProps}>` or `<Card {...zoneProps}>`).
 */
export function useContextMenuZone(
	items: ContextMenuItemsSource,
	options?: ContextMenuZoneOptions
): { 'data-xrx-context-zone': string } {
	const ctx = useContext(ContextMenuContext);
	const registerZone = ctx?.registerZone;
	const id = useId();
	const itemsRef = useRef(items);
	itemsRef.current = items;

	const replace = options?.replace;
	const disabled = options?.disabled;

	useEffect(() => {
		if (!registerZone) return;
		return registerZone(id, () => itemsRef.current, { replace, disabled });
	}, [registerZone, id, replace, disabled]);

	return { 'data-xrx-context-zone': id };
}

/**
 * Registers page-wide context menu items appended above global defaults while this component is mounted.
 */
export function usePageContextMenu(items: ContextMenuItemsSource, enabled: boolean = true): void {
	const ctx = useContext(ContextMenuContext);
	const registerPageItems = ctx?.registerPageItems;
	const id = useId();
	const itemsRef = useRef(items);
	itemsRef.current = items;

	useEffect(() => {
		if (!registerPageItems || !enabled) return;
		return registerPageItems(id, () => itemsRef.current);
	}, [registerPageItems, id, enabled]);
}

export interface ContextMenuProps extends React.HTMLAttributes<HTMLDivElement> {
	/** Context menu items (or factory function receiving the click context) */
	items: ContextMenuItemsSource;
	/** Hide outer zones, smart contextual items, and global defaults when right-clicking inside this zone */
	replace?: boolean;
	/** Disable this context menu zone */
	disabled?: boolean;
	/** Attach the zone attribute directly to the single child element instead of rendering a wrapper `<div>` */
	asChild?: boolean;
	children: React.ReactNode;
}

/**
 * Declarative context menu zone wrapper. Supports nesting (innermost items stack above outer zones and global page actions).
 */
export function ContextMenu({ items, replace = false, disabled = false, asChild = false, className, children, ...props }: ContextMenuProps) {
	const zoneProps = useContextMenuZone(items, { replace, disabled });

	if (asChild && React.isValidElement(children)) {
		return React.cloneElement(children as React.ReactElement<Record<string, unknown>>, zoneProps);
	}

	return (
		<div {...zoneProps} className={className} {...props}>
			{children}
		</div>
	);
}
