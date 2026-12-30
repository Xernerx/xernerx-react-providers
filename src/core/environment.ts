/** @format */

export type BuiltinEnvironment = 'dev' | 'canary' | 'public';
export type Environment = BuiltinEnvironment | (string & {});

export const DEFAULT_ENVIRONMENTS: readonly Environment[] = ['dev', 'canary', 'public'];

export interface EnvironmentPreset {
	/** Primary production root domain (e.g. `'xernerx.com'` or `'example.com'`) */
	domain: string;
	/** Alternate domains rewritten to `domain` in non-local environments */
	domainAliases?: string[];
	/** Supported environment stages (default `['dev', 'canary', 'public']` — add any custom stage such as `'staging'`, `'beta'`, `'preview'`, `'qa'`) */
	stages?: Environment[];
	/** Stage treated as production without subdomain injection (default `'public'`) */
	publicStage?: Environment;
	/** Stage treated as local development for localhost/IP port routing (default `'dev'`) */
	devStage?: Environment;
	/** Port mapping for local development (accepts full hostnames like `'api.xernerx.com'` or bare subdomains like `'api'`, `'@'` for apex) */
	localPorts?: Record<string, number | string>;
	/** Fallback local port when a hostname is not listed in `localPorts` (default `'3000'`) */
	defaultLocalPort?: number | string;
	/** Insert `.<stage>.` into subdomains when running non-local non-public stages (default `true`) */
	subdomainEnvironments?: boolean;
}

export const XERNERX_ENVIRONMENT_PRESET: EnvironmentPreset = {
	domain: 'xernerx.com',
	stages: ['dev', 'canary', 'public'],
	publicStage: 'public',
	devStage: 'dev',
	localPorts: {
		'xernerx.com': 4000,
		'www.xernerx.com': 4000,
		'api.xernerx.com': 4001,
		'cdn.xernerx.com': 4002,
		'account.xernerx.com': 4003,
		'auth.xernerx.com': 4003,
		'app.xernerx.com': 4004,
		'docs.xernerx.com': 4005,
		'admin.xernerx.com': 4006,
		'info.xernerx.com': 4007,
		'store.xernerx.com': 4008,
		'portal.xernerx.com': 4009,
		'hosting.xernerx.com': 4010,
		'haste.xernerx.com': 4011,
		'blog.xernerx.com': 4012,
		'translate.xernerx.com': 4015,
	},
	defaultLocalPort: 3000,
	subdomainEnvironments: true,
};

export function isIpOrLocalhost(host: string): boolean {
	if (!host) return false;
	const lower = host.toLowerCase();
	return lower === 'localhost' || lower.endsWith('.localhost') || lower === '127.0.0.1' || lower === '::1' || lower === '[::1]' || /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(lower);
}

export function readProcessEnv(key: string): string {
	try {
		if (typeof process !== 'undefined' && process.env) {
			return (process.env[key] || '').trim();
		}
	} catch {
		// Ignore environments without process.env
	}
	return '';
}

export function normalizeStage(stage: string): string {
	return stage.trim().toLowerCase();
}

export function readProcessEnvironment(stages: string[], devStage: string, publicStage: string): Environment {
	const env = readProcessEnv('NEXT_PUBLIC_ENVIRONMENT').toLowerCase();
	if (!env) return publicStage;
	if (env === 'development') return devStage;
	if (env === 'production' || env === 'prod') return publicStage;
	if (stages.includes(env)) return env;
	return env;
}

export function defaultDetectEnvironment(hostname: string, stages: string[], devStage: string, publicStage: string): Environment {
	const lower = hostname.toLowerCase();
	if (isIpOrLocalhost(lower)) {
		return devStage;
	}
	for (const stage of stages) {
		if (stage === publicStage) continue;
		if (lower.includes(`.${stage}.`) || lower.startsWith(`${stage}.`)) {
			return stage;
		}
	}
	return publicStage;
}

