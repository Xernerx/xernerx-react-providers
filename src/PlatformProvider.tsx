/** @format */

'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type PlatformContextValue = {
	type: 'application' | 'browser';
	platform: 'windows' | 'macos' | 'linux' | 'android' | 'iphone' | 'ipad' | 'other';
	device: 'desktop' | 'mobile' | 'tablet' | 'unknown';
};

const DEFAULT_PLATFORM: PlatformContextValue = {
	type: 'browser',
	platform: 'other',
	device: 'unknown',
};

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
	const [contextValue, setContextValue] = useState<PlatformContextValue>(DEFAULT_PLATFORM);

	useEffect(() => {
		const ua = navigator.userAgent.toLowerCase();
		const uaDataPlatform = String((navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform || '').toLowerCase();

		const bridge = (window as unknown as { electron?: { isXernerxDesktop?: boolean; minimize?: unknown; close?: unknown } }).electron;
		const isElectron = Boolean(bridge && (bridge.isXernerxDesktop || typeof bridge.minimize === 'function' || typeof bridge.close === 'function'));
		const type: PlatformContextValue['type'] = isElectron ? 'application' : 'browser';

		let platform: PlatformContextValue['platform'] = 'other';
		if (uaDataPlatform.includes('win') || ua.includes('win')) {
			platform = 'windows';
		} else if (uaDataPlatform.includes('ios') || ua.includes('iphone')) {
			platform = 'iphone';
		} else if (ua.includes('ipad')) {
			platform = 'ipad';
		} else if (uaDataPlatform.includes('mac') || ua.includes('mac')) {
			platform = navigator.maxTouchPoints && navigator.maxTouchPoints > 2 ? 'ipad' : 'macos';
		} else if (uaDataPlatform.includes('android') || ua.includes('android')) {
			platform = 'android';
		} else if (uaDataPlatform.includes('linux') || ua.includes('linux')) {
			platform = 'linux';
		}

		let device: PlatformContextValue['device'] = 'desktop';
		if (ua.includes('mobi') || ua.includes('iphone') || (ua.includes('android') && ua.includes('mobile'))) {
			device = 'mobile';
		} else if (ua.includes('ipad') || platform === 'ipad' || (ua.includes('android') && !ua.includes('mobile')) || ua.includes('tablet')) {
			device = 'tablet';
		}

		setContextValue({ type, platform, device });
	}, []);

	return <PlatformContext.Provider value={contextValue}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
	const ctx = useContext(PlatformContext);
	if (!ctx) throw new Error('usePlatform must be used within a PlatformProvider');
	return ctx;
}

export function useOptionalPlatform(): PlatformContextValue {
	return useContext(PlatformContext) ?? DEFAULT_PLATFORM;
}
