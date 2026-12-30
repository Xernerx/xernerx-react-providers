/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';

interface TrackedTaskState {
	id: string;
	label: string;
	startedAt: number;
	completedAt: number | null;
	manualProgress: number | null;
	meta?: string;
	failed: boolean;
}

export interface RefreshTaskSnapshot {
	id: string;
	label: string;
	status: 'running' | 'done' | 'error';
	progress: number;
	startedAt: number;
	completedAt: number | null;
	elapsedMs: number;
	meta?: string;
}

export interface RefreshContextValue {
	isRefreshing: boolean;
	activeCount: number;
	completedTasks: number;
	totalTasks: number;
	progress: number;
	tasks: RefreshTaskSnapshot[];
	lastTasks: RefreshTaskSnapshot[];
	beginRefresh: (label?: string, meta?: string) => string;
	updateRefreshProgress: (token: string, progress0to1: number, meta?: string) => void;
	endRefresh: (token: string, failed?: boolean, meta?: string) => void;
	trackRefresh: <T>(work: Promise<T> | (() => Promise<T>), label?: string, meta?: string) => Promise<T>;
	registerRefreshHandler: (id: string, handler: () => unknown | Promise<unknown>) => () => void;
	triggerRefresh: () => Promise<void>;
}

export interface RefreshProviderProps {
	/** Optional fallback callback invoked when `triggerRefresh()` runs with no registered handlers (e.g. `() => router.refresh()` in Next.js) */
	onFallbackRefresh?: () => unknown | Promise<unknown>;
	/** Custom DOM event dispatched on `window` when `triggerRefresh()` runs (default `'xernerx:refresh'`) */
	eventName?: string;
	children: React.ReactNode;
}

const MIN_VISIBLE_SPIN_MS = 450;
const COMPLETE_HOLD_MS = 280;
const TRICKLE_INTERVAL_MS = 65;

const inFlightRequests = new Map<string, Promise<unknown>>();
const sharedJsonCache = new Map<string, { data: unknown; expiresAt: number }>();

/** Deduplicates concurrent async requests sharing the same key so parallel widgets share one in-flight promise. */
export function dedupeInFlight<T>(key: string, work: () => Promise<T>): Promise<T> {
	const existing = inFlightRequests.get(key) as Promise<T> | undefined;
	if (existing) return existing;

	let promise: Promise<T>;
	try {
		promise = Promise.resolve(work()).finally(() => {
			if (inFlightRequests.get(key) === promise) {
				inFlightRequests.delete(key);
			}
		});
	} catch (error) {
		return Promise.reject(error);
	}

	inFlightRequests.set(key, promise);
	return promise;
}

/** Fetches JSON with short-lived in-memory TTL caching and automatic in-flight deduplication (pass `force = true` on background refresh). */
export async function fetchSharedJson<T = unknown>(url: string, init?: RequestInit, ttlMs = 15_000, force = false): Promise<T | null> {
	const now = Date.now();
	if (!force && ttlMs > 0) {
		const cached = sharedJsonCache.get(url);
		if (cached && cached.expiresAt > now) {
			return cached.data as T;
		}
	}
	return dedupeInFlight<T | null>(`shared-json:${url}`, async () => {
		const res = await fetch(url, init);
		if (!res.ok) return null;
		const data = (await res.json()) as T;
		if (ttlMs > 0) {
			sharedJsonCache.set(url, { data, expiresAt: Date.now() + ttlMs });
		}
		return data;
	});
}

/** Invalidates cached entries created by `fetchSharedJson` (all entries when `urlSubstring` is omitted). */
export function invalidateSharedJson(urlSubstring?: string): void {
	if (!urlSubstring) {
		sharedJsonCache.clear();
		return;
	}
	for (const key of sharedJsonCache.keys()) {
		if (key.includes(urlSubstring)) sharedJsonCache.delete(key);
	}
}

const RefreshContext = createContext<RefreshContextValue | null>(null);

