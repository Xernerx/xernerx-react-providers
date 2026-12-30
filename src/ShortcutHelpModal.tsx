/** @format */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, Search, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useSafeLocale } from './LocaleProvider';
import { useSafePlatform } from './PlatformProvider';

export type ShortcutScope = 'universal' | 'custom';

export interface ShortcutItem {
	/** Key combination string, e.g. `'Ctrl + K'`, `'Alt + A'`, `'Alt + Shift + C'`, or bare `'a'` (auto-prefixed with `customModifier` when `scope` is `'custom'`). */
	key: string;
	/** Optional additional key combos that also trigger this shortcut (auto-populated with the pseudo-`Alt` mirror for universal `Ctrl` shortcuts when `altMirror` is enabled). */
	aliases?: string[];
	/** Translation key or plain-text description */
	description: string;
	/** Optional Lucide / React icon component */
	icon?: React.ElementType;
	/** Optional group heading in `ShortcutHelpModal` (defaults to Universal / Custom based on `scope`) */
	category?: string;
	/** `'universal'` (`Ctrl + ...`, auto-mirrored to `Alt + ...`) or `'custom'` (`Alt + ...`, default for registered shortcuts) */
	scope?: ShortcutScope;
	/** Callback fired when the shortcut is pressed (or clicked inside `ShortcutHelpModal`) */
	onTrigger?: (event?: KeyboardEvent) => void;
	/** Alias for `onTrigger` */
	action?: (event?: KeyboardEvent) => void;
	/** Allow triggering while focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable` (default `false`) */
	allowInInput?: boolean;
	/** Treat `key` as a sequential keystroke chain (e.g. `'r + a + i + n + b + o + w'`) typed one key after another instead of simultaneously. */
	sequence?: boolean;
	/** Optional per-keycap accent colors (e.g. ROYGBIV hex codes for `'r + a + i + n + b + o + w'`). */
	keyColors?: string[];
	/** Temporarily disable triggering without unregistering */
	disabled?: boolean;
	/** Override provider-level `altMirror` for this shortcut */
	altMirror?: boolean;
}

export interface ResolvedShortcutItem extends ShortcutItem {
	scope: ShortcutScope;
	category: string;
	/** All key combinations bound to this shortcut (primary + explicit aliases + auto Alt mirror) */
	allKeys: string[];
	/** Auto-derived pseudo-Alt mirror combo when applicable (e.g. `'Alt + K'` for `'Ctrl + K'`) */
	altMirrorKey?: string;
}

function formatKeyCap(token: string, isMac: boolean): string {
	const clean = token.trim();
	const lower = clean.toLowerCase();
	if (lower === 'ctrl' || lower === 'control' || lower === 'mod') return isMac ? '⌘' : 'Ctrl';
	if (lower === 'cmd' || lower === 'meta') return isMac ? '⌘' : 'Win';
	if (lower === 'alt' || lower === 'option') return isMac ? '⌥' : 'Alt';
	if (lower === 'shift') return isMac ? '⇧' : 'Shift';
	if (lower === 'enter' || lower === 'return') return '↵';
	if (lower === 'escape' || lower === 'esc') return 'Esc';
	if (lower === 'arrowup' || lower === 'up') return '↑';
	if (lower === 'arrowdown' || lower === 'down') return '↓';
	if (lower === 'arrowleft' || lower === 'left') return '←';
	if (lower === 'arrowright' || lower === 'right') return '→';
	return clean.length === 1 ? clean.toUpperCase() : clean;
}

function KeyCapSequence({ combo, isMac, subtle = false, sequence = false, keyColors }: { combo: string; isMac: boolean; subtle?: boolean; sequence?: boolean; keyColors?: string[] }) {
	const parts = combo
		.split('+')
		.map((part) => part.trim())
		.filter(Boolean);

	return (
		<span className="inline-flex shrink-0 items-center gap-1">
			{parts.map((part, idx) => {
				const customColor = keyColors?.[idx];
				const customStyle: React.CSSProperties | undefined = customColor
					? {
							color: customColor,
							borderColor: `color-mix(in srgb, ${customColor} 55%, transparent)`,
							backgroundColor: `color-mix(in srgb, ${customColor} 16%, var(--foreground))`,
							boxShadow: `0 0 0.5rem color-mix(in srgb, ${customColor} 28%, transparent), inset 0 -0.0625rem 0 color-mix(in srgb, ${customColor} 35%, transparent)`,
						}
					: undefined;
				return (
					<React.Fragment key={`${combo}-${idx}`}>
						{idx > 0 && (!isMac || sequence) && <span className="text-[0.625rem] font-semibold text-(--text-muted)/60">+</span>}
						<kbd
							style={customStyle}
							className={`inline-flex min-w-[1.5rem] items-center justify-center rounded-lg border px-1.5 py-0.5 font-mono text-[0.6875rem] font-semibold leading-none ${
								customColor
									? ''
									: subtle
										? 'border-(--accent)/25 bg-(--accent)/10 text-(--accent)'
										: 'border-(--border)/18 bg-(--foreground)/85 text-(--text) shadow-[inset_0_-0.0625rem_0_color-mix(in_srgb,var(--border)_20%,transparent)]'
							}`}>
							{formatKeyCap(part, isMac)}
						</kbd>
					</React.Fragment>
				);
			})}
		</span>
	);
}

export interface ShortcutHelpModalProps {
	isOpen: boolean;
	onClose: () => void;
	shortcuts: Array<ShortcutItem | ResolvedShortcutItem>;
	altMirror?: boolean;
	showAltMirror?: boolean;
	title?: string;
	subtitle?: string;
}

