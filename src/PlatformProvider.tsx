/** @format */

'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_PLATFORM, detectPlatformFromSignals, type PlatformContextValue } from './core/platform';

export type { PlatformContextValue };

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
	const [contextValue, setContextValue] = useState<PlatformContextValue>(DEFAULT_PLATFORM);

	useEffect(() => {
		const ua = navigator.userAgent;
		const uaDataPlatform = String((navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform || '');
		const bridge = (window as unknown as { electron?: { isXernerxDesktop?: boolean; minimize?: unknown; close?: unknown } }).electron;
		const isElectron = Boolean(bridge && (bridge.isXernerxDesktop || typeof bridge.minimize === 'function' || typeof bridge.close === 'function'));

		setContextValue(
			detectPlatformFromSignals({
				userAgent: ua,
				uaDataPlatform,
				maxTouchPoints: navigator.maxTouchPoints ?? 0,
				isElectron,
			})
		);
	}, []);

	return <PlatformContext.Provider value={contextValue}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
	const ctx = useContext(PlatformContext);
	if (!ctx) throw new Error('usePlatform must be used within a PlatformProvider');
	return ctx;
}

export function useSafePlatform(): PlatformContextValue {
	return useContext(PlatformContext) ?? DEFAULT_PLATFORM;
}
