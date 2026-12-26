/** @format */

'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Keyboard, X } from 'lucide-react';
import React, { useEffect } from 'react';
import { useOptionalDictionary } from './DictionaryProvider';

export interface ShortcutItem {
	key: string;
	description: string;
	icon?: React.ElementType;
	category?: string;
}

export function ShortcutHelpModal({ isOpen, onClose, shortcuts, title, subtitle }: { isOpen: boolean; onClose: () => void; shortcuts: ShortcutItem[]; title?: string; subtitle?: string }) {
	const { t } = useOptionalDictionary();

	useEffect(() => {
		if (!isOpen) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [isOpen, onClose]);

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
						initial={{ opacity: 0, scale: 0.96, y: 12 }}
						animate={{ opacity: 1, scale: 1, y: 0 }}
						exit={{ opacity: 0, scale: 0.96, y: 12 }}
						transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
						onClick={(e) => e.stopPropagation()}
						className="xrx-overlay-surface flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-(--border)/15 bg-(--foreground)/95 shadow-2xl backdrop-blur-xl"
						style={{ padding: 'var(--ui-gap)', gap: 'var(--ui-gap)' }}>
						<div className="flex items-start justify-between gap-3">
							<div className="flex items-center gap-3">
								<div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-(--accent)/30 bg-(--accent)/15 text-(--accent)">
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

						<div className="flex flex-col gap-2 overflow-y-auto pr-1">
							{shortcuts.map((item) => {
								const Icon = item.icon;
								return (
									<div key={`${item.key}-${item.description}`} className="flex items-center justify-between gap-3 rounded-2xl border border-(--border)/10 bg-(--background)/55 px-3.5 py-2.5">
										<div className="flex min-w-0 items-center gap-2.5">
											{Icon && <Icon className="h-4 w-4 shrink-0 text-(--accent)" />}
											<span className="truncate text-sm text-(--text)">{t(item.description)}</span>
										</div>
										<kbd className="shrink-0 rounded-lg border border-(--border)/15 bg-(--foreground)/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-(--text-muted)">{item.key}</kbd>
									</div>
								);
							})}
						</div>
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