export function ShortcutHelpModal({ isOpen, onClose, shortcuts, altMirror = true, showAltMirror = true, title, subtitle }: ShortcutHelpModalProps) {
	const { t } = useSafeLocale();
	const { platform } = useSafePlatform();
	const isMac = platform === 'macos';
	const [query, setQuery] = useState('');

	useEffect(() => {
		if (!isOpen) {
			setQuery('');
			return;
		}
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [isOpen, onClose]);

	const grouped = useMemo(() => {
		const q = query.trim().toLowerCase();
		const groups = new Map<string, Array<ShortcutItem | ResolvedShortcutItem>>();

		for (const item of shortcuts) {
			if (item.disabled) continue;
			const resolved = item as ResolvedShortcutItem;
			const desc = t(item.description);
			const categoryLabel =
				item.category ??
				(item.scope === 'universal' ? t('common.shortcuts.category.universal') : t('common.shortcuts.category.custom'));

			if (q) {
				const haystack = [desc, item.key, resolved.altMirrorKey ?? '', ...(item.aliases ?? []), categoryLabel].join(' ').toLowerCase();
				if (!haystack.includes(q)) continue;
			}

			const existing = groups.get(categoryLabel) ?? [];
			existing.push(item);
			groups.set(categoryLabel, existing);
		}

		return Array.from(groups.entries());
	}, [query, shortcuts, t]);

	return (
		<AnimatePresence>
			{isOpen && (
				<motion.div
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
					onClick={onClose}>
					<motion.div
						role="dialog"
						aria-modal="true"
						aria-label={title ?? t('common.shortcuts.title')}
						initial={{ opacity: 0, scale: 0.96, y: 12 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={{ opacity: 0, scale: 0.96, y: 12 }}
						transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
						onClick={(e) => e.stopPropagation()}
						className="xrx-overlay-surface flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-(--border)/15 bg-(--foreground) shadow-2xl"
						style={{ padding: 'var(--ui-gap)', gap: 'calc(var(--ui-gap) * 0.85)' }}>
						<div className="flex items-start justify-between gap-3">
							<div className="flex items-center gap-3">
								<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-(--accent)/30 bg-(--accent)/15 text-(--accent)">
									<Keyboard className="h-5 w-5" />
								</div>
								<div>
									<h2 className="text-lg font-bold text-(--text)" style={{ fontFamily: 'var(--font-fredoka)' }}>
										{title ?? t('common.shortcuts.title')}
									</h2>
									<p className="text-xs text-(--text-muted)">{subtitle ?? t('common.shortcuts.subtitle')}</p>
								</div>
							</div>
							<button
								type="button"
								onClick={onClose}
								aria-label={t('common.close')}
								className="cursor-pointer rounded-full border border-(--border)/10 bg-(--background)/60 p-1.5 text-(--text-muted) transition-colors hover:text-(--text)">
								<X className="h-4 w-4" />
							</button>
						</div>

						{altMirror && showAltMirror && (
							<div className="flex items-center gap-2 rounded-2xl border border-(--accent)/25 bg-(--accent)/8 px-3.5 py-2 text-xs text-(--text-muted)">
								<Sparkles className="h-3.5 w-3.5 shrink-0 text-(--accent)" />
								<span>{t('common.shortcuts.altMirrorHint')}</span>
							</div>
						)}

						<div className="relative">
							<Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-(--text-muted)" />
							<input
								type="search"
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								placeholder={t('common.shortcuts.searchPlaceholder')}
								aria-label={t('common.shortcuts.searchPlaceholder')}
								className="w-full rounded-xl border border-(--border)/15 bg-(--background)/65 py-2 pl-9 pr-3 text-xs text-(--text) placeholder:text-(--text-muted) outline-none transition-colors focus:border-(--accent)"
							/>
						</div>

						<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
							{grouped.length === 0 ? (
								<div className="py-6 text-center text-xs text-(--text-muted)">{t('common.shortcuts.empty')}</div>
							) : (
								grouped.map(([category, items]) => (
									<div key={category} className="flex flex-col gap-1.5">
										<div className="px-1 text-[0.6875rem] font-bold uppercase tracking-wider text-(--text-muted)">{category}</div>
										{items.map((item) => {
											const Icon = item.icon;
											const resolved = item as ResolvedShortcutItem;
											const trigger = item.onTrigger ?? item.action;
											const mirrorKey = altMirror && showAltMirror ? resolved.altMirrorKey : undefined;

											const rowContent = (
												<>
													<div className="flex min-w-0 items-center gap-2.5">
														{Icon && <Icon className="h-4 w-4 shrink-0 text-(--accent)" />}
														<span className="truncate text-sm text-(--text)">{t(item.description)}</span>
													</div>
													<div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
														<KeyCapSequence combo={item.key} isMac={isMac} sequence={item.sequence} keyColors={item.keyColors} />
														{mirrorKey && (
															<>
																<span className="text-[0.625rem] font-medium text-(--text-muted)/70">{t('common.shortcuts.or')}</span>
																<KeyCapSequence combo={mirrorKey} isMac={isMac} subtle />
															</>
														)}
													</div>
												</>
											);

											if (trigger) {
												return (
													<button
														key={`${item.key}-${item.description}`}
														type="button"
														onClick={() => {
															onClose();
															trigger();
														}}
														className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-(--border)/10 bg-(--background)/55 px-3.5 py-2.5 text-left transition-colors hover:border-(--accent)/35 hover:bg-(--background)/85">
														{rowContent}
													</button>
												);
											}

											return (
												<div
													key={`${item.key}-${item.description}`}
													className="flex items-center justify-between gap-3 rounded-2xl border border-(--border)/10 bg-(--background)/55 px-3.5 py-2.5">
													{rowContent}
												</div>
											);
										})}
									</div>
								))
							)}
						</div>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
