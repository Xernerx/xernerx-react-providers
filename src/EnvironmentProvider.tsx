/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
	DEFAULT_ENVIRONMENTS,
	XERNERX_ENVIRONMENT_PRESET,
	defaultDetectEnvironment,
	isIpOrLocalhost,
	normalizeStage,
	readProcessEnvironment,
	rewriteEnvUrl,
	type BuiltinEnvironment,
	type Environment,
	type EnvironmentPreset,
} from './core/environment';

export { DEFAULT_ENVIRONMENTS, XERNERX_ENVIRONMENT_PRESET };
export type { BuiltinEnvironment, Environment, EnvironmentPreset };

export interface EnvironmentProviderProps extends Partial<EnvironmentPreset> {
	/** SSR-safe initial environment before client hydration inspects `window.location.hostname` */
	initialEnvironment?: Environment;
	/** Controlled environment override (useful for dev tools, previews, and tests) */
	environment?: Environment;
	/** Custom environment detector for non-standard hostnames */
	detectEnvironment?: (hostname: string) => Environment;
	/** Force local port-based URL routing (`http://localhost:<port>`) regardless of `window.location.hostname` */
	forceLocalRouting?: boolean;
	children: React.ReactNode;
}

export interface EnvironmentContextValue {
	environment: Environment;
	/** List of configured environment stages (e.g. `['dev', 'staging', 'canary', 'public']`) */
	environments: Environment[];
	isDev: boolean;
	isCanary: boolean;
	isPublic: boolean;
	/** Convenience predicate for any built-in or custom stage (e.g. `isEnvironment('staging')`) */
	isEnvironment: (stage: Environment) => boolean;
	/** `true` when the active host is `localhost`, `*.localhost`, `127.0.0.1`, `::1`, or a raw IPv4 address */
	isLocal: boolean;
	/** Active client hostname (empty string during SSR before hydration) */
	hostname: string;
	isReady: boolean;
	/** Manually switch the active environment at runtime (supports any built-in or custom stage) */
	setEnvironment: (next: Environment) => void;
	/** Rewrite a canonical service URL (HTTP/HTTPS or WS/WSS) for the active environment and routing mode */
	getEnvUrl: (baseUrl: string) => string;
}

const EnvironmentContext = createContext<EnvironmentContextValue | null>(null);

export function EnvironmentProvider({
	initialEnvironment,
	environment: controlledEnvironment,
	domain: configuredDomain,
	domainAliases = [],
	stages: configuredStages,
	publicStage: configuredPublicStage = 'public',
	devStage: configuredDevStage = 'dev',
	localPorts,
	defaultLocalPort = 3000,
	subdomainEnvironments = true,
	detectEnvironment,
	forceLocalRouting,
	children,
}: EnvironmentProviderProps) {
	const publicStage = normalizeStage(configuredPublicStage) || 'public';
	const devStage = normalizeStage(configuredDevStage) || 'dev';

	const environments = useMemo<Environment[]>(() => {
		const raw = configuredStages && configuredStages.length > 0 ? configuredStages : [...DEFAULT_ENVIRONMENTS];
		return Array.from(new Set(raw.map(normalizeStage).filter(Boolean)));
	}, [configuredStages]);

	const [internalEnvironment, setInternalEnvironment] = useState<Environment>(() =>
		initialEnvironment ? normalizeStage(initialEnvironment) : readProcessEnvironment(environments, devStage, publicStage)
	);
	const [hostname, setHostname] = useState<string>('');
	const [isReady, setIsReady] = useState(false);

	useEffect(() => {
		const winHost = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname.toLowerCase() : '';
		setHostname(winHost);
		if (!controlledEnvironment && !initialEnvironment && winHost) {
			const detected = detectEnvironment ? normalizeStage(detectEnvironment(winHost)) : defaultDetectEnvironment(winHost, environments, devStage, publicStage);
			setInternalEnvironment(detected);
		}
		setIsReady(true);
	}, [controlledEnvironment, initialEnvironment, detectEnvironment, environments, devStage, publicStage]);

	const environment = normalizeStage(controlledEnvironment ?? internalEnvironment) || publicStage;
	const isLocal = isIpOrLocalhost(hostname);

	const setEnvironment = useCallback((next: Environment) => {
		const normalized = normalizeStage(next);
		if (normalized) setInternalEnvironment(normalized);
	}, []);

	const isEnvironment = useCallback((stage: Environment) => environment === normalizeStage(stage), [environment]);

	const getEnvUrl = useCallback(
		(baseUrl: string) =>
			rewriteEnvUrl(baseUrl, {
				environment,
				environments,
				publicStage,
				devStage,
				configuredDomain,
				domainAliases,
				localPorts,
				defaultLocalPort,
				subdomainEnvironments,
				forceLocalRouting,
				hostname: isReady ? hostname : '',
			}),
		[configuredDomain, defaultLocalPort, devStage, domainAliases, environment, environments, forceLocalRouting, hostname, isReady, localPorts, publicStage, subdomainEnvironments]
	);

	const value = useMemo<EnvironmentContextValue>(
		() => ({
			environment,
			environments,
			isDev: environment === devStage,
			isCanary: environment === 'canary',
			isPublic: environment === publicStage,
			isEnvironment,
			isLocal,
			hostname,
			isReady,
			setEnvironment,
			getEnvUrl,
		}),
		[environment, environments, devStage, publicStage, isEnvironment, isLocal, hostname, isReady, setEnvironment, getEnvUrl]
	);

	return <EnvironmentContext.Provider value={value}>{children}</EnvironmentContext.Provider>;
}

const NOOP_ENVIRONMENT: EnvironmentContextValue = {
	environment: 'public',
	environments: [...DEFAULT_ENVIRONMENTS],
	isDev: false,
	isCanary: false,
	isPublic: true,
	isEnvironment: (stage) => normalizeStage(stage) === 'public',
	isLocal: false,
	hostname: '',
	isReady: false,
	setEnvironment: () => {},
	getEnvUrl: (baseUrl) => baseUrl,
};

export function useEnvironment(): EnvironmentContextValue {
	const ctx = useContext(EnvironmentContext);
	if (!ctx) throw new Error('useEnvironment must be used within an EnvironmentProvider');
	return ctx;
}

export function useSafeEnvironment(): EnvironmentContextValue {
	return useContext(EnvironmentContext) ?? NOOP_ENVIRONMENT;
}
