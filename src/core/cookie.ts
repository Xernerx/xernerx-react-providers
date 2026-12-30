/** @format */

export interface CookieCategoryMeta {
	label?: string;
	description?: string;
	enabled?: boolean;
}

export type CookieCategoryEntry = boolean | CookieCategoryMeta;

export type CookieCategoriesConfig = {
	essential?: true | CookieCategoryMeta;
	functional?: CookieCategoryEntry;
	analytics?: CookieCategoryEntry;
	marketing?: CookieCategoryEntry;
	[key: string]: CookieCategoryEntry | undefined;
};

export interface ResolvedCookieCategory {
	key: string;
	/** Explicit custom label passed in `categories`; falls back to LocaleProvider (`common.cookie.categories.<key>.label`) in UI consumers. */
	label?: string;
	/** Explicit custom description passed in `categories`; falls back to LocaleProvider (`common.cookie.categories.<key>.description`) in UI consumers. */
	description?: string;
	required: boolean;
}

export type CookiePreferences = {
	essential: boolean;
	functional: boolean;
	analytics: boolean;
	marketing: boolean;
	agreedAt?: string;
	[key: string]: boolean | string | undefined;
};

export const DEFAULT_COOKIE_PREFERENCES: CookiePreferences = {
	essential: true,
	functional: false,
	analytics: false,
	marketing: false,
};

export function resolveCookieCategories(config?: CookieCategoriesConfig): ResolvedCookieCategory[] {
	const essentialEntry = config?.essential && typeof config.essential === 'object' ? config.essential : undefined;
	const list: ResolvedCookieCategory[] = [
		{
			key: 'essential',
			label: essentialEntry?.label,
			description: essentialEntry?.description,
			required: true,
		},
	];

	if (!config) return list;

	for (const [key, entry] of Object.entries(config)) {
		if (key === 'essential' || entry === undefined || entry === false) continue;
		if (typeof entry === 'object' && entry.enabled === false) continue;
		const meta = typeof entry === 'object' ? entry : undefined;
		list.push({
			key,
			label: meta?.label,
			description: meta?.description,
			required: false,
		});
	}

	return list;
}

export function normalizePreferences(raw: Partial<CookiePreferences> | null | undefined, categories: ResolvedCookieCategory[], options?: { fillEnabled?: boolean; stamp?: boolean }): CookiePreferences {
	const next: CookiePreferences = {
		essential: true,
		functional: false,
		analytics: false,
		marketing: false,
	};

	for (const cat of categories) {
		if (cat.required) {
			next[cat.key] = true;
			continue;
		}
		if (options?.fillEnabled !== undefined) {
			next[cat.key] = options.fillEnabled;
		} else {
			next[cat.key] = Boolean(raw?.[cat.key]);
		}
	}

	if (options?.stamp) {
		next.agreedAt = new Date().toISOString();
	} else if (typeof raw?.agreedAt === 'string') {
		next.agreedAt = raw.agreedAt;
	}

	return next;
}

export function parseCookieHeader(cookieHeader?: string | null): Record<string, string> {
	if (!cookieHeader) return {};
	return cookieHeader.split(';').reduce<Record<string, string>>((acc, cookieString) => {
		const idx = cookieString.indexOf('=');
		if (idx === -1) return acc;
		const key = cookieString.slice(0, idx).trim();
		const val = cookieString.slice(idx + 1).trim();
		if (key) {
			try {
				acc[key] = decodeURIComponent(val);
			} catch {
				acc[key] = val;
			}
		}
		return acc;
	}, {});
}
