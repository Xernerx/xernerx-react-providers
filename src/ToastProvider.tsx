/** @format */

'use client';

import { AlertCircle, Check, CheckCircle2, Copy, Loader2, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useOptionalDictionary } from './DictionaryProvider';
import { useEffectiveAlignment } from './ThemeProvider';
import { ToastItem, formatErrorPayload } from './ToastItem';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
	id: string;
	title: string;
	description?: string;
	type?: ToastType;
	duration?: number;
	createdAt?: number;
	action?: {
		label: string;
		onClick: () => void;
	};
}

export interface ToastContextValue {
	toast: (toast: Omit<Toast, 'id'>) => void;
	dismiss: (id: string) => void;
	remind: (dirty: boolean, onSave?: () => void, onReset?: () => void, isSaving?: boolean) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
	const { t } = useOptionalDictionary();
	const { isRightAligned } = useEffectiveAlignment();
	const [toasts, setToasts] = useState<Toast[]>([]);
	const [isStackHovered, setIsStackHovered] = useState(false);
	const [inspectedError, setInspectedError] = useState<Toast | null>(null);
	const [modalCopied, setModalCopied] = useState(false);

	const [reminder, setReminder] = useState<{
		dirty: boolean;
		onSave?: () => void;
		onReset?: () => void;
		isSaving?: boolean;
	}>({ dirty: false });
	const [shake, setShake] = useState(false);

	useEffect(() => {
		if (!reminder.dirty) return;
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
	}, [reminder.dirty]);

	useEffect(() => {
		if (!reminder.dirty || reminder.isSaving) return;
		const handleKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key === 's' || e.key === 'S')) {
				e.preventDefault();
				reminder.onSave?.();
			} else if (e.altKey && (e.key === 'r' || e.key === 'R')) {
				e.preventDefault();
				reminder.onReset?.();
			}
		};
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, [reminder]);

	const toast = useCallback((newToast: Omit<Toast, 'id'>) => {
		const id = Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
		setToasts((prev) => [{ ...newToast, id, createdAt: Date.now() }, ...prev.slice(0, 14)]);
	}, []);

	const dismiss = useCallback((id: string) => {
		setToasts((prev) => prev.filter((item) => item.id !== id));
	}, []);

	const clearAllToasts = useCallback(() => {
		setToasts([]);
		setIsStackHovered(false);
	}, []);

	const remind = useCallback((dirty: boolean, onSave?: () => void, onReset?: () => void, isSaving?: boolean) => {
		setReminder({ dirty, onSave, onReset, isSaving });
	}, []);

	const contextValue = React.useMemo<ToastContextValue>(() => ({ toast, dismiss, remind }), [toast, dismiss, remind]);

	const handleCopyModalError = () => {
		if (!inspectedError) return;
		const route = typeof window !== 'undefined' ? window.location.href : '';
		const fullText = formatErrorPayload(inspectedError.title, inspectedError.description, route, inspectedError.createdAt);
		void navigator.clipboard?.writeText(fullText);
		setModalCopied(true);
		setTimeout(() => setModalCopied(false), 2000);
	};

	return (
		<ToastContext.Provider value={contextValue}>
			{children}

			{toasts.length > 0 && (
				<div
					onMouseEnter={() => setIsStackHovered(true)}
					onMouseLeave={() => setIsStackHovered(false)}
					className={`fixed left-4 right-4 z-[9999] flex flex-col transition-all duration-300 sm:w-[380px] ${
						isRightAligned ? 'sm:right-auto' : 'sm:left-auto'
					} ${isStackHovered ? 'max-h-[80dvh] overflow-y-auto overflow-x-hidden pr-1 pt-2' : 'overflow-visible pt-7'}`}
					style={{
						bottom: 'calc(var(--ui-gap) + env(safe-area-inset-bottom, 0px))',
						...(isRightAligned ? { left: 'calc(var(--ui-gap) + env(safe-area-inset-left, 0px))' } : { right: 'calc(var(--ui-gap) + env(safe-area-inset-right, 0px))' }),
						gap: isStackHovered ? 'calc(var(--ui-gap) * 0.65)' : '0px',
					}}>
					<AnimatePresence>
						{isStackHovered && toasts.length > 1 && (
							<motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} className={`flex items-center ${isRightAligned ? 'justify-start' : 'justify-end'}`}>
								<button
									type="button"
									onClick={clearAllToasts}
									className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-(--border)/15 bg-(--foreground)/90 px-3 py-1 text-xs font-semibold text-(--text-muted) shadow-md backdrop-blur-md transition-colors hover:border-(--accent)/40 hover:text-(--text)">
									<Trash2 size={12} />
									{t('common.toastprovider.clearAll', { count: toasts.length })}
								</button>
							</motion.div>
						)}
					</AnimatePresence>

					<div className="relative flex w-full flex-col" style={{ gap: isStackHovered ? 'calc(var(--ui-gap) * 0.65)' : '0px' }}>
						<AnimatePresence initial={false}>
							{toasts.map((item, index) => (
								<ToastItem
									key={item.id}
									toast={item}
									index={index}
									totalCount={toasts.length}
									isStackHovered={isStackHovered}
									isPaused={isStackHovered || Boolean(inspectedError)}
									onDismiss={dismiss}
									onInspectError={(errToast) => setInspectedError(errToast)}
								/>
							))}
						</AnimatePresence>
					</div>
				</div>
			)}

			<AnimatePresence>
				{inspectedError && (
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
						onClick={() => setInspectedError(null)}>
						<motion.div
							initial={{ opacity: 0, scale: 0.95, y: 12 }}
							animate={{ opacity: 1, scale: 1, y: 0 }}
							exit={{ opacity: 0, scale: 0.95, y: 12 }}
							onClick={(e) => e.stopPropagation()}
							className="flex w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-(--border)/15 bg-(--foreground) shadow-2xl"
							style={{ padding: 'var(--ui-gap)', gap: 'var(--ui-gap)' }}>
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

							<div className="flex max-h-[50dvh] flex-col gap-3 overflow-auto rounded-2xl border border-(--border)/10 bg-(--background)/70 p-4">
								<pre className="m-0 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-(--text)">
									{formatErrorPayload(inspectedError.title, inspectedError.description, typeof window !== 'undefined' ? window.location.href : undefined, inspectedError.createdAt)}
								</pre>
							</div>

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
				{reminder.dirty && (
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
						style={{ bottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))' }}>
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
								className="flex cursor-pointer items-center gap-2 rounded-2xl bg-(--accent) px-5 py-2.5 text-sm font-bold text-(--accent-contrast) shadow-[0_0_15px_color-mix(in_srgb,var(--accent)_40%,transparent)] transition-colors hover:bg-(--hover-accent) disabled:cursor-not-allowed disabled:opacity-50">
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
	toast: () => {},
	dismiss: () => {},
	remind: () => {},
};

export function useToast(): ToastContextValue {
	const ctx = useContext(ToastContext);
	if (!ctx) throw new Error('useToast must be used within a ToastProvider');
	return ctx;
}

export function useOptionalToast(): ToastContextValue {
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
