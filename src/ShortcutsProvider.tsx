/** @format */

'use client';

import { Copy, HelpCircle, Save, Search, SidebarIcon } from 'lucide-react';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useOptionalDictionary } from './DictionaryProvider';
import { useOptionalSidebar } from './SidebarProvider';
import { useOptionalToast } from './ToastProvider';
import { ShortcutHelpModal, type ShortcutItem } from './ShortcutHelpModal';

export type { ShortcutItem };
export { ShortcutHelpModal };

export interface ShortcutsContextValue {
	isHelpOpen: boolean;
	setHelpOpen: (open: boolean) => void;
	isSearchOpen: boolean;
	setSearchOpen: (open: boolean) => void;
	shortcuts: ShortcutItem[];
	registerShortcut: (shortcut: ShortcutItem) => () => void;
}

const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

const BASE_SHORTCUTS: ShortcutItem[] = [
	{ key: 'Ctrl + /', description: 'common.shortcuts.items.toggleHelp', icon: HelpCircle },
	{ key: 'Ctrl + K', description: 'common.shortcuts.items.searchOrPalette', icon: Search },
	{ key: 'Ctrl + B', description: 'common.shortcuts.items.toggleSidebar', icon: SidebarIcon },
	{ key: 'Ctrl + S / Enter', description: 'common.shortcuts.items.saveChanges', icon: Save },
	{ key: 'Ctrl + Shift + C', description: 'common.shortcuts.items.copyUrl', icon: Copy },
];

export interface ShortcutsProviderProps {
	defaultShortcuts?: ShortcutItem[];
	onCommandPalette?: () => void;
	onCopyUrl?: () => void;
	renderHelpModal?: boolean;
	children: React.ReactNode;
}

export function ShortcutsProvider({ defaultShortcuts = BASE_SHORTCUTS, onCommandPalette, onCopyUrl, renderHelpModal = true, children }: ShortcutsProviderProps) {
	const { t } = useOptionalDictionary();
	const sidebar = useOptionalSidebar();
	const { toast } = useOptionalToast();

	const [isHelpOpen, setHelpOpen] = useState(false);
	const [isSearchOpen, setSearchOpen] = useState(false);
	const [customShortcuts, setCustomShortcuts] = useState<ShortcutItem[]>([]);

	const registerShortcut = useCallback((shortcut: ShortcutItem) => {
		setCustomShortcuts((prev) => {
			const filtered = prev.filter((item) => item.key !== shortcut.key);
			return [...filtered, shortcut];
		});
		return () => {
			setCustomShortcuts((prev) => prev.filter((item) => item.key !== shortcut.key));
		};
	}, []);

	const shortcuts = useMemo(() => {
		const map = new Map<string, ShortcutItem>();
		for (const item of defaultShortcuts) map.set(item.key, item);
		for (const item of customShortcuts) map.set(item.key, item);
		return Array.from(map.values());
	}, [defaultShortcuts, customShortcuts]);

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.isComposing || e.keyCode === 229) return;
			const mod = e.ctrlKey || e.metaKey;

			if (mod && e.key === '/') {
				e.preventDefault();
				setHelpOpen((prev) => !prev);
				return;
			}

			if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') {
				const searchInput = document.querySelector<HTMLInputElement>('[data-search-shortcut="k"]');
				if (searchInput) {
					e.preventDefault();
					searchInput.focus();
					searchInput.select();
				} else if (onCommandPalette) {
					e.preventDefault();
					onCommandPalette();
				} else {
					setSearchOpen(true);
				}
				return;
			}

			if (mod && e.shiftKey && e.key.toLowerCase() === 'k' && onCommandPalette) {
				e.preventDefault();
				onCommandPalette();
				return;
			}

			if (mod && e.key.toLowerCase() === 'b' && sidebar) {
				e.preventDefault();
				sidebar.toggle();
				return;
			}

			if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
				e.preventDefault();
				if (onCopyUrl) {
					onCopyUrl();
				} else if (typeof window !== 'undefined') {
					void navigator.clipboard?.writeText(window.location.href);
					toast({ title: t('common.shortcuts.copiedUrl'), type: 'success' });
				}
			}
		};

		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [onCommandPalette, onCopyUrl, sidebar, t, toast]);

	const value = useMemo<ShortcutsContextValue>(
		() => ({
			isHelpOpen,
			setHelpOpen,
			isSearchOpen,
			setSearchOpen,
			shortcuts,
			registerShortcut,
		}),
		[isHelpOpen, isSearchOpen, shortcuts, registerShortcut]
	);

	return (
		<ShortcutsContext.Provider value={value}>
			{children}
			{renderHelpModal && <ShortcutHelpModal isOpen={isHelpOpen} onClose={() => setHelpOpen(false)} shortcuts={shortcuts} />}
		</ShortcutsContext.Provider>
	);
}

export function useShortcuts(): ShortcutsContextValue {
	const ctx = useContext(ShortcutsContext);
	if (!ctx) throw new Error('useShortcuts must be used within a ShortcutsProvider');
	return ctx;
}

export function useOptionalShortcuts(): ShortcutsContextValue | null {
	return useContext(ShortcutsContext);
}
