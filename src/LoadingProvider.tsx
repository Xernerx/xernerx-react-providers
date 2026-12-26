/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type AppBackgroundDotMode = 'blank' | 'sticky-reactive' | 'sticky-ripple';
export type AppDotLogoVariant = 'icon' | 'full' | '404' | 'error' | 'lock' | 'orbit' | 'vortex' | 'helix' | 'prism' | 'infinity' | 'wavegrid' | 'chronos';

export interface LoadingContextValue {
	isLoading: boolean;
	message?: string;
	backgroundMode: AppBackgroundDotMode;
	dotVariant: AppDotLogoVariant;
	setLoading: (loading: boolean, message?: string) => void;
	setBackgroundMode: (mode: AppBackgroundDotMode | null) => void;
	setDotVariant: (variant: AppDotLogoVariant | null) => void;
	registerLoader: (id: string, message?: string) => void;
	unregisterLoader: (id: string) => void;
}

const LoadingContext = createContext<LoadingContextValue | null>(null);

export interface LoadingProviderProps {
	pathname?: string;
	defaultBackgroundMode?: AppBackgroundDotMode;
	defaultDotVariant?: AppDotLogoVariant;
	children: React.ReactNode;
}

export function LoadingProvider({ pathname, defaultBackgroundMode = 'blank', defaultDotVariant = 'full', children }: LoadingProviderProps) {
	const [manualLoading, setManualLoading] = useState(false);
	const [manualMessage, setManualMessage] = useState<string | undefined>(undefined);
	const [customMode, setCustomMode] = useState<AppBackgroundDotMode | null>(null);
	const [customVariant, setCustomVariant] = useState<AppDotLogoVariant | null>(null);

	const loadersRef = useRef<Map<string, string | undefined>>(new Map());
	const [loaderCount, setLoaderCount] = useState(0);
	const [loaderMessage, setLoaderMessage] = useState<string | undefined>(undefined);

	useEffect(() => {
		setManualLoading(false);
		setManualMessage(undefined);
	}, [pathname]);

	const syncLoadersState = useCallback(() => {
		setLoaderCount(loadersRef.current.size);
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

	const setBackgroundMode = useCallback((mode: AppBackgroundDotMode | null) => {
		setCustomMode(mode);
	}, []);

	const setDotVariant = useCallback((variant: AppDotLogoVariant | null) => {
		setCustomVariant(variant);
	}, []);

	const value = useMemo<LoadingContextValue>(
		() => ({
			isLoading: manualLoading || loaderCount > 0,
			message: manualMessage || loaderMessage,
			backgroundMode: customMode ?? defaultBackgroundMode,
			dotVariant: customVariant ?? defaultDotVariant,
			setLoading,
			setBackgroundMode,
			setDotVariant,
			registerLoader,
			unregisterLoader,
		}),
		[
			manualLoading,
			loaderCount,
			manualMessage,
			loaderMessage,
			customMode,
			defaultBackgroundMode,
			customVariant,
			defaultDotVariant,
			setLoading,
			setBackgroundMode,
			setDotVariant,
			registerLoader,
			unregisterLoader,
		]
	);

	return <LoadingContext.Provider value={value}>{children}</LoadingContext.Provider>;
}

const NOOP_LOADING: LoadingContextValue = {
	isLoading: false,
	message: undefined,
	backgroundMode: 'blank',
	dotVariant: 'full',
	setLoading: () => {},
	setBackgroundMode: () => {},
	setDotVariant: () => {},
	registerLoader: () => {},
	unregisterLoader: () => {},
};

export function useLoading(): LoadingContextValue {
	return useContext(LoadingContext) ?? NOOP_LOADING;
}
