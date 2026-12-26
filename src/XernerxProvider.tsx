/** @format */

'use client';

import React from 'react';
import { CookieProvider, type CookieProviderProps } from './CookieProvider';
import { DictionaryProvider, type DictionaryProviderProps } from './DictionaryProvider';
import { LoadingProvider, type LoadingProviderProps } from './LoadingProvider';
import { PlatformProvider } from './PlatformProvider';
import { ShortcutsProvider, type ShortcutsProviderProps } from './ShortcutsProvider';
import { SidebarProvider, type SidebarProviderProps } from './SidebarProvider';
import { ThemeProvider, type ThemeProviderProps } from './ThemeProvider';
import { ToastProvider } from './ToastProvider';

export interface XernerxProviderProps {
	theme?: Omit<ThemeProviderProps, 'children'>;
	dictionary?: Omit<DictionaryProviderProps, 'children'>;
	sidebar?: boolean | Omit<SidebarProviderProps, 'children'>;
	shortcuts?: boolean | Omit<ShortcutsProviderProps, 'children'>;
	cookies?: boolean | Omit<CookieProviderProps, 'children'>;
	loading?: boolean | Omit<LoadingProviderProps, 'children'>;
	children: React.ReactNode;
}

export function XernerxProvider({ theme, dictionary, sidebar = false, shortcuts = false, cookies = false, loading = false, children }: XernerxProviderProps) {
	let tree: React.ReactNode = children;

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

	tree = <ToastProvider>{tree}</ToastProvider>;

	if (cookies) {
		const props = typeof cookies === 'object' ? cookies : {};
		tree = <CookieProvider {...props}>{tree}</CookieProvider>;
	}

	return (
		<PlatformProvider>
			<DictionaryProvider {...dictionary}>
				<ThemeProvider {...theme}>{tree}</ThemeProvider>
			</DictionaryProvider>
		</PlatformProvider>
	);
}
