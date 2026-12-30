/** @format */

export type PlatformContextValue = {
	type: 'application' | 'browser';
	platform: 'windows' | 'macos' | 'linux' | 'android' | 'iphone' | 'ipad' | 'other';
	device: 'desktop' | 'mobile' | 'tablet' | 'unknown';
};

export const DEFAULT_PLATFORM: PlatformContextValue = {
	type: 'browser',
	platform: 'other',
	device: 'unknown',
};

export interface PlatformSignals {
	userAgent?: string | null;
	uaDataPlatform?: string | null;
	maxTouchPoints?: number;
	isElectron?: boolean;
}

export function detectPlatformFromSignals({ userAgent, uaDataPlatform, maxTouchPoints = 0, isElectron }: PlatformSignals): PlatformContextValue {
	const ua = (userAgent || '').toLowerCase();
	const hintPlatform = (uaDataPlatform || '').replace(/^"|"$/g, '').toLowerCase();
	const type: PlatformContextValue['type'] = isElectron ? 'application' : 'browser';

	let platform: PlatformContextValue['platform'] = 'other';
	if (hintPlatform.includes('win') || ua.includes('win')) {
		platform = 'windows';
	} else if (hintPlatform.includes('ios') || ua.includes('iphone')) {
		platform = 'iphone';
	} else if (ua.includes('ipad')) {
		platform = 'ipad';
	} else if (hintPlatform.includes('mac') || ua.includes('mac')) {
		platform = maxTouchPoints > 2 ? 'ipad' : 'macos';
	} else if (hintPlatform.includes('android') || ua.includes('android')) {
		platform = 'android';
	} else if (hintPlatform.includes('linux') || ua.includes('linux')) {
		platform = 'linux';
	}

	let device: PlatformContextValue['device'] = 'desktop';
	if (ua.includes('mobi') || ua.includes('iphone') || (ua.includes('android') && ua.includes('mobile'))) {
		device = 'mobile';
	} else if (ua.includes('ipad') || platform === 'ipad' || (ua.includes('android') && !ua.includes('mobile')) || ua.includes('tablet')) {
		device = 'tablet';
	}

	return { type, platform, device };
}