const NOOP_REFRESH_CONTEXT: RefreshContextValue = {
	isRefreshing: false,
	activeCount: 0,
	completedTasks: 0,
	totalTasks: 0,
	progress: 0,
	tasks: [],
	lastTasks: [],
	beginRefresh: () => '',
	updateRefreshProgress: () => {},
	endRefresh: () => {},
	trackRefresh: async <T,>(work: Promise<T> | (() => Promise<T>)) => (typeof work === 'function' ? await work() : await work),
	registerRefreshHandler: () => () => {},
	triggerRefresh: async () => {},
};

function computeBatchMetrics(
	tasks: Map<string, TrackedTaskState>,
	now: number
): {
	activeCount: number;
	completedTasks: number;
	totalTasks: number;
	progress: number;
	snapshots: RefreshTaskSnapshot[];
} {
	const totalTasks = tasks.size;
	if (totalTasks === 0) {
		return { activeCount: 0, completedTasks: 0, totalTasks: 0, progress: 0, snapshots: [] };
	}

	let completedTasks = 0;
	let activeCount = 0;
	let sumRatio = 0;
	const snapshots: RefreshTaskSnapshot[] = [];

	tasks.forEach((task) => {
		if (task.completedAt !== null) {
			completedTasks += 1;
			sumRatio += 1;
			snapshots.push({
				id: task.id,
				label: task.label,
				status: task.failed ? 'error' : 'done',
				progress: 100,
				startedAt: task.startedAt,
				completedAt: task.completedAt,
				elapsedMs: Math.max(0, task.completedAt - task.startedAt),
				meta: task.meta,
			});
			return;
		}
		activeCount += 1;
		const elapsedMs = Math.max(0, now - task.startedAt);
		let ratio: number;
		if (task.manualProgress !== null) {
			ratio = Math.max(0.05, Math.min(0.95, task.manualProgress));
		} else {
			// Smooth asymptotic curve approaching 0.88 while waiting on network I/O
			const estimated = 0.08 + 0.8 * (1 - Math.exp(-elapsedMs / 850));
			ratio = Math.min(0.88, estimated);
		}
		sumRatio += ratio;
		snapshots.push({
			id: task.id,
			label: task.label,
			status: 'running',
			progress: Math.max(6, Math.min(96, Math.round(ratio * 100))),
			startedAt: task.startedAt,
			completedAt: null,
			elapsedMs,
			meta: task.meta,
		});
	});

	if (activeCount === 0) {
		return { activeCount: 0, completedTasks: totalTasks, totalTasks, progress: 100, snapshots };
	}

	const rawPct = Math.round((sumRatio / totalTasks) * 100);
	return {
		activeCount,
		completedTasks,
		totalTasks,
		progress: Math.max(6, Math.min(96, rawPct)),
		snapshots,
	};
}

