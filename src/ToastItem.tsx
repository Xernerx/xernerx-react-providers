/** @format */

'use client';

import { AlertCircle, Check, CheckCircle, Copy, Eye, Info, X } from 'lucide-react';
import { motion } from 'framer-motion';
import React, { useEffect, useRef, useState } from 'react';
import { useSafeLocale } from './LocaleProvider';
import { useSafeTheme } from './ThemeProvider';
import type { XernerxShape } from './theme';
import type { Toast } from './ToastProvider';

const TOAST_SHAPES: Record<XernerxShape, string> = {
	square: 'rounded-none',
	sharp: 'rounded-[0.125rem]',
	soft: 'rounded-[0.5rem]',
	bevel: 'rounded-[0.875rem] [corner-shape:bevel]',
	chamfer: 'rounded-tl-none rounded-br-none rounded-tr-[0.875rem] rounded-bl-[0.875rem] [corner-shape:bevel]',
	rounded: 'rounded-2xl',
	deep: 'rounded-[1.5rem]',
	squircle: 'rounded-[1.25rem] [corner-shape:squircle]',
	pill: 'rounded-3xl',
};

const TOAST_INNER_SHAPES: Record<XernerxShape, string> = {
	square: 'rounded-none',
	sharp: 'rounded-[0.0625rem]',
	soft: 'rounded-[0.25rem]',
	bevel: 'rounded-[0.5rem] [corner-shape:bevel]',
	chamfer: 'rounded-tl-none rounded-br-none rounded-tr-[0.5rem] rounded-bl-[0.5rem] [corner-shape:bevel]',
	rounded: 'rounded-xl',
	deep: 'rounded-[0.875rem]',
	squircle: 'rounded-[0.75rem] [corner-shape:squircle]',
	pill: 'rounded-full',
};

export interface ParsedToastError {
	message: string;
	details?: Record<string, unknown>;
	stackCode: string;
	stackLanguage: string;
	stackLabel: string;
	hasExplicitStack: boolean;
}

export function formatStackValue(stack: Toast['stack']): { code: string; language: string; label: string } | null {
	if (stack === undefined || stack === null) return null;
	if (stack instanceof Error) {
		return {
			code: stack.stack || `${stack.name}: ${stack.message}`,
			language: 'text',
			label: 'stack.trace',
		};
	}
	if (typeof stack === 'string') {
		const trimmed = stack.trim();
		if (!trimmed) return null;
		if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
			try {
				const parsed = JSON.parse(trimmed);
				return {
					code: JSON.stringify(parsed, null, 2),
					language: 'json',
					label: 'error.json',
				};
			} catch {}
		}
		return {
			code: trimmed,
			language: 'text',
			label: 'stack.trace',
		};
	}
	if (typeof stack === 'object') {
		try {
			return {
				code: JSON.stringify(stack, null, 2),
				language: 'json',
				label: 'error.json',
			};
		} catch {
			return {
				code: String(stack),
				language: 'text',
				label: 'stack.trace',
			};
		}
	}
	return null;
}

export function parseToastError(toast: Toast, route?: string): ParsedToastError {
	const rawDescription = toast.description?.trim() || '';
	let parsedDetails: Record<string, unknown> | undefined;
	if (rawDescription.startsWith('{') && rawDescription.endsWith('}')) {
		try {
			const candidate = JSON.parse(rawDescription);
			if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
				parsedDetails = candidate as Record<string, unknown>;
			}
		} catch {}
	}

	const extractedFromDetails =
		parsedDetails &&
		(['message', 'reason', 'error', 'detail']
			.map((key) => parsedDetails?.[key])
			.find((val) => typeof val === 'string' && val.trim().length > 0) as string | undefined);

	const errorInstanceMessage = toast.stack instanceof Error && toast.stack.message ? toast.stack.message : undefined;
	const message =
		toast.message?.trim() ||
		(!parsedDetails && rawDescription ? rawDescription : undefined) ||
		extractedFromDetails ||
		errorInstanceMessage ||
		toast.title;

	const explicitStack = formatStackValue(toast.stack);
	if (explicitStack) {
		return {
			message,
			details: parsedDetails,
			stackCode: explicitStack.code,
			stackLanguage: explicitStack.language,
			stackLabel: explicitStack.label,
			hasExplicitStack: true,
		};
	}

	if (parsedDetails) {
		return {
			message,
			details: parsedDetails,
			stackCode: JSON.stringify(parsedDetails, null, 2),
			stackLanguage: 'json',
			stackLabel: 'details.json',
			hasExplicitStack: true,
		};
	}

	return {
		message,
		details: undefined,
		stackCode: formatErrorPayload(toast.title, toast.message ?? toast.description, route, toast.createdAt, toast.stack),
		stackLanguage: 'text',
		stackLabel: 'diagnostic.log',
		hasExplicitStack: false,
	};
}

