/** @format */

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
	ContextMenu,
	ContextMenuProvider,
	CookieProvider,
	DirtyStateProvider,
	EnvironmentProvider,
	LoadingProvider,
	RefreshProvider,
	ShortcutKeycap,
	ShortcutsProvider,
	SidebarProvider,
	ThemeProvider,
	ToastProvider,
	XERNERX_ENVIRONMENT_PRESET,
	XernerxProvider,
	computeAccentTokens,
	dedupeInFlight,
	parsePageWidthPercent,
	parseToastLocation,
	useContextMenu,
	useContextMenuZone,
	useCookie,
	useDirtyState,
	useDirtyTracker,
	useEnvironment,
	useLoading,
	useSafeLoading,
	useSafeLocale,
	useSafePlatform,
	useSafeTheme,
	usePageContextMenu,
	useRefresh,
	useShortcut,
	useShortcuts,
	useSidebar,
	useTheme,
	useToast,
	useUniversalRefresh,
} from '../src/index';

function StandaloneProbe() {
	const { t } = useSafeLocale();
	const { platform } = useSafePlatform();
	const { accent } = useSafeTheme();
	const safeLoading = useSafeLoading();
	return (
		<div>
			<span data-testid="cancel">{t('common.cancel')}</span>
			<span data-testid="platform">{platform}</span>
			<span data-testid="accent">{accent}</span>
			<span data-testid="safe-loading">{safeLoading === null ? 'null' : 'ctx'}</span>
		</div>
	);
}

function InteractiveProbe() {
	const { setTheme, setAccent, theme, accentReadable } = useTheme();
	const { toast } = useToast();
	return (
		<div>
			<span data-testid="theme">{theme}</span>
			<span data-testid="readable">{accentReadable}</span>
			<button type="button" onClick={() => setTheme('dark')}>
				Dark
			</button>
			<button type="button" onClick={() => setAccent('#09090b')}>
				BlackAccent
			</button>
			<button type="button" onClick={() => toast({ title: 'Saved!', type: 'success' })}>
				Notify
			</button>
		</div>
	);
}