export function escapeRegExp(str: string): string {
	return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildStageStripRegex(stages: string[], publicStage: string, activeStage: string): RegExp | null {
	const candidates = Array.from(new Set([...stages, activeStage].map(normalizeStage).filter((s) => Boolean(s) && s !== publicStage)));
	if (candidates.length === 0) return null;
	return new RegExp(`\\.(${candidates.map(escapeRegExp).join('|')})\\.`, 'gi');
}

export function resolveLocalPort(urlHostname: string, targetDomain: string, domainAliases: string[], localPorts: Record<string, number | string> | undefined, stageStripRegex: RegExp | null): string | null {
	if (!localPorts) return null;
	const lower = urlHostname.toLowerCase();

	// 1. Exact hostname match (e.g. 'api.xernerx.com')
	if (localPorts[lower] !== undefined) return String(localPorts[lower]);

	// 2. Match bare subdomain or apex ('@') against configured domain & aliases
	const domains = [targetDomain, ...domainAliases].filter(Boolean).map((d) => d.toLowerCase());
	for (const d of domains) {
		if (lower === d) {
			if (localPorts['@'] !== undefined) return String(localPorts['@']);
			if (localPorts['www'] !== undefined) return String(localPorts['www']);
			return null;
		}
		if (lower.endsWith(`.${d}`)) {
			let sub = lower.slice(0, -(d.length + 1));
			if (stageStripRegex) {
				sub = `${sub}.`.replace(stageStripRegex, '.').replace(/\.$/, '');
			}
			if (localPorts[sub] !== undefined) return String(localPorts[sub]);
		}
	}

	// 3. Fallback: first label subdomain match (e.g. 'api' for 'api.anything.test')
	const firstLabel = lower.split('.')[0];
	if (firstLabel && localPorts[firstLabel] !== undefined) {
		return String(localPorts[firstLabel]);
	}

	return null;
}

export interface RewriteEnvUrlOptions {
	environment: Environment;
	environments: Environment[];
	publicStage: Environment;
	devStage: Environment;
	configuredDomain?: string;
	domainAliases?: string[];
	localPorts?: Record<string, number | string>;
	defaultLocalPort?: number | string;
	subdomainEnvironments?: boolean;
	forceLocalRouting?: boolean;
	hostname: string;
}

export function rewriteEnvUrl(baseUrl: string, options: RewriteEnvUrlOptions): string {
	const {
		environment,
		environments,
		publicStage,
		devStage,
		configuredDomain,
		domainAliases = [],
		localPorts,
		defaultLocalPort = 3000,
		subdomainEnvironments = true,
		forceLocalRouting,
		hostname,
	} = options;

	const envDomain = readProcessEnv('NEXT_PUBLIC_DOMAIN');
	const rawDomain = (configuredDomain || envDomain || '').trim().toLowerCase();
	const isPublicBrowserHost = Boolean(hostname) && !isIpOrLocalhost(hostname);
	const stageStripRegex = buildStageStripRegex(environments, publicStage, environment);

	const useLocalRouting =
		forceLocalRouting !== undefined ? forceLocalRouting : environment === devStage && (isIpOrLocalhost(hostname) || (!isPublicBrowserHost && isIpOrLocalhost(rawDomain)));

	let transformedUrl = baseUrl;

	if (useLocalRouting) {
		try {
			const url = new URL(baseUrl);
			const matchedPort = resolveLocalPort(url.hostname, rawDomain, domainAliases, localPorts, stageStripRegex);
			url.port = matchedPort ?? (url.port || String(defaultLocalPort));

			const localHost = isIpOrLocalhost(hostname) ? hostname : isIpOrLocalhost(rawDomain) ? rawDomain : 'localhost';
			url.hostname = localHost;
			url.protocol = url.protocol === 'wss:' || url.protocol === 'ws:' ? 'ws:' : 'http:';
			transformedUrl = url.toString();
		} catch {
			transformedUrl = baseUrl;
		}
	} else {
		try {
			const url = new URL(baseUrl);
			const targetDomain = rawDomain && !isIpOrLocalhost(rawDomain) ? rawDomain : '';

			// Rewrite alias domains to the primary target domain if configured
			if (targetDomain && domainAliases.length > 0) {
				for (const alias of domainAliases) {
					const cleanAlias = alias.trim().toLowerCase();
					if (!cleanAlias) continue;
					const aliasRegex = new RegExp(`(^|\\.)${escapeRegExp(cleanAlias)}$`, 'i');
					if (aliasRegex.test(url.hostname)) {
						url.hostname = url.hostname.replace(aliasRegex, `$1${targetDomain}`);
						break;
					}
				}
			}

			// Strip any existing stage markers before applying the active stage
			let nextHost = stageStripRegex ? url.hostname.replace(stageStripRegex, '.') : url.hostname;

			if (environment !== publicStage && subdomainEnvironments && !isIpOrLocalhost(nextHost)) {
				const effectiveRoot = targetDomain && (nextHost === targetDomain || nextHost.endsWith(`.${targetDomain}`)) ? targetDomain : null;

				if (effectiveRoot) {
					if (nextHost === effectiveRoot) {
						nextHost = `www.${environment}.${effectiveRoot}`;
					} else {
						const subPrefix = nextHost.slice(0, -(effectiveRoot.length + 1));
						nextHost = `${subPrefix}.${environment}.${effectiveRoot}`;
					}
				} else {
					const parts = nextHost.split('.');
					if (parts.length === 2) {
						nextHost = `www.${environment}.${nextHost}`;
					} else if (parts.length >= 3) {
						nextHost = `${parts.slice(0, -2).join('.')}.${environment}.${parts.slice(-2).join('.')}`;
					}
				}
			}

			url.hostname = nextHost;
			transformedUrl = url.toString();
		} catch {
			transformedUrl = baseUrl;
		}
	}

	try {
		if (!baseUrl.endsWith('/') && transformedUrl.endsWith('/') && new URL(transformedUrl).pathname === '/') {
			return transformedUrl.slice(0, -1);
		}
	} catch {
		// Fallback to transformedUrl
	}

	return transformedUrl;
}