export function formatErrorPayload(title: string, description?: string, route?: string, createdAt?: number, stack?: Toast['stack']): string {
	let formattedDesc = description || '';
	if (formattedDesc) {
		try {
			const parsed = JSON.parse(formattedDesc);
			formattedDesc = JSON.stringify(parsed, null, 2);
		} catch {}
	}
	const formattedStack = formatStackValue(stack);
	const lines = [`Error: ${title}`];
	if (formattedDesc) lines.push(`Message:\n${formattedDesc}`);
	if (formattedStack) lines.push(`Stack:\n${formattedStack.code}`);
	if (route) lines.push(`Location: ${route}`);
	if (createdAt) lines.push(`Timestamp: ${new Date(createdAt).toISOString()}`);
	return lines.join('\n\n');
}

const TOAST_SPRING = { type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.85 };
const TOAST_EXIT_TRANSITION = { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };
const TOAST_BODY_IN = { duration: 0.22, delay: 0.04, ease: [0.22, 1, 0.36, 1] as const };
const TOAST_BODY_OUT = { duration: 0.1, ease: 'easeOut' as const };

const ToastItemInner = function ToastItem({
	toast,
	index,
	totalCount,
	isStackHovered,
	isPaused,
	stackDirection = 'up',
	expandedTopY = 0,
	collapsedTopY = 0,
	collapsedHeight,
	expandedHeight,
	isCompressed = false,
	isCompact = false,
	isActive = false,
	compactHeight = 38,
	stackZIndex,
	dockDistance = null,
	dockOrigin = 'right',
	onActivate,
	onMeasureHeight,
	onDismiss,
	onInspectError,
}: {
	toast: Toast;
	index: number;
	totalCount: number;
	isStackHovered: boolean;
	isPaused: boolean;
	stackDirection?: 'up' | 'down';
	expandedTopY?: number;
	collapsedTopY?: number;
	collapsedHeight?: number;
	expandedHeight?: number;
	isCompressed?: boolean;
	isCompact?: boolean;
	isActive?: boolean;
	compactHeight?: number;
	stackZIndex?: number;
	dockDistance?: number | null;
	dockOrigin?: 'left' | 'center' | 'right';
	onActivate?: (id: string, clientY?: number, force?: boolean) => void;
	onMeasureHeight?: (id: string, height: number) => void;
	onDismiss: (id: string) => void;
	onInspectError: (toast: Toast) => void;
}) {
	const { t } = useSafeLocale();
	const { shape: themeShape } = useSafeTheme();
	const shape: XernerxShape = themeShape && themeShape in TOAST_SHAPES ? themeShape : 'squircle';
	const surfaceShapeClass = TOAST_SHAPES[shape];
	const innerShapeClass = TOAST_INNER_SHAPES[shape];
	const isError = toast.type === 'error';
	const duration = toast.duration !== undefined ? toast.duration : isError ? 6000 : 3500;
	const isPersistent = duration === 0 || !Number.isFinite(duration);

	const rootRef = useRef<HTMLDivElement>(null);
	const progressBarRef = useRef<HTMLDivElement>(null);
	const progressAnimRef = useRef<Animation | null>(null);
	const remainingRef = useRef(duration);
	const startedAtRef = useRef<number | null>(null);
	const [copied, setCopied] = useState(false);

	const isCollapsedBehind = !isStackHovered && index > 0;
	const isHiddenCollapsed = !isStackHovered && index >= 3;

	useEffect(() => {
		const el = rootRef.current;
		if (!el || !onMeasureHeight || isCompact || isCollapsedBehind) return;
		const report = () => {
			if (isCompact || isCollapsedBehind) return;
			const borderY = Math.max(0, el.offsetHeight - el.clientHeight);
			const h = el.scrollHeight + borderY;
			if (h > 0) onMeasureHeight(toast.id, Math.ceil(h));
		};
		report();
		if (typeof ResizeObserver === 'undefined') return;
		const ro = new ResizeObserver(report);
		ro.observe(el);
		return () => ro.disconnect();
	}, [toast.id, onMeasureHeight, isCompact, isCollapsedBehind]);

	// Pure GPU Web Animation API timer bar (0 React re-renders/sec, works even without @keyframes CSS reload or under reduce-motion)
	useEffect(() => {
		if (isPersistent) return;
		const bar = progressBarRef.current;
		if (!bar || typeof bar.animate !== 'function') return;
		const anim = bar.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
			duration,
			easing: 'linear',
			fill: 'forwards',
		});
		progressAnimRef.current = anim;
		if (isPaused) anim.pause();
		return () => {
			anim.cancel();
			progressAnimRef.current = null;
		};
	}, [duration, isPersistent, toast.id]);

	useEffect(() => {
		const anim = progressAnimRef.current;
		if (!anim) return;
		if (isPaused) anim.pause();
		else anim.play();
	}, [isPaused]);

	// Single setTimeout drives auto-dismiss accurately in sync with pause/resume
	useEffect(() => {
		if (isPersistent || isPaused) {
			if (startedAtRef.current !== null) {
				remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
				startedAtRef.current = null;
			}
			return;
		}
		if (remainingRef.current <= 0) {
			onDismiss(toast.id);
			return;
		}
		startedAtRef.current = Date.now();
		const timer = window.setTimeout(() => {
			remainingRef.current = 0;
			startedAtRef.current = null;
			onDismiss(toast.id);
		}, remainingRef.current);

		return () => {
			window.clearTimeout(timer);
			if (startedAtRef.current !== null) {
				remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
				startedAtRef.current = null;
			}
		};
	}, [isPersistent, isPaused, onDismiss, toast.id]);

	const handleCopyError = (e: React.MouseEvent) => {
		e.stopPropagation();
		const route = typeof window !== 'undefined' ? window.location.href : undefined;
		void navigator.clipboard?.writeText(formatErrorPayload(toast.title, toast.message ?? toast.description, route, toast.createdAt, toast.stack));
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	const previewText = toast.message ?? toast.description ?? (toast.stack instanceof Error ? toast.stack.message : undefined);

	const iconSize = 18;
	const icons = {
		success: <CheckCircle className="text-(--accent-green)" size={iconSize} />,
		error: <AlertCircle className="text-(--accent-red)" size={iconSize} />,
		warning: <AlertCircle className="text-(--accent-orange)" size={iconSize} />,
		info: <Info className="text-(--accent)" size={iconSize} />,
	};
	const progressColors = {
		success: 'bg-(--accent-green)',
		error: 'bg-(--accent-red)',
		warning: 'bg-(--accent-orange)',
		info: 'bg-(--accent)',
	};

	const icon = icons[toast.type || 'info'];
	const progressColor = progressColors[toast.type || 'info'];

	const isDown = stackDirection === 'down';
	const collapsedScale = index === 0 ? 1 : Math.max(0.86, 1 - index * 0.05);
	const collapsedOpacity = index === 0 ? 1 : index === 1 ? 0.85 : index === 2 ? 0.55 : 0;
	const targetY = isStackHovered ? expandedTopY : collapsedTopY;
	const targetScale = isStackHovered
		? dockDistance === null || dockDistance === 0
			? 1
			: isCompressed
				? Math.max(0.88, 1 - dockDistance * 0.022)
				: Math.max(0.84, 1 - dockDistance * 0.04)
		: collapsedScale;
	const dimOpacity =
		isStackHovered && dockDistance !== null && dockDistance > 0
			? isCompressed
				? Math.min(0.28, dockDistance * 0.045)
				: Math.min(0.24, dockDistance * 0.06)
			: 0;
	const originClass = isDown ? 'origin-top' : 'origin-bottom';
	const zIndex = stackZIndex ?? (isActive ? 80 : 50 - index);

	const cardHeight = isCompact ? compactHeight : isCollapsedBehind && collapsedHeight ? collapsedHeight : expandedHeight;
	const exitX = dockOrigin === 'left' ? -28 : dockOrigin === 'right' ? 28 : 0;

	return (
		<motion.div
			initial={{ opacity: 0, y: targetY + (isDown ? -24 : 24) }}
			animate={{ opacity: isHiddenCollapsed ? 0 : 1, y: targetY }}
			exit={{ opacity: 0, x: exitX, scale: 0.94, transition: TOAST_EXIT_TRANSITION }}
			transition={TOAST_SPRING}
			onMouseEnter={(e) => {
				if (isStackHovered) onActivate?.(toast.id, e.clientY);
			}}
			onClick={() => {
				if (isStackHovered && isCompact) onActivate?.(toast.id, undefined, true);
			}}
			onFocusCapture={() => {
				if (isStackHovered) onActivate?.(toast.id, undefined, true);
			}}
			className={`absolute inset-x-0 top-0 ${isCollapsedBehind ? 'pointer-events-none select-none' : 'pointer-events-auto'}`}
			style={{
				zIndex,
				visibility: isHiddenCollapsed ? 'hidden' : 'visible',
			}}>
			<motion.div
				ref={rootRef}
				initial={false}
				animate={{
					opacity: isStackHovered ? 1 : collapsedOpacity,
					scale: targetScale,
					height: cardHeight,
				}}
				transition={TOAST_SPRING}
				data-shape={shape}
				data-toast-compact={isCompact ? 'true' : undefined}
				className={`xrx-overlay-surface relative flex w-full items-start overflow-hidden border border-(--border)/15 bg-(--foreground) ${
					isHiddenCollapsed || isCompact ? '' : 'shadow-lg'
				} ${surfaceShapeClass} ${isCompact ? 'cursor-pointer' : ''} ${isStackHovered ? '' : originClass} ${
					isCollapsedBehind ? 'pointer-events-none select-none' : 'pointer-events-auto'
				}`}
				style={{
					transformOrigin: isStackHovered ? `${dockOrigin} center` : undefined,
					padding: isCompact ? '0.5625rem 0.75rem' : 'var(--ui-gap)',
					gap: isCompact ? '0.5rem' : 'calc(var(--ui-gap) * 0.75)',
				}}>
				<div className={`shrink-0 ${isCollapsedBehind ? 'opacity-0' : 'opacity-100'}`} style={{ marginTop: isCompact ? '0rem' : '0.0625rem' }}>
					{icon}
				</div>
				<div className={`min-w-0 flex-1 ${isCollapsedBehind ? 'opacity-0' : 'opacity-100'}`} style={{ paddingBottom: isCompact ? '0rem' : '0.25rem' }}>
					<div className="flex items-center justify-between gap-2">
						<h4 className={`font-bold text-(--text) ${isCompact ? 'truncate text-xs leading-[1.125rem]' : 'break-words text-sm'}`}>{toast.title}</h4>
						{!isStackHovered && index === 0 && totalCount > 1 && (
							<span className={`shrink-0 border border-(--accent)/30 bg-(--accent)/15 px-2 py-0.5 text-[0.625rem] font-bold text-(--accent) ${innerShapeClass}`}>
								{t('common.toastprovider.moreToasts', { count: totalCount - 1 })}
							</span>
						)}
					</div>

					<motion.div
						initial={false}
						animate={{ opacity: isCompact ? 0 : 1, y: isCompact ? -6 : 0 }}
						transition={isCompact ? TOAST_BODY_OUT : TOAST_BODY_IN}
						className={isCompact ? 'pointer-events-none select-none' : ''}>
						{previewText &&
							(isError ? (
								<div
									onClick={() => !isCompact && onInspectError(toast)}
									className={`mt-2 line-clamp-3 cursor-pointer break-words border border-(--accent-red)/20 bg-(--background)/60 p-2.5 text-xs leading-relaxed text-(--text-muted) transition-colors hover:border-(--accent-red)/40 ${innerShapeClass}`}>
									{previewText}
								</div>
							) : (
								<p className="mt-1 line-clamp-3 break-words text-xs text-(--text-muted)">{previewText}</p>
							))}

						{isError && (
							<div className="mt-2.5 flex flex-wrap items-center gap-2">
								<button
									type="button"
									tabIndex={isCompact || isCollapsedBehind ? -1 : undefined}
									onClick={handleCopyError}
									className={`inline-flex cursor-pointer items-center gap-1.5 border border-(--border)/15 bg-(--background)/60 px-2.5 py-1 text-[0.6875rem] font-semibold text-(--text) transition-colors hover:bg-(--background) ${innerShapeClass}`}>
									{copied ? <Check size={12} className="text-(--accent-green)" /> : <Copy size={12} />}
									{copied ? t('common.toastprovider.copiedError') : t('common.toastprovider.copyError')}
								</button>
								<button
									type="button"
									tabIndex={isCompact || isCollapsedBehind ? -1 : undefined}
									onClick={() => onInspectError(toast)}
									className={`inline-flex cursor-pointer items-center gap-1.5 border border-(--accent-red)/25 bg-(--accent-red)/10 px-2.5 py-1 text-[0.6875rem] font-semibold text-(--accent-red) transition-colors hover:bg-(--accent-red)/20 ${innerShapeClass}`}>
									<Eye size={12} />
									{t('common.toastprovider.viewFullError')}
								</button>
							</div>
						)}

						{toast.action && (
							<button
								type="button"
								tabIndex={isCompact || isCollapsedBehind ? -1 : undefined}
								onClick={() => {
									toast.action?.onClick();
									onDismiss(toast.id);
								}}
								className={`mt-3 cursor-pointer border border-(--border)/10 bg-(--background)/60 px-3.5 py-1.5 text-xs font-semibold text-(--text) transition-colors hover:bg-(--background) ${innerShapeClass}`}>
								{toast.action.label}
							</button>
						)}
					</motion.div>
				</div>

				<motion.button
					type="button"
					data-xrx-toast-dismiss=""
					initial={false}
					animate={{ opacity: isCompact || isCollapsedBehind ? 0 : 1 }}
					transition={isCompact ? TOAST_BODY_OUT : TOAST_BODY_IN}
					onClick={() => onDismiss(toast.id)}
					aria-label={t('common.close')}
					tabIndex={isCompact || isCollapsedBehind ? -1 : undefined}
					className={`shrink-0 cursor-pointer p-1 text-(--text-muted) transition-[color,background-color] duration-150 hover:bg-(--background) hover:text-(--text) ${innerShapeClass} ${
						isCompact || isCollapsedBehind ? 'pointer-events-none' : ''
					}`}>
					<X size={16} />
				</motion.button>

				{!isPersistent && (
					<div
						ref={progressBarRef}
						data-xrx-toast-progress=""
						className={`absolute bottom-0 left-0 z-20 h-[0.1875rem] origin-left ${progressColor}`}
						style={{ width: '100%' }}
					/>
				)}
				<motion.div
					aria-hidden="true"
					initial={false}
					animate={{ opacity: dimOpacity }}
					transition={TOAST_SPRING}
					className="pointer-events-none absolute inset-0 z-10 bg-black"
				/>
			</motion.div>
		</motion.div>
	);
};

export const ToastItem = React.memo(ToastItemInner);