export function RefreshProvider({ onFallbackRefresh, eventName = 'xernerx:refresh', children }: RefreshProviderProps) {
	const batchTasksRef = useRef<Map<string, TrackedTaskState>>(new Map());
	const handlersRef = useRef<Map<string, () => unknown | Promise<unknown>>>(new Map());
	const fallbackRef = useRef(onFallbackRefresh);
	const tokenSeqRef = useRef(0);
	const batchStartedAtRef = useRef(0);
	const peakProgressRef = useRef(0);
	const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const trickleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

	useEffect(() => {
		fallbackRef.current = onFallbackRefresh;
	}, [onFallbackRefresh]);

	const [isRefreshing, setIsRefreshing] = useState(false);
	const [activeCount, setActiveCount] = useState(0);
	const [completedTasks, setCompletedTasks] = useState(0);
	const [totalTasks, setTotalTasks] = useState(0);
	const [progress, setProgress] = useState(0);
	const [tasks, setTasks] = useState<RefreshTaskSnapshot[]>([]);
	const [lastTasks, setLastTasks] = useState<RefreshTaskSnapshot[]>([]);

	const clearTimers = useCallback(() => {
		if (stopTimerRef.current) {
			clearTimeout(stopTimerRef.current);
			stopTimerRef.current = null;
		}
		if (trickleTimerRef.current) {
			clearInterval(trickleTimerRef.current);
			trickleTimerRef.current = null;
		}
	}, []);

	useEffect(() => clearTimers, [clearTimers]);

	const syncMetricsState = useCallback(() => {
		const metrics = computeBatchMetrics(batchTasksRef.current, Date.now());
		// Keep percentage monotonic within a single batch unless new tasks significantly expand denominator
		const effectivePct = metrics.activeCount === 0 ? 100 : metrics.progress >= peakProgressRef.current ? metrics.progress : Math.max(metrics.progress, peakProgressRef.current - 8);
		peakProgressRef.current = effectivePct;

		setActiveCount(metrics.activeCount);
		setCompletedTasks(metrics.completedTasks);
		setTotalTasks(metrics.totalTasks);
		setProgress(effectivePct);
		setTasks(metrics.snapshots);
		return metrics;
	}, []);

	const ensureTrickleRunning = useCallback(() => {
		if (trickleTimerRef.current) return;
		trickleTimerRef.current = setInterval(() => {
			const metrics = syncMetricsState();
			if (metrics.activeCount === 0 && trickleTimerRef.current) {
				clearInterval(trickleTimerRef.current);
				trickleTimerRef.current = null;
			}
		}, TRICKLE_INTERVAL_MS);
	}, [syncMetricsState]);

	const beginRefresh = useCallback(
		(label = 'sync', meta?: string): string => {
			if (stopTimerRef.current) {
				clearTimeout(stopTimerRef.current);
				stopTimerRef.current = null;
				const hasInFlight = Array.from(batchTasksRef.current.values()).some((t) => t.completedAt === null);
				if (!hasInFlight) {
					batchTasksRef.current.clear();
					peakProgressRef.current = 0;
				}
			}

			if (batchTasksRef.current.size === 0) {
				batchStartedAtRef.current = Date.now();
				peakProgressRef.current = 0;
			}

			const token = `${label}:${++tokenSeqRef.current}`;
			batchTasksRef.current.set(token, {
				id: token,
				label,
				startedAt: Date.now(),
				completedAt: null,
				manualProgress: null,
				meta,
				failed: false,
			});

			setIsRefreshing(true);
			syncMetricsState();
			ensureTrickleRunning();
			return token;
		},
		[syncMetricsState, ensureTrickleRunning]
	);

	const updateRefreshProgress = useCallback(
		(token: string, progress0to1: number, meta?: string) => {
			const entry = batchTasksRef.current.get(token);
			if (!entry || entry.completedAt !== null) return;
			entry.manualProgress = Math.max(0, Math.min(1, progress0to1));
			if (meta !== undefined) entry.meta = meta;
			syncMetricsState();
		},
		[syncMetricsState]
	);

	const endRefresh = useCallback(
		(token: string, failed = false, meta?: string) => {
			if (!token) return;
			const entry = batchTasksRef.current.get(token);
			if (!entry || entry.completedAt !== null) return;

			entry.completedAt = Date.now();
			entry.manualProgress = 1;
			entry.failed = failed;
			if (meta !== undefined) entry.meta = meta;
			const metrics = syncMetricsState();
			if (metrics.activeCount > 0) return;

			setLastTasks(metrics.snapshots);

			if (trickleTimerRef.current) {
				clearInterval(trickleTimerRef.current);
				trickleTimerRef.current = null;
			}

			const elapsed = Date.now() - batchStartedAtRef.current;
			const waitMs = Math.max(COMPLETE_HOLD_MS, MIN_VISIBLE_SPIN_MS - elapsed);
			if (stopTimerRef.current) {
				clearTimeout(stopTimerRef.current);
			}
			stopTimerRef.current = setTimeout(() => {
				stopTimerRef.current = null;
				const stillInFlight = Array.from(batchTasksRef.current.values()).some((t) => t.completedAt === null);
				if (!stillInFlight) {
					batchTasksRef.current.clear();
					peakProgressRef.current = 0;
					setIsRefreshing(false);
					setActiveCount(0);
					setCompletedTasks(0);
					setTotalTasks(0);
					setProgress(0);
					setTasks([]);
				}
			}, waitMs);
		},
		[syncMetricsState]
	);

	const trackRefresh = useCallback(
		async <T,>(work: Promise<T> | (() => Promise<T>), label?: string, meta?: string): Promise<T> => {
			const token = beginRefresh(label, meta);
			let failed = false;
			try {
				return typeof work === 'function' ? await work() : await work;
			} catch (err) {
				failed = true;
				throw err;
			} finally {
				endRefresh(token, failed);
			}
		},
		[beginRefresh, endRefresh]
	);

	const registerRefreshHandler = useCallback((id: string, handler: () => unknown | Promise<unknown>) => {
		handlersRef.current.set(id, handler);
		return () => {
			handlersRef.current.delete(id);
		};
	}, []);

	const triggerRefresh = useCallback(async () => {
		if (typeof window === 'undefined') return;

		const handlers = Array.from(handlersRef.current.values());
		const externalPromises: Array<Promise<unknown>> = [];
		window.dispatchEvent(
			new CustomEvent(eventName, {
				cancelable: true,
				detail: {
					registerPromise: (p: Promise<unknown>) => {
						if (p && typeof p.then === 'function') externalPromises.push(p);
					},
				},
			})
		);

		if (handlers.length === 0 && externalPromises.length === 0) {
			await trackRefresh(async () => {
				if (fallbackRef.current) {
					await Promise.resolve(fallbackRef.current());
				}
				await new Promise((resolve) => setTimeout(resolve, 220));
			}, 'page-content-refresh');
			return;
		}

		const seqBefore = tokenSeqRef.current;
		const invokedPromises = handlers.map((fn) => {
			try {
				return Promise.resolve(fn());
			} catch (err) {
				return Promise.reject(err);
			}
		});
		const allPromises = [...invokedPromises, ...externalPromises];

		// Only allocate a fallback wrapper token if none of the handlers registered their own granular tokens synchronously
		if (tokenSeqRef.current === seqBefore) {
			await trackRefresh(async () => {
				await Promise.allSettled(allPromises);
			}, 'universal-refresh');
			return;
		}

		await Promise.allSettled(allPromises);
	}, [trackRefresh, eventName]);

	const value = useMemo<RefreshContextValue>(
		() => ({
			isRefreshing,
			activeCount,
			completedTasks,
			totalTasks,
			progress,
			tasks,
			lastTasks,
			beginRefresh,
			updateRefreshProgress,
			endRefresh,
			trackRefresh,
			registerRefreshHandler,
			triggerRefresh,
		}),
		[isRefreshing, activeCount, completedTasks, totalTasks, progress, tasks, lastTasks, beginRefresh, updateRefreshProgress, endRefresh, trackRefresh, registerRefreshHandler, triggerRefresh]
	);

	return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

/** Reads the active `RefreshProvider` context (returns a safe no-op object outside a provider). */
export function useRefresh(): RefreshContextValue {
	return useContext(RefreshContext) || NOOP_REFRESH_CONTEXT;
}

/** Returns the active `RefreshProvider` context or `null` when rendered outside a provider. */
export function useSafeRefresh(): RefreshContextValue | null {
	return useContext(RefreshContext);
}

/** Registers a page or widget background revalidation callback invoked whenever universal refresh is triggered. */
export function useUniversalRefresh(handler: () => unknown | Promise<unknown>, enabled = true): void {
	const ctx = useContext(RefreshContext);
	const id = useId();
	const handlerRef = useRef(handler);

	useEffect(() => {
		handlerRef.current = handler;
	}, [handler]);

	useEffect(() => {
		if (!ctx || !enabled) return;
		return ctx.registerRefreshHandler(id, () => handlerRef.current());
	}, [ctx, enabled, id]);
}
