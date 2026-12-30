/** @format */

'use client';

import React from 'react';
import { ContextMenuProvider, type ContextMenuProviderProps } from './ContextMenuProvider';
import { CookieProvider, type CookieProviderProps } from './CookieProvider';
import { LocaleProvider, type LocaleProviderProps } from './LocaleProvider';
import { DirtyStateProvider, type DirtyStateProviderProps } from './DirtyStateProvider';
import { EnvironmentProvider, type EnvironmentProviderProps } from './EnvironmentProvider';
import { LoadingProvider, type LoadingProviderProps } from './LoadingProvider';
import { PlatformProvider } from './PlatformProvider';
import { RefreshProvider, type RefreshProviderProps } from './RefreshProvider';
import { ShortcutsProvider, type ShortcutsProviderProps } from './ShortcutsProvider';
import { SidebarProvider, type SidebarProviderProps } from './SidebarProvider';
import { ThemeProvider, type ThemeProviderProps } from './ThemeProvider';
import { ToastProvider, type ToastProviderProps } from './ToastProvider';

export interface XernerxProviderProps {
	theme?: Omit<ThemeProviderProps, 'children'>;
	toast?: Omit<ToastProviderProps, 'children'>;
	locale?: Omit<LocaleProviderProps, 'children'>;
	environment?: boolean | Omit<EnvironmentProviderProps, 'children'>;
	dirtyState?: boolean | Omit<DirtyStateProviderProps, 'children'>;
	sidebar?: boolean | Omit<SidebarProviderProps, 'children'>;
	shortcuts?: boolean | Omit<ShortcutsProviderProps, 'children'>;
	cookies?: boolean | Omit<CookieProviderProps, 'children'>;
	loading?: boolean | Omit<LoadingProviderProps, 'children'>;
	refresh?: boolean | Omit<RefreshProviderProps, 'children'>;
	contextMenu?: boolean | Omit<ContextMenuProviderProps, 'children'>;
	children: React.ReactNode;
}

export function XernerxProvider({
	theme,
	toast,
	locale,
	environment = false,
	dirtyState = false,
	sidebar = false,
	shortcuts = false,
	cookies = false,
	loading = false,
	refresh = false,
	contextMenu = false,
	children,
}: XernerxProviderProps) {
	let tree: React.ReactNode = children;

	if (contextMenu) {
		const props = typeof contextMenu === 'object' ? contextMenu : {};
		tree = <ContextMenuProvider {...props}>{tree}</ContextMenuProvider>;
	}

	if (shortcuts) {
		const props = typeof shortcuts === 'object' ? shortcuts : {};
		tree = <ShortcutsProvider {...props}>{tree}</ShortcutsProvider>;
	}

	if (sidebar) {
		const props = typeof sidebar === 'object' ? sidebar : {};
		tree = <SidebarProvider {...props}>{tree}</SidebarProvider>;
	}

	if (loading) {
		const props = typeof loading === 'object' ? loading : {};
		tree = <LoadingProvider {...props}>{tree}</LoadingProvider>;
	}

	if (refresh) {
		const props = typeof refresh === 'object' ? refresh : {};
		tree = <RefreshProvider {...props}>{tree}</RefreshProvider>;
	}

	tree = <ToastProvider {...toast}>{tree}</ToastProvider>;

	if (dirtyState) {
		const props = typeof dirtyState === 'object' ? dirtyState : {};
		tree = <DirtyStateProvider {...props}>{tree}</DirtyStateProvider>;
	}

	if (cookies) {
		const props = typeof cookies === 'object' ? cookies : {};
		tree = <CookieProvider {...props}>{tree}</CookieProvider>;
	}

	tree = <ThemeProvider {...theme}>{tree}</ThemeProvider>;

	if (environment) {
		const props = typeof environment === 'object' ? environment : {};
		tree = <EnvironmentProvider {...props}>{tree}</EnvironmentProvider>;
	}

	return (
		<PlatformProvider>
			<LocaleProvider {...locale}>{tree}</LocaleProvider>
		</PlatformProvider>
	);
}
