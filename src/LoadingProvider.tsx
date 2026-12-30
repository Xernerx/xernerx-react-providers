/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export interface LoadingRenderProps {
	isLoading: boolean;
	message?: string;
	activeLoaders: string[];
}

export type LoadingFallback = React.ReactNode | ((props: LoadingRenderProps) => React.ReactNode);

export interface LoadingContextValue {
	isLoading: boolean;
	message?: string;
	activeLoaders: string[];
	setLoading: (loading: boolean, message?: string) => void;
	registerLoader: (id: string, message?: string) => void;
	unregisterLoader: (id: string) => void;
}

const LoadingContext = createContext<LoadingContextValue | null>(null);

export interface LoadingProviderProps {
	/** Changing pathname automatically clears manual loading state (named loaders persist). */
	pathname?: string;
	/** Custom global loading UI rendered seamlessly while loading is active. */
	renderLoading?: LoadingFallback;
	/** Delay in ms before displaying `renderLoading` to avoid flashes on fast loads (default `0`). */
	delay?: number;
	/** Minimum duration in ms to keep `renderLoading` visible once displayed (default `0`). */
	minDuration?: number;
	children: React.ReactNode;
}

export function LoadingProvider({ pathname, renderLoading, delay = 0, minDuration = 0, children }: LoadingProviderProps) {
	const [manualLoading, setManualLoading] = useState(false);
	const [manualMessage, setManualMessage] = useState<string | undefined>(undefined);

	const loadersRef = useRef<Map<string, string | undefined>>(new Map());
	const [activeLoaders, setActiveLoaders] = useState<string[]>([]);
	const [loaderMessage, setLoaderMessage] = useState<string | undefined>(undefined);

	const isLoading = manualLoading || activeLoaders.length > 0;
	const message = manualMessage || loaderMessage;

	const [isOverlayVisible, setIsOverlayVisible] = useState(false);
	const shownAtRef = useRef<number | null>(null);

	useEffect(() => {
		setManualLoading(false);
		setManualMessage(undefined);
	}, [pathname]);

	useEffect(() => {
		if (!renderLoading) {
			setIsOverlayVisible(false);
			shownAtRef.current = null;
			return;
		}

		if (isLoading) {
			if (isOverlayVisible) return;
			if (delay <= 0) {
				shownAtRef.current = Date.now();
				setIsOverlayVisible(true);
				return;
			}
			const timer = window.setTimeout(() => {
				shownAtRef.current = Date.now();
				setIsOverlayVisible(true);
			}, delay);
			return () => window.clearTimeout(timer);
		}

		if (!isOverlayVisible) return;
		const elapsed = shownAtRef.current !== null ? Date.now() - shownAtRef.current : minDuration;
		const remaining = Math.max(0, minDuration - elapsed);
		if (remaining <= 0) {
			shownAtRef.current = null;
			setIsOverlayVisible(false);
			return;
		}
		const timer = window.setTimeout(() => {
			shownAtRef.current = null;
			setIsOverlayVisible(false);
		}, remaining);
		return () => window.clearTimeout(timer);
	}, [isLoading, isOverlayVisible, delay, minDuration, renderLoading]);

	const syncLoadersState = useCallback(() => {
		setActiveLoaders(Array.from(loadersRef.current.keys()));
		let latestMsg: string | undefined;
		loadersRef.current.forEach((msg) => {
			if (msg) latestMsg = msg;
		});
		setLoaderMessage(latestMsg);
	}, []);

	const registerLoader = useCallback(
		(id: string, msg?: string) => {
			loadersRef.current.set(id, msg);
			syncLoadersState();
		},
		[syncLoadersState]
	);

	const unregisterLoader = useCallback(
		(id: string) => {
			if (loadersRef.current.delete(id)) {
				syncLoadersState();
			}
		},
		[syncLoadersState]
	);

	const setLoading = useCallback((loading: boolean, msg?: string) => {
		setManualLoading(loading);
		setManualMessage(loading ? msg : undefined);
	}, []);

	const value = useMemo<LoadingContextValue>(
		() => ({
			isLoading,
			message,
			activeLoaders,
			setLoading,
			registerLoader,
			unregisterLoader,
		}),
		[isLoading, message, activeLoaders, setLoading, registerLoader, unregisterLoader]
	);

	const overlay =
		renderLoading && isOverlayVisible
			? typeof renderLoading === 'function'
				? renderLoading({ isLoading: true, message, activeLoaders })
				: renderLoading
			: null;

	return (
		<LoadingContext.Provider value={value}>
			{children}
			{overlay}
		</LoadingContext.Provider>
	);
}

const NOOP_LOADING: LoadingContextValue = {
	isLoading: false,
	message: undefined,
	activeLoaders: [],
	setLoading: () => {},
	registerLoader: () => {},
	unregisterLoader: () => {},
};

export function useLoading(): LoadingContextValue {
	return useContext(LoadingContext) ?? NOOP_LOADING;
}

export function useSafeLoading(): LoadingContextValue | null {
	return useContext(LoadingContext);
}
