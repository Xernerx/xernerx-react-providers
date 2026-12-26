/** @format */

'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type SidebarNavItem = {
	label: string;
	category?: string;
	icon?: React.ElementType;
	href?: string;
	onClick?: () => void;
	view?: string;
};

export type SidebarSlotRenderer = React.ReactNode | ((opts: { isCollapsed: boolean }) => React.ReactNode);

export type SidebarContextValue = {
	state: 'open' | 'closed' | 'hidden';
	isResolved: boolean;
	isMobileOpen: boolean;
	toggle: () => void;
	setMobileOpen: (open: boolean) => void;
	hide: () => void;
	show: () => void;

	navItems: SidebarNavItem[];
	setNavItems: (items: SidebarNavItem[]) => void;
	clearNavItems: () => void;

	topSlot: SidebarSlotRenderer | null;
	setTopSlot: (slot: SidebarSlotRenderer | null) => void;

	bottomSlot: SidebarSlotRenderer | null;
	setBottomSlot: (slot: SidebarSlotRenderer | null) => void;

	accountSlot: SidebarSlotRenderer | SidebarSlotRenderer[] | null;
	setAccountSlot: (slot: SidebarSlotRenderer | SidebarSlotRenderer[] | null) => void;
	accountCards: Record<string, SidebarSlotRenderer>;
	registerAccountCard: (id: string, slot: SidebarSlotRenderer) => () => void;

	view: string | null;
	setView: (view: string | null) => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

export interface SidebarProviderProps {
	pathname?: string;
	onNavigate?: (url: string) => void;
	defaultState?: 'open' | 'closed' | 'hidden';
	storagePrefix?: string;
	children: React.ReactNode;
}

export function SidebarProvider({ pathname: controlledPathname, onNavigate, defaultState = 'hidden', storagePrefix = 'xernerx_sidebar_view_', children }: SidebarProviderProps) {
	const pathname = controlledPathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');

	const [state, setState] = useState<'open' | 'closed' | 'hidden'>(defaultState);
	const [resolvedPath, setResolvedPath] = useState<string | null>(null);
	const [prevState, setPrevState] = useState<'open' | 'closed'>(() => {
		if (typeof window !== 'undefined') {
			try {
				if (window.localStorage.getItem('pref_defaultSidebarCollapsed') === 'true') return 'closed';
			} catch {}
		}
		return 'open';
	});
	const prevStateRef = useRef(prevState);
	prevStateRef.current = prevState;

	const [isMobileOpen, setMobileOpen] = useState(false);
	const [navItems, setNavItems] = useState<SidebarNavItem[]>([]);
	const [topSlot, setTopSlotState] = useState<SidebarSlotRenderer | null>(null);
	const [bottomSlot, setBottomSlotState] = useState<SidebarSlotRenderer | null>(null);
	const [accountSlot, setAccountSlotState] = useState<SidebarSlotRenderer | SidebarSlotRenderer[] | null>(null);
	const [accountCards, setAccountCards] = useState<Record<string, SidebarSlotRenderer>>({});
	const [view, setViewState] = useState<string | null>(null);

	useEffect(() => {
		if (state !== 'hidden') setPrevState(state);
	}, [state]);

	useEffect(() => {
		if (typeof window === 'undefined') return;
		const params = new URLSearchParams(window.location.search);
		const urlView = params.get('view');
		const saved = (() => {
			try {
				return window.localStorage.getItem(`${storagePrefix}${pathname}`);
			} catch {
				return null;
			}
		})();
		setViewState(urlView || saved || null);
		setResolvedPath(pathname);
	}, [pathname, storagePrefix]);

	const setTopSlot = useCallback((slot: SidebarSlotRenderer | null) => {
		setTopSlotState(() => slot);
	}, []);

	const setBottomSlot = useCallback((slot: SidebarSlotRenderer | null) => {
		setBottomSlotState(() => slot);
	}, []);

	const setAccountSlot = useCallback((slot: SidebarSlotRenderer | SidebarSlotRenderer[] | null) => {
		setAccountSlotState(() => slot);
	}, []);

	const registerAccountCard = useCallback((id: string, slot: SidebarSlotRenderer) => {
		setAccountCards((prev) => ({ ...prev, [id]: slot }));
		return () => {
			setAccountCards((prev) => {
				if (!(id in prev)) return prev;
				const next = { ...prev };
				delete next[id];
				return next;
			});
		};
	}, []);

	const setView = useCallback(
		(newView: string | null) => {
			setViewState(newView);
			const storageKey = `${storagePrefix}${pathname}`;
			try {
				if (newView) window.localStorage.setItem(storageKey, newView);
				else window.localStorage.removeItem(storageKey);
			} catch {}

			if (typeof window !== 'undefined') {
				const params = new URLSearchParams(window.location.search);
				if (params.has('view')) {
					params.delete('view');
					const qs = params.toString();
					const nextUrl = `${pathname}${qs ? `?${qs}` : ''}`;
					if (onNavigate) onNavigate(nextUrl);
					else window.history.replaceState({}, '', nextUrl);
				}
			}
		},
		[onNavigate, pathname, storagePrefix]
	);

	const toggle = useCallback(() => {
		setState((curr) => (curr === 'open' ? 'closed' : 'open'));
	}, []);

	const hide = useCallback(() => setState('hidden'), []);
	const show = useCallback(() => setState(prevStateRef.current), []);
	const clearNavItems = useCallback(() => setNavItems([]), []);

	const value = useMemo<SidebarContextValue>(
		() => ({
			state,
			isResolved: resolvedPath === pathname,
			isMobileOpen,
			toggle,
			setMobileOpen,
			hide,
			show,
			navItems,
			setNavItems,
			clearNavItems,
			topSlot,
			setTopSlot,
			bottomSlot,
			setBottomSlot,
			accountSlot,
			setAccountSlot,
			accountCards,
			registerAccountCard,
			view,
			setView,
		}),
		[
			state,
			resolvedPath,
			pathname,
			isMobileOpen,
			toggle,
			hide,
			show,
			navItems,
			clearNavItems,
			topSlot,
			setTopSlot,
			bottomSlot,
			setBottomSlot,
			accountSlot,
			setAccountSlot,
			accountCards,
			registerAccountCard,
			view,
			setView,
		]
	);

	return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarContextValue {
	const ctx = useContext(SidebarContext);
	if (!ctx) throw new Error('useSidebar must be used within a SidebarProvider');
	return ctx;
}

export function useOptionalSidebar(): SidebarContextValue | null {
	return useContext(SidebarContext);
}
