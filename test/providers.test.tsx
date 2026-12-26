/** @format */

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
	ThemeProvider,
	ToastProvider,
	XernerxProvider,
	computeAccentTokens,
	parsePageWidthPercent,
	useOptionalDictionary,
	useOptionalPlatform,
	useOptionalTheme,
	useTheme,
	useToast,
} from '../src/index';

function StandaloneProbe() {
	const { t } = useOptionalDictionary();
	const { platform } = useOptionalPlatform();
	const { accent } = useOptionalTheme();
	return (
		<div>
			<span data-testid="cancel">{t('common.cancel')}</span>
			<span data-testid="platform">{platform}</span>
			<span data-testid="accent">{accent}</span>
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
});