describe('@xernerx/react-providers', () => {
	it('computes readable monochrome accents and parses page widths', () => {
		expect(computeAccentTokens('#09090b', 'dark').accentReadable).toBe('#e4e4e7');
		expect(computeAccentTokens('#ffffff', 'light').accentReadable).toBe('#27272a');
		expect(parsePageWidthPercent('compact')).toBe(75);
		expect(parsePageWidthPercent('93%')).toBe(95);
		expect(parsePageWidthPercent(120)).toBe(100);
	});

	it('provides graceful fallbacks when rendered without providers', () => {
		render(<StandaloneProbe />);
		expect(screen.getByTestId('cancel')).toHaveTextContent('Cancel');
		expect(screen.getByTestId('platform')).toHaveTextContent('other');
		expect(screen.getByTestId('accent')).toHaveTextContent('#8b7cf6');
		expect(screen.getByTestId('safe-loading')).toHaveTextContent('null');
	});

	it('updates theme tokens and renders toasts inside XernerxProvider', () => {
		render(
			<XernerxProvider theme={{ persist: false, defaultTheme: 'light' }}>
				<InteractiveProbe />
			</XernerxProvider>
		);

		fireEvent.click(screen.getByText('Dark'));
		expect(screen.getByTestId('theme')).toHaveTextContent('dark');
		expect(document.documentElement.classList.contains('dark')).toBe(true);

		fireEvent.click(screen.getByText('BlackAccent'));
		expect(screen.getByTestId('readable')).toHaveTextContent('#e4e4e7');

		fireEvent.click(screen.getByText('Notify'));
		expect(screen.getByText('Saved!')).toBeInTheDocument();
	});

	it('tracks background refresh batches, universal refresh handlers, and dedupes in-flight work in RefreshProvider', async () => {
		const handlerSpy = vi.fn();

		function RefreshProbe() {
			const refresh = useRefresh();
			useUniversalRefresh(() => {
				handlerSpy();
				return refresh.trackRefresh(async () => 'ok', 'nodes:sync', '4 nodes');
			});
			return (
				<div>
					<span data-testid="refreshing">{String(refresh.isRefreshing)}</span>
					<span data-testid="last-count">{refresh.lastTasks.length}</span>
					<button type="button" onClick={() => void refresh.triggerRefresh()}>
						Trigger
					</button>
				</div>
			);
		}

		render(
			<RefreshProvider>
				<RefreshProbe />
			</RefreshProvider>
		);

		expect(screen.getByTestId('refreshing')).toHaveTextContent('false');
		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Trigger' }));
		});
		expect(handlerSpy).toHaveBeenCalledTimes(1);
		expect(screen.getByTestId('last-count')).toHaveTextContent('1');

		// dedupeInFlight shares one concurrent promise
		const work = vi.fn(async () => 42);
		const [a, b] = await Promise.all([dedupeInFlight('k1', work), dedupeInFlight('k1', work)]);
		expect(a).toBe(42);
		expect(b).toBe(42);
		expect(work).toHaveBeenCalledTimes(1);
	});

	it('respects CSS :root --accent overrides when defaultAccent is omitted and restores them on resetTheme', () => {
		const styleEl = document.createElement('style');
		styleEl.textContent = ':root { --accent: #10b981; }';
		document.head.appendChild(styleEl);
		document.documentElement.style.removeProperty('--accent');
		document.documentElement.style.removeProperty('--accent-secondary');
		document.documentElement.style.removeProperty('--accent-contrast');
		document.documentElement.style.removeProperty('--accent-readable');

		function CssAccentProbe() {
			const { accent, accentContrast, setAccent, resetTheme } = useTheme();
			return (
				<div>
					<span data-testid="css-accent">{accent}</span>
					<span data-testid="css-contrast">{accentContrast}</span>
					<button type="button" onClick={() => setAccent('#facc15')}>
						PickYellow
					</button>
					<button type="button" onClick={() => resetTheme()}>
						Reset
					</button>
				</div>
			);
		}

		try {
			render(
				<ThemeProvider persist={false} defaultTheme="dark">
					<CssAccentProbe />
				</ThemeProvider>
			);

			// Picks up CSS --accent without clobbering it with an inline #8b7cf6
			expect(screen.getByTestId('css-accent')).toHaveTextContent('#10b981');
			expect(document.documentElement.style.getPropertyValue('--accent')).toBe('');
			expect(document.documentElement.style.getPropertyValue('--accent-contrast')).toBe('#fafafa');

			// Explicit setAccent overrides CSS via inline property and computes dark contrast for bright yellow
			fireEvent.click(screen.getByRole('button', { name: 'PickYellow' }));
			expect(screen.getByTestId('css-accent')).toHaveTextContent('#facc15');
			expect(screen.getByTestId('css-contrast')).toHaveTextContent('#09090b');
			expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#facc15');

			// resetTheme removes inline override and returns cleanly to CSS :root --accent
			fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
			expect(screen.getByTestId('css-accent')).toHaveTextContent('#10b981');
			expect(document.documentElement.style.getPropertyValue('--accent')).toBe('');
		} finally {
			styleEl.remove();
			document.documentElement.style.removeProperty('--accent');
			document.documentElement.style.removeProperty('--accent-secondary');
			document.documentElement.style.removeProperty('--accent-contrast');
			document.documentElement.style.removeProperty('--accent-readable');
			document.documentElement.removeAttribute('data-accent-readable');
		}
	});

	it('renders Message and Stack tabs with read-only code inside the ToastProvider error inspector', () => {
		function ErrorToastProbe() {
			const { toast } = useToast();
			return (
				<button
					type="button"
					onClick={() =>
						toast({
							title: 'API Request Failed',
							message: 'Upstream node sync timed out after 10s.',
							stack: 'GatewayTimeoutError: Upstream timeout\n    at syncNodes (nodes.ts:42:11)',
							type: 'error',
						})
					}>
					TriggerError
				</button>
			);
		}

		render(
			<ToastProvider>
				<ErrorToastProbe />
			</ToastProvider>
		);

		fireEvent.click(screen.getByRole('button', { name: 'TriggerError' }));
		fireEvent.click(screen.getByRole('button', { name: 'View full error' }));

		// Default tab is Message
		const messageTab = screen.getByRole('tab', { name: 'Message' });
		const stackTab = screen.getByRole('tab', { name: 'Stack' });
		expect(messageTab).toHaveAttribute('aria-selected', 'true');
		expect(stackTab).toHaveAttribute('aria-selected', 'false');
		expect(screen.getByRole('tabpanel')).toHaveTextContent('Upstream node sync timed out after 10s.');

		// Switch to Stack tab -> read-only code block
		fireEvent.click(stackTab);
		expect(stackTab).toHaveAttribute('aria-selected', 'true');
		const panel = screen.getByRole('tabpanel');
		expect(panel).toHaveTextContent('GatewayTimeoutError: Upstream timeout');
		expect(panel).toHaveTextContent('Read-only');
		expect(panel.querySelector('[data-readonly="true"]')).not.toBeNull();
	});

	it('mirrors universal Ctrl shortcuts to Alt by default, auto-prefixes custom shortcuts with Alt, and respects altMirror={false}', () => {
		const onAccount = vi.fn();
		const onPalette = vi.fn();

		function ShortcutsProbe() {
			const { state } = useSidebar();
			const { isHelpOpen, shortcuts } = useShortcuts();
			useShortcut('a', onAccount, { description: 'Open account' });
			return (
				<div>
					<span data-testid="sidebar-state">{state}</span>
					<span data-testid="help-open">{String(isHelpOpen)}</span>
					<span data-testid="registered-keys">{shortcuts.map((s) => `${s.key}${s.altMirrorKey ? `|${s.altMirrorKey}` : ''}`).join(',')}</span>
					<input aria-label="Text field" />
				</div>
			);
		}

		render(
			<SidebarProvider defaultState="open">
				<ShortcutsProvider onCommandPalette={onPalette}>
					<ShortcutsProbe />
				</ShortcutsProvider>
			</SidebarProvider>
		);

		// Bare 'a' custom shortcut auto-prefixes to 'Alt + A' and universal Ctrl shortcuts receive Alt mirrors
		const keysText = screen.getByTestId('registered-keys').textContent ?? '';
		expect(keysText).toContain('Ctrl + K|Alt + K');
		expect(keysText).toContain('Ctrl + B|Alt + B');
		expect(keysText).toContain('Alt + A');

		// Pseudo-Alt mirror Alt + / toggles help modal
		fireEvent.keyDown(window, { key: '/', altKey: true });
		expect(screen.getByTestId('help-open')).toHaveTextContent('true');
		fireEvent.keyDown(window, { key: 'Escape' });
		expect(screen.getByTestId('help-open')).toHaveTextContent('false');

		// Pseudo-Alt mirror Alt + B toggles sidebar
		fireEvent.keyDown(window, { key: 'b', code: 'KeyB', altKey: true });
		expect(screen.getByTestId('sidebar-state')).toHaveTextContent('closed');

		// Pseudo-Alt mirror Alt + K fires command palette
		fireEvent.keyDown(window, { key: 'k', code: 'KeyK', altKey: true });
		expect(onPalette).toHaveBeenCalledTimes(1);

		// Custom Alt + A fires handler (even with macOS Option diacritic e.key='å' + e.code='KeyA')
		fireEvent.keyDown(window, { key: 'å', code: 'KeyA', altKey: true });
		expect(onAccount).toHaveBeenCalledTimes(1);

		// Does not fire custom Alt + A when focused inside an input field
		const input = screen.getByLabelText('Text field');
		fireEvent.keyDown(input, { key: 'a', code: 'KeyA', altKey: true });
		expect(onAccount).toHaveBeenCalledTimes(1);
	});

	it('toggles Rainbow Mode when typing r + a + i + n + b + o + w in succession and ignores input fields', () => {
		document.documentElement.removeAttribute('data-rainbow');
		function RainbowProbe() {
			const { isRainbowMode, shortcuts } = useShortcuts();
			const rainbowItem = shortcuts.find((s) => s.key === 'R + A + I + N + B + O + W');
			return (
				<div>
					<span data-testid="rainbow-state">{String(isRainbowMode)}</span>
					<span data-testid="rainbow-colors">{rainbowItem?.keyColors?.join(',') ?? ''}</span>
					<input aria-label="Search input" />
				</div>
			);
		}

		render(
			<ShortcutsProvider>
				<RainbowProbe />
			</ShortcutsProvider>
		);

		expect(screen.getByTestId('rainbow-colors').textContent?.split(',')).toHaveLength(7);

		// Typing inside an input must NOT toggle rainbow mode
		const input = screen.getByLabelText('Search input');
		for (const ch of 'rainbow') {
			fireEvent.keyDown(input, { key: ch });
		}
		expect(screen.getByTestId('rainbow-state')).toHaveTextContent('false');
		expect(document.documentElement.hasAttribute('data-rainbow')).toBe(false);

		// Typing outside inputs toggles ON
		for (const ch of 'rainbow') {
			fireEvent.keyDown(window, { key: ch });
		}
		expect(screen.getByTestId('rainbow-state')).toHaveTextContent('true');
		expect(document.documentElement.getAttribute('data-rainbow')).toBe('true');

		// Typing again toggles OFF
		for (const ch of 'rainbow') {
			fireEvent.keyDown(window, { key: ch });
		}
		expect(screen.getByTestId('rainbow-state')).toHaveTextContent('false');
		expect(document.documentElement.hasAttribute('data-rainbow')).toBe(false);
	});

	it('exposes activeModifier on Ctrl/Alt hold so inline ShortcutKeycap badges pop up directly on matching page elements', async () => {
		function KeycapProbe() {
			const { activeModifier } = useShortcuts();
			return (
				<div>
					<span data-testid="active-mod">{activeModifier ?? 'none'}</span>
					<button type="button" className="relative">
						Toggle Sidebar
						<ShortcutKeycap shortcut="Ctrl + B" scope="universal" />
					</button>
					<button type="button" className="relative">
						Open Account
						<ShortcutKeycap shortcut="Alt + A" scope="custom" />
					</button>
				</div>
			);
		}

		const { container } = render(
			<ShortcutsProvider modifierHintDelay={0}>
				<KeycapProbe />
			</ShortcutsProvider>
		);

		expect(screen.getByTestId('active-mod')).toHaveTextContent('none');
		expect(container.querySelectorAll('[data-xrx-shortcut-keycap]')).toHaveLength(0);

		// Holding Ctrl pops up ONLY universal Ctrl keycaps (B)
		fireEvent.keyDown(window, { key: 'Control', ctrlKey: true });
		expect(screen.getByTestId('active-mod')).toHaveTextContent('ctrl');
		const ctrlCaps = Array.from(container.querySelectorAll('[data-xrx-shortcut-keycap]')).map((el) => el.textContent);
		expect(ctrlCaps).toEqual(['B']);

		fireEvent.keyUp(window, { key: 'Control' });
		expect(screen.getByTestId('active-mod')).toHaveTextContent('none');
		await waitFor(() => {
			expect(container.querySelectorAll('[data-xrx-shortcut-keycap]')).toHaveLength(0);
		});

		// Holding Alt pops up BOTH custom Alt keycaps (A) AND mirrored universal keycaps (B)
		fireEvent.keyDown(window, { key: 'Alt', altKey: true });
		expect(screen.getByTestId('active-mod')).toHaveTextContent('alt');
		const altCaps = Array.from(container.querySelectorAll('[data-xrx-shortcut-keycap]')).map((el) => el.textContent);
		expect(altCaps).toEqual(['B', 'A']);

		// Pressing ArrowUp / ArrowDown while Alt stays held keeps the keycaps visible until Alt is released
		fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true });
		expect(screen.getByTestId('active-mod')).toHaveTextContent('alt');
		expect(container.querySelectorAll('[data-xrx-shortcut-keycap]')).toHaveLength(2);

		fireEvent.keyUp(window, { key: 'Alt' });
		await waitFor(() => {
			expect(container.querySelectorAll('[data-xrx-shortcut-keycap]')).toHaveLength(0);
		});
	});

	it('layers element, page, smart, and global items in ContextMenuProvider and bypasses on Shift + Right-Click', async () => {
		const onRename = vi.fn();
		const onDelete = vi.fn();
		const onPageAction = vi.fn();

		function ContextMenuProbe() {
			usePageContextMenu([{ label: 'Export page', onSelect: onPageAction }]);
			const rowZone = useContextMenuZone([{ label: 'Delete row', danger: true, onSelect: onDelete }]);
			return (
				<ContextMenu items={[{ label: 'Rename card', shortcut: 'F2', onSelect: onRename }]}>
					<div data-testid="card">
						<div data-testid="row" {...rowZone}>
							Row 1
						</div>
						<a data-testid="link" href="https://xernerx.com">
							Xernerx
						</a>
					</div>
				</ContextMenu>
			);
		}

		render(
			<ThemeProvider persist={false} defaultTheme="dark">
				<ContextMenuProvider>
					<ContextMenuProbe />
				</ContextMenuProvider>
			</ThemeProvider>
		);

		// Right-click on nested row: stacks Row -> Card -> Page -> Global defaults
		fireEvent.contextMenu(screen.getByTestId('row'), { clientX: 120, clientY: 140 });
		const menu = screen.getByRole('menu');
		expect(menu).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Delete row/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Rename card/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Export page/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Back/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Forward/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Refresh/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Print/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Theme/i })).toBeInTheDocument();

		// Clicking an item executes handler and closes menu
		fireEvent.click(screen.getByRole('menuitem', { name: /Delete row/i }));
		expect(onDelete).toHaveBeenCalledTimes(1);
		await waitFor(() => {
			expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		});

		// Right-clicking a link injects smart link actions
		fireEvent.contextMenu(screen.getByTestId('link'), { clientX: 80, clientY: 80 });
		expect(screen.getByRole('menuitem', { name: /Open link in new tab/i })).toBeInTheDocument();
		expect(screen.getByRole('menuitem', { name: /Copy link address/i })).toBeInTheDocument();
		fireEvent.keyDown(window, { key: 'Escape' });
		await waitFor(() => {
			expect(screen.queryByRole('menu')).not.toBeInTheDocument();
		});

		// Shift + Right-Click leaves native browser menu untouched
		fireEvent.contextMenu(screen.getByTestId('row'), { clientX: 100, clientY: 100, shiftKey: true });
		expect(screen.queryByRole('menu')).not.toBeInTheDocument();
	});

	it('rewrites HTTP/WS URLs across local, custom stages (staging/beta), canary, and public modes in EnvironmentProvider', () => {
		function EnvProbe() {
			const env = useEnvironment();
			return (
				<div>
					<span data-testid="env-name">{env.environment}</span>
					<span data-testid="env-is-staging">{String(env.isEnvironment('staging'))}</span>
					<span data-testid="env-api">{env.getEnvUrl('https://api.xernerx.com/v1/health')}</span>
					<span data-testid="env-ws">{env.getEnvUrl('wss://api.xernerx.com/ws')}</span>
					<span data-testid="env-root">{env.getEnvUrl('https://xernerx.com')}</span>
					<button type="button" onClick={() => env.setEnvironment('staging')}>
						SetStaging
					</button>
					<button type="button" onClick={() => env.setEnvironment('beta')}>
						SetBeta
					</button>
					<button type="button" onClick={() => env.setEnvironment('canary')}>
						SetCanary
					</button>
					<button type="button" onClick={() => env.setEnvironment('public')}>
						SetPublic
					</button>
				</div>
			);
		}

		render(
			<EnvironmentProvider {...XERNERX_ENVIRONMENT_PRESET} stages={['dev', 'staging', 'canary', 'beta', 'public']} initialEnvironment="dev">
				<EnvProbe />
			</EnvironmentProvider>
		);

		// JSDOM runs on localhost -> local port routing with ws: downgrade
		expect(screen.getByTestId('env-name')).toHaveTextContent('dev');
		expect(screen.getByTestId('env-api')).toHaveTextContent('http://localhost:4001/v1/health');
		expect(screen.getByTestId('env-ws')).toHaveTextContent('ws://localhost:4001/ws');
		expect(screen.getByTestId('env-root')).toHaveTextContent('http://localhost:4000');

		// Switch to custom stage 'staging' -> subdomain injection + isEnvironment('staging')
		fireEvent.click(screen.getByRole('button', { name: 'SetStaging' }));
		expect(screen.getByTestId('env-is-staging')).toHaveTextContent('true');
		expect(screen.getByTestId('env-api')).toHaveTextContent('https://api.staging.xernerx.com/v1/health');
		expect(screen.getByTestId('env-ws')).toHaveTextContent('wss://api.staging.xernerx.com/ws');
		expect(screen.getByTestId('env-root')).toHaveTextContent('https://www.staging.xernerx.com');

		// Switch to custom stage 'beta'
		fireEvent.click(screen.getByRole('button', { name: 'SetBeta' }));
		expect(screen.getByTestId('env-api')).toHaveTextContent('https://api.beta.xernerx.com/v1/health');

		// Switch to canary -> subdomain injection
		fireEvent.click(screen.getByRole('button', { name: 'SetCanary' }));
		expect(screen.getByTestId('env-api')).toHaveTextContent('https://api.canary.xernerx.com/v1/health');
		expect(screen.getByTestId('env-ws')).toHaveTextContent('wss://api.canary.xernerx.com/ws');
		expect(screen.getByTestId('env-root')).toHaveTextContent('https://www.canary.xernerx.com');

		// Switch to public -> canonical URLs
		fireEvent.click(screen.getByRole('button', { name: 'SetPublic' }));
		expect(screen.getByTestId('env-api')).toHaveTextContent('https://api.xernerx.com/v1/health');
		expect(screen.getByTestId('env-root')).toHaveTextContent('https://xernerx.com');
	});

	it('tracks multi-source dirty forms, handles Ctrl+S / Alt+R, and unifies ToastProvider.remind() into one bar', async () => {
		const onSaveProfile = vi.fn();
		const onResetProfile = vi.fn();
		const onSaveRemind = vi.fn();
		const onNavigate = vi.fn();

		function DirtyProbe() {
			const [profileDirty, setProfileDirty] = React.useState(false);
			const dirty = useDirtyState();
			const { remind } = useToast();

			useDirtyTracker({
				id: 'profile',
				isDirty: profileDirty,
				label: 'Profile',
				onSave: () => {
					onSaveProfile();
					setProfileDirty(false);
				},
				onReset: () => {
					onResetProfile();
					setProfileDirty(false);
				},
			});

			return (
				<div>
					<span data-testid="dirty-count">{dirty.dirtyCount}</span>
					<button type="button" onClick={() => setProfileDirty(true)}>
						DirtyProfile
					</button>
					<button
						type="button"
						onClick={() =>
							remind(
								true,
								() => {
									onSaveRemind();
									remind(false);
								},
								() => remind(false)
							)
						}>
						TriggerRemind
					</button>
					<button type="button" onClick={() => dirty.guardNavigation(onNavigate, '/other')}>
						NavAway
					</button>
				</div>
			);
		}

		const { container } = render(
			<DirtyStateProvider>
				<ToastProvider>
					<DirtyProbe />
				</ToastProvider>
			</DirtyStateProvider>
		);

		expect(screen.getByTestId('dirty-count')).toHaveTextContent('0');
		expect(container.querySelectorAll('[data-xrx-dirty-bar="true"]')).toHaveLength(0);

		// Mark profile dirty + trigger ToastProvider.remind() -> unified into ONE bar with count = 2
		fireEvent.click(screen.getByRole('button', { name: 'DirtyProfile' }));
		fireEvent.click(screen.getByRole('button', { name: 'TriggerRemind' }));
		expect(screen.getByTestId('dirty-count')).toHaveTextContent('2');
		expect(container.querySelectorAll('[data-xrx-dirty-bar="true"]')).toHaveLength(1);
		expect(screen.getByText('2 sections')).toBeInTheDocument();

		// Ctrl + S saves all dirty entries across both useDirtyTracker and ToastProvider.remind
		fireEvent.keyDown(window, { key: 's', ctrlKey: true });
		await waitFor(() => {
			expect(onSaveProfile).toHaveBeenCalledTimes(1);
			expect(onSaveRemind).toHaveBeenCalledTimes(1);
			expect(screen.getByTestId('dirty-count')).toHaveTextContent('0');
		});

		// Re-dirty and verify guardNavigation blocks programmatic navigation while dirty, then reset with Alt + R
		fireEvent.click(screen.getByRole('button', { name: 'DirtyProfile' }));
		expect(screen.getByTestId('dirty-count')).toHaveTextContent('1');
		fireEvent.click(screen.getByRole('button', { name: 'NavAway' }));
		expect(onNavigate).not.toHaveBeenCalled();

		fireEvent.keyDown(window, { key: 'r', code: 'KeyR', altKey: true });
		expect(onResetProfile).toHaveBeenCalledTimes(1);
		expect(screen.getByTestId('dirty-count')).toHaveTextContent('0');

		// Once clean, guardNavigation allows navigation immediately
		fireEvent.click(screen.getByRole('button', { name: 'NavAway' }));
		expect(onNavigate).toHaveBeenCalledTimes(1);
	});

	it('intercepts Electron window close requests while dirty and allows custom modal confirmation', () => {
		const confirmClose = vi.fn();
		const onBlocked = vi.fn();
		let triggerNativeClose: (() => void) | null = null;

		const win = window as unknown as { electron?: Record<string, unknown> };
		const prevElectron = win.electron;
		win.electron = {
			isXernerxDesktop: true,
			onBeforeClose: (cb: () => void) => {
				triggerNativeClose = cb;
				return () => {
					triggerNativeClose = null;
				};
			},
			confirmClose,
		};

		function ElectronDirtyProbe() {
			const [dirty, setDirty] = React.useState(true);
			useDirtyTracker({
				id: 'doc',
				isDirty: dirty,
				label: 'Document',
				onSave: () => setDirty(false),
				onReset: () => setDirty(false),
			});
			return <span data-testid="doc-dirty">{String(dirty)}</span>;
		}

		try {
			render(
				<DirtyStateProvider onBlockedNavigation={onBlocked}>
					<ElectronDirtyProbe />
				</DirtyStateProvider>
			);

			// Native Electron close attempt while dirty is blocked and handed to custom modal callback
			expect(triggerNativeClose).not.toBeNull();
			act(() => {
				triggerNativeClose?.();
			});
			expect(confirmClose).not.toHaveBeenCalled();
			expect(onBlocked).toHaveBeenCalledTimes(1);
			expect(onBlocked.mock.calls[0]?.[0]).toBe('window:close');

			// Confirming inside custom modal calls proceed() -> invokes Electron confirmClose()
			const proceed = onBlocked.mock.calls[0]?.[1] as () => void;
			act(() => {
				proceed();
			});
			expect(confirmClose).toHaveBeenCalledTimes(1);
		} finally {
			win.electron = prevElectron;
		}
	});

	it('inherits --shape, --animate, --gradient, and --glow from CSS :root and supports live overrides + resetTheme()', () => {
		const root = document.documentElement;
		const styleEl = document.createElement('style');
		styleEl.textContent = ':root { --shape: squircle; --animate: linear; --gradient: sunset; --glow: static; }';
		document.head.appendChild(styleEl);

		function StyleTokensProbe() {
			const theme = useTheme();
			return (
				<div>
					<span data-testid="shape">{theme.shape}</span>
					<span data-testid="animate">{theme.animate}</span>
					<span data-testid="gradient">{theme.gradient}</span>
					<span data-testid="glow">{theme.glow}</span>
					<span data-testid="gradients-enabled">{String(theme.gradientsEnabled)}</span>
					<button type="button" onClick={() => theme.setShape('square')}>
						SetSquare
					</button>
					<button type="button" onClick={() => theme.setAnimate('none')}>
						SetNoAnim
					</button>
					<button type="button" onClick={() => theme.setGradient('none')}>
						SetNoGrad
					</button>
					<button type="button" onClick={() => theme.setGlow('none')}>
						SetNoGlow
					</button>
					<button type="button" onClick={() => theme.resetTheme()}>
						ResetAll
					</button>
				</div>
			);
		}

		try {
			render(
				<ThemeProvider persist={false}>
					<StyleTokensProbe />
				</ThemeProvider>
			);

			expect(screen.getByTestId('shape')).toHaveTextContent('squircle');
			expect(screen.getByTestId('animate')).toHaveTextContent('linear');
			expect(screen.getByTestId('gradient')).toHaveTextContent('sunset');
			expect(screen.getByTestId('glow')).toHaveTextContent('static');
			expect(screen.getByTestId('gradients-enabled')).toHaveTextContent('true');
			expect(root.getAttribute('data-shape')).toBe('squircle');
			expect(root.getAttribute('data-animate')).toBe('linear');
			expect(root.getAttribute('data-gradient')).toBe('sunset');
			expect(root.getAttribute('data-glow')).toBe('static');

			// Runtime overrides + kill-switches
			fireEvent.click(screen.getByRole('button', { name: 'SetSquare' }));
			fireEvent.click(screen.getByRole('button', { name: 'SetNoAnim' }));
			fireEvent.click(screen.getByRole('button', { name: 'SetNoGrad' }));
			fireEvent.click(screen.getByRole('button', { name: 'SetNoGlow' }));
			expect(screen.getByTestId('shape')).toHaveTextContent('square');
			expect(screen.getByTestId('animate')).toHaveTextContent('none');
			expect(screen.getByTestId('gradient')).toHaveTextContent('none');
			expect(screen.getByTestId('glow')).toHaveTextContent('none');
			expect(screen.getByTestId('gradients-enabled')).toHaveTextContent('false');

			// Reset returns to CSS :root stylesheet tokens
			fireEvent.click(screen.getByRole('button', { name: 'ResetAll' }));
			expect(screen.getByTestId('shape')).toHaveTextContent('squircle');
			expect(screen.getByTestId('animate')).toHaveTextContent('linear');
			expect(screen.getByTestId('gradient')).toHaveTextContent('sunset');
			expect(screen.getByTestId('glow')).toHaveTextContent('static');
		} finally {
			styleEl.remove();
			root.style.removeProperty('--shape');
			root.style.removeProperty('--animate');
			root.style.removeProperty('--gradient');
			root.style.removeProperty('--glow');
			root.style.removeProperty('--gradient-from');
			root.style.removeProperty('--gradient-to');
			root.style.removeProperty('--accent-gradient');
			root.style.removeProperty('--accent-gradient-soft');
			root.removeAttribute('data-shape');
			root.removeAttribute('data-animate');
			root.removeAttribute('data-gradient');
			root.removeAttribute('data-glow');
		}
	});

	it('promotes ToastProvider via popover="manual", supports ariaNotify/region, pauses on keyboard focus, and persists duration={0}', async () => {
		vi.useFakeTimers();
		const docWithNotify = document as Document & { ariaNotify?: (text: string) => void };
		const prevAriaNotify = docWithNotify.ariaNotify;
		const notifySpy = vi.fn();
		docWithNotify.ariaNotify = notifySpy;

		function PersistentToastProbe() {
			const { toast } = useToast();
			return (
				<div>
					<button type="button" onClick={() => toast({ title: 'Permanent Error', message: 'Check token.', type: 'error', duration: 0, action: { label: 'Retry', onClick: () => {} } })}>
						Persistent
					</button>
					<button type="button" onClick={() => toast({ title: 'Timed Notice', type: 'info', duration: 1000 })}>
						Timed
					</button>
				</div>
			);
		}

		try {
			const { container } = render(
				<ToastProvider>
					<PersistentToastProbe />
				</ToastProvider>
			);

			// Always-present accessible region + manual popover attribute
			expect(screen.getByRole('region', { name: 'Notifications' })).toBeInTheDocument();
			const region = container.querySelector('[data-xrx-toast-region]')!;
			expect(region).toHaveAttribute('popover', 'manual');

			// Persistent toast (duration: 0) announces via ariaNotify (with "Actions available."), has no progress bar, and stays past 10s
			fireEvent.click(screen.getByRole('button', { name: 'Persistent' }));
			expect(notifySpy).toHaveBeenCalledWith('Permanent Error. Check token. Actions available.');
			expect(region.querySelector('[data-xrx-toast-progress]')).toBeNull();

			act(() => {
				vi.advanceTimersByTime(10000);
			});
			expect(screen.getByText('Permanent Error')).toBeInTheDocument();

			// Timed toast pauses while focus is inside the toast stack, then auto-dismisses after blur
			fireEvent.click(screen.getByRole('button', { name: 'Timed' }));
			const dismissBtns = region.querySelectorAll<HTMLButtonElement>('[data-xrx-toast-dismiss]');
			expect(dismissBtns.length).toBeGreaterThanOrEqual(2);
			fireEvent.focus(dismissBtns[0]!);

			act(() => {
				vi.advanceTimersByTime(2000);
			});
			expect(screen.getByText('Timed Notice')).toBeInTheDocument();
			expect(region.querySelector('[data-xrx-toast-progress]')).toHaveStyle({ width: '100%' });

			fireEvent.blur(dismissBtns[0]!, { relatedTarget: document.body });
			act(() => {
				vi.advanceTimersByTime(1100);
			});
			// Wait for Framer Motion exit animation (real RAF clock) to unmount the dismissed toast
			vi.useRealTimers();
			await waitFor(() => {
				expect(screen.queryByText('Timed Notice')).not.toBeInTheDocument();
			});
		} finally {
			docWithNotify.ariaNotify = prevAriaNotify;
			vi.useRealTimers();
		}
	});

	it('parses ToastProvider location keywords (corners, edges, middle shorthand, reversed order) and updates positioning dynamically', () => {
		expect(parseToastLocation(undefined)).toEqual({ x: 'right', y: 'bottom' });
		expect(parseToastLocation(undefined, true)).toEqual({ x: 'left', y: 'bottom' });
		expect(parseToastLocation('left top')).toEqual({ x: 'left', y: 'top' });
		expect(parseToastLocation('top left')).toEqual({ x: 'left', y: 'top' });
		expect(parseToastLocation('middle top')).toEqual({ x: 'middle', y: 'top' });
		expect(parseToastLocation('middle')).toEqual({ x: 'middle', y: 'bottom' });
		expect(parseToastLocation('left')).toEqual({ x: 'left', y: 'middle' });
		expect(parseToastLocation('right')).toEqual({ x: 'right', y: 'middle' });
		expect(parseToastLocation('top')).toEqual({ x: 'middle', y: 'top' });
		expect(parseToastLocation('bottom')).toEqual({ x: 'middle', y: 'bottom' });
		expect(parseToastLocation('middle middle')).toEqual({ x: 'middle', y: 'middle' });

		function LocationProbe() {
			const { location, setLocation, toast } = useToast();
			return (
				<div>
					<span data-testid="toast-loc">{location}</span>
					<button type="button" onClick={() => setLocation('middle top')}>
						MoveMiddleTop
					</button>
					<button type="button" onClick={() => setLocation('middle')}>
						MoveMiddle
					</button>
					<button type="button" onClick={() => toast({ title: 'Placed Toast', type: 'info' })}>
						Fire
					</button>
				</div>
			);
		}

		const { container } = render(
			<ToastProvider location="left top">
				<LocationProbe />
			</ToastProvider>
		);

		const region = container.querySelector('[data-xrx-toast-region]')!;
		expect(screen.getByTestId('toast-loc')).toHaveTextContent('left top');
		expect(region).toHaveAttribute('data-toast-location', 'left top');

		fireEvent.click(screen.getByRole('button', { name: 'Fire' }));
		expect(region).toHaveStyle({ top: 'calc(var(--ui-gap) + env(safe-area-inset-top, 0rem))', left: 'calc(var(--ui-gap) + env(safe-area-inset-left, 0rem))' });

		fireEvent.click(screen.getByRole('button', { name: 'MoveMiddleTop' }));
		expect(region).toHaveAttribute('data-toast-location', 'middle top');
		expect(region).toHaveStyle({ left: '50%', transform: 'translateX(-50%)' });

		fireEvent.click(screen.getByRole('button', { name: 'MoveMiddle' }));
		expect(region).toHaveAttribute('data-toast-location', 'middle bottom');
	});

	it('returns the generated toast id from toast() so callers can pass it to dismiss(id)', () => {
		let lastId = '';

		function ReturnIdProbe() {
			const { toast, dismiss } = useToast();
			return (
				<div>
					<button
						type="button"
						onClick={() => {
							lastId = toast({ title: 'Removable Toast', type: 'info', duration: 0 });
						}}>
						Spawn
					</button>
					<button type="button" onClick={() => dismiss(lastId)}>
						Remove
					</button>
				</div>
			);
		}

		render(
			<ToastProvider>
				<ReturnIdProbe />
			</ToastProvider>
		);

		fireEvent.click(screen.getByRole('button', { name: 'Spawn' }));
		expect(typeof lastId).toBe('string');
		expect(lastId.length).toBeGreaterThan(0);
		expect(screen.getByText('Removable Toast')).toBeInTheDocument();

		fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
		expect(screen.queryByText('Removable Toast')).not.toBeInTheDocument();
	});

	it('defaults CookieProvider categories to essential only and supports opt-in and custom categories', () => {
		let capturedCategories: string[] = [];
		let capturedPrefs: Record<string, boolean | string | undefined> | null = null;

		function DefaultCookieHarness() {
			const { categories, preferences, updatePreferences } = useCookie();
			capturedCategories = categories.map((c) => c.key);
			capturedPrefs = preferences;
			return (
				<button type="button" onClick={() => updatePreferences({ essential: false, functional: true, analytics: true, marketing: true })}>
					SaveDefault
				</button>
			);
		}

		function CustomCookieHarness() {
			const { categories, preferences, updatePreferences } = useCookie();
			capturedCategories = categories.map((c) => c.key);
			capturedPrefs = preferences;
			return (
				<button type="button" onClick={() => updatePreferences({ essential: true, functional: false, analytics: true, marketing: false, optional: true })}>
					SaveCustom
				</button>
			);
		}

		const first = render(
			<CookieProvider>
				<DefaultCookieHarness />
			</CookieProvider>
		);
		expect(capturedCategories).toEqual(['essential']);
		fireEvent.click(screen.getByRole('button', { name: 'SaveDefault' }));
		expect(capturedPrefs).toMatchObject({ essential: true, functional: false, analytics: false, marketing: false });
		first.unmount();

		render(
			<CookieProvider categories={{ analytics: false, optional: { label: 'Optional', description: 'Non-essential demo cookies' } }}>
				<CustomCookieHarness />
			</CookieProvider>
		);
		expect(capturedCategories).toEqual(['essential', 'optional']);
		fireEvent.click(screen.getByRole('button', { name: 'SaveCustom' }));
		expect(capturedPrefs).toMatchObject({ essential: true, functional: false, analytics: false, marketing: false, optional: true });
	});

	it('renders custom LoadingProvider renderLoading seamlessly with delay, minDuration, and activeLoaders', () => {
		vi.useFakeTimers();
		try {
			function LoadingProbe() {
				const { isLoading, message, activeLoaders, setLoading, registerLoader, unregisterLoader } = useLoading();
				return (
					<div>
						<span data-testid="state">{isLoading ? 'loading' : 'idle'}</span>
						<span data-testid="msg">{message ?? 'none'}</span>
						<span data-testid="ids">{activeLoaders.join(',')}</span>
						<button type="button" onClick={() => setLoading(true, 'Booting')}>
							Start
						</button>
						<button type="button" onClick={() => setLoading(false)}>
							Stop
						</button>
						<button type="button" onClick={() => registerLoader('sync', 'Syncing')}>
							Reg
						</button>
						<button type="button" onClick={() => unregisterLoader('sync')}>
							Unreg
						</button>
					</div>
				);
			}

			render(
				<LoadingProvider
					delay={150}
					minDuration={300}
					renderLoading={({ message, activeLoaders }) => (
						<div data-testid="global-loader">
							{message ?? 'Loading'} ({activeLoaders.length})
						</div>
					)}>
					<LoadingProbe />
				</LoadingProvider>
			);

			expect(screen.queryByTestId('global-loader')).not.toBeInTheDocument();

			fireEvent.click(screen.getByRole('button', { name: 'Start' }));
			expect(screen.getByTestId('state')).toHaveTextContent('loading');
			expect(screen.queryByTestId('global-loader')).not.toBeInTheDocument();

			act(() => {
				vi.advanceTimersByTime(150);
			});
			expect(screen.getByTestId('global-loader')).toHaveTextContent('Booting (0)');

			fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
			expect(screen.getByTestId('global-loader')).toBeInTheDocument();

			act(() => {
				vi.advanceTimersByTime(300);
			});
			expect(screen.queryByTestId('global-loader')).not.toBeInTheDocument();

			fireEvent.click(screen.getByRole('button', { name: 'Reg' }));
			expect(screen.getByTestId('ids')).toHaveTextContent('sync');
			fireEvent.click(screen.getByRole('button', { name: 'Unreg' }));
			expect(screen.getByTestId('ids')).toHaveTextContent('');
		} finally {
			vi.useRealTimers();
		}
	});

	it('persists open/closed sidebar state in localStorage only when persistState is enabled', () => {
		const store = new Map<string, string>();
		const mockStorage: Storage = {
			get length() {
				return store.size;
			},
			clear: () => store.clear(),
			getItem: (key) => store.get(key) ?? null,
			key: (index) => Array.from(store.keys())[index] ?? null,
			removeItem: (key) => {
				store.delete(key);
			},
			setItem: (key, value) => {
				store.set(key, String(value));
			},
		};
		const prevDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
		Object.defineProperty(window, 'localStorage', { configurable: true, value: mockStorage });

		try {
			function SidebarStateProbe() {
				const { state, toggle, hide, show } = useSidebar();
				return (
					<div>
						<span data-testid="state">{state}</span>
						<button type="button" onClick={toggle}>
							Toggle
						</button>
						<button type="button" onClick={hide}>
							Hide
						</button>
						<button type="button" onClick={show}>
							Show
						</button>
					</div>
				);
			}

			// Default: persistState=false does not touch localStorage
			const unpersisted = render(
				<SidebarProvider defaultState="open">
					<SidebarStateProbe />
				</SidebarProvider>
			);
			fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
			expect(screen.getByTestId('state')).toHaveTextContent('closed');
			expect(window.localStorage.getItem('xernerx_sidebar_state')).toBeNull();
			unpersisted.unmount();

			// Enabled: toggle persists, hide does not overwrite, remount restores
			const first = render(
				<SidebarProvider defaultState="open" persistState>
					<SidebarStateProbe />
				</SidebarProvider>
			);
			fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
			expect(screen.getByTestId('state')).toHaveTextContent('closed');
			expect(window.localStorage.getItem('xernerx_sidebar_state')).toBe('closed');

			fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
			expect(screen.getByTestId('state')).toHaveTextContent('hidden');
			expect(window.localStorage.getItem('xernerx_sidebar_state')).toBe('closed');

			fireEvent.click(screen.getByRole('button', { name: 'Show' }));
			expect(screen.getByTestId('state')).toHaveTextContent('closed');
			first.unmount();

			const remounted = render(
				<SidebarProvider defaultState="open" persistState>
					<SidebarStateProbe />
				</SidebarProvider>
			);
			expect(screen.getByTestId('state')).toHaveTextContent('closed');
			remounted.unmount();

			// Hidden default stays hidden on mount, but show() restores persisted state
			const hiddenRoute = render(
				<SidebarProvider defaultState="hidden" persistState>
					<SidebarStateProbe />
				</SidebarProvider>
			);
			expect(screen.getByTestId('state')).toHaveTextContent('hidden');
			fireEvent.click(screen.getByRole('button', { name: 'Show' }));
			expect(screen.getByTestId('state')).toHaveTextContent('closed');
			hiddenRoute.unmount();

			// Custom key & invalid stored value ignored
			window.localStorage.setItem('custom_sidebar', 'hidden');
			const customInvalid = render(
				<SidebarProvider defaultState="open" persistState stateStorageKey="custom_sidebar">
					<SidebarStateProbe />
				</SidebarProvider>
			);
			expect(screen.getByTestId('state')).toHaveTextContent('open');
			fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
			expect(window.localStorage.getItem('custom_sidebar')).toBe('closed');
			customInvalid.unmount();
		} finally {
			if (prevDescriptor) Object.defineProperty(window, 'localStorage', prevDescriptor);
			else delete (window as { localStorage?: Storage }).localStorage;
		}
	});
});
