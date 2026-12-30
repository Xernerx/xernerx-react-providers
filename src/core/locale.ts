/** @format */

export interface LocaleLanguage {
	code: string;
	name?: string;
	nativeName?: string;
	[key: string]: unknown;
}

export const DEFAULT_UI_LOCALE: Record<string, string> = {
	'common.cancel': 'Cancel',
	'common.confirm': 'Confirm',
	'common.close': 'Close',
	'common.save': 'Save',
	'common.reset': 'Reset',
	'common.search': 'Search...',
	'common.selectPlaceholder': 'Select...',
	'common.noResults': 'No results found',
	'common.copy': 'Copy',
	'common.copied': 'Copied!',
	'common.modal.close': 'Close modal',
	'common.confirm.cancel': 'Cancel',
	'common.confirm.confirm': 'Confirm',
	'common.confirm.typeToConfirm': 'Type "{keyword}" to confirm',
	'common.preventLoss.title': 'Unsaved Changes',
	'common.preventLoss.description': 'You have unsaved changes. Are you sure you want to leave?',
	'common.preventLoss.stay': 'Stay',
	'common.preventLoss.leave': 'Leave',
	'common.toastprovider.moreToasts': '+{count} more',
	'common.toastprovider.copiedError': 'Copied',
	'common.toastprovider.copyError': 'Copy error',
	'common.toastprovider.viewFullError': 'View full error',
	'common.toastprovider.clearAll': 'Clear all ({count})',
	'common.toastprovider.errorModalTitle': 'Error Details',
	'common.toastprovider.errorModalSubtitle': 'Diagnostic details for this error notification',
	'common.toastprovider.tabMessage': 'Message',
	'common.toastprovider.tabStack': 'Stack',
	'common.toastprovider.readOnly': 'Read-only',
	'common.toastprovider.location': 'Location',
	'common.toastprovider.timestamp': 'Timestamp',
	'common.toastprovider.copyFullError': 'Copy full error',
	'common.toastprovider.closeModal': 'Close',
	'common.toastprovider.description': 'Careful — you have unsaved changes!',
	'common.toastprovider.button': 'Reset',
	'common.toastprovider.button2': 'Save Changes',
	'common.dirtyState.unsavedChanges': 'You have unsaved changes',
	'common.dirtyState.unsavedCount': '{count} sections',
	'common.dirtyState.resetBtn': 'Reset',
	'common.dirtyState.saveBtn': 'Save Changes',
	'common.dirtyState.savingBtn': 'Saving...',
	'common.shortcuts.title': 'Keyboard Shortcuts',
	'common.shortcuts.subtitle': 'Navigate faster with keyboard controls',
	'common.shortcuts.altMirrorHint': 'Every universal Ctrl shortcut also responds to Alt — so you can always use Alt without clashing with browser shortcuts.',
	'common.shortcuts.searchPlaceholder': 'Filter shortcuts...',
	'common.shortcuts.empty': 'No matching shortcuts',
	'common.shortcuts.category.universal': 'Universal',
	'common.shortcuts.category.custom': 'Custom',
	'common.shortcuts.or': 'or',
	'common.shortcuts.items.toggleHelp': 'Open keyboard shortcuts',
	'common.shortcuts.items.searchOrPalette': 'Focus search bar',
	'common.shortcuts.items.toggleSidebar': 'Toggle sidebar',
	'common.shortcuts.items.saveChanges': 'Save unsaved changes',
	'common.shortcuts.items.copyUrl': 'Copy current URL',
	'common.shortcuts.copiedUrl': 'URL copied to clipboard',
	'common.contextMenu.back': 'Back',
	'common.contextMenu.forward': 'Forward',
	'common.contextMenu.refresh': 'Refresh',
	'common.contextMenu.reload': 'Reload',
	'common.contextMenu.print': 'Print...',
	'common.contextMenu.inspect': 'Inspect',
	'common.contextMenu.copyUrl': 'Copy URL',
	'common.contextMenu.copySelection': 'Copy selection',
	'common.contextMenu.cut': 'Cut',
	'common.contextMenu.paste': 'Paste',
	'common.contextMenu.selectAll': 'Select all',
	'common.contextMenu.openLinkNewTab': 'Open link in new tab',
	'common.contextMenu.copyLink': 'Copy link address',
	'common.contextMenu.linkCopied': 'Link copied to clipboard',
	'common.contextMenu.theme': 'Theme',
	'common.contextMenu.themeLight': 'Light',
	'common.contextMenu.themeDark': 'Dark',
	'common.contextMenu.themeSystem': 'System',
	'common.contextMenu.toggleSidebar': 'Toggle sidebar',
	'common.contextMenu.shortcuts': 'Keyboard shortcuts',
	'common.contextMenu.nativeHint': 'Shift + Right-click for browser menu',
	'common.cookie.title': 'Cookie Preferences',
	'common.cookie.description': 'We use essential cookies to keep this app working and optional cookies to remember your preferences.',
	'common.cookie.acceptAll': 'Accept All',
	'common.cookie.essentialOnly': 'Essential Only',
	'common.cookie.manage': 'Manage',
	'common.cookie.savePreferences': 'Save Preferences',
	'common.cookie.policyLink': 'Cookie Policy',
	'common.cookie.categories.essential.label': 'Essential',
	'common.cookie.categories.essential.description': 'Required for core functionality',
	'common.cookie.categories.functional.label': 'Functional',
	'common.cookie.categories.functional.description': 'Remembers theme and UI preferences',
	'common.cookie.categories.analytics.label': 'Analytics',
	'common.cookie.categories.analytics.description': 'Helps improve product performance',
	'common.cookie.categories.marketing.label': 'Marketing',
	'common.cookie.categories.marketing.description': 'Optional promotional content',
	'common.windowControls.minimize': 'Minimize',
	'common.windowControls.maximize': 'Maximize',
	'common.windowControls.restore': 'Restore',
	'common.windowControls.close': 'Close',
	'common.windowControls.dock': 'Dock window',
	'feedback.error.title': 'Something went wrong!',
	'feedback.error.description': 'An unexpected error occurred while loading this page. Please try again.',
	'feedback.error.details': 'Error Details:',
	'feedback.error.unknown': 'Unknown error occurred.',
	'feedback.error.digest': 'Error ID: ',
	'feedback.error.retry': 'Try Again',
	'feedback.notFound.title': 'Page Not Found',
	'feedback.notFound.description': 'The page you are looking for does not exist or has been moved.',
	'feedback.notFound.backHome': 'Back to Home',
};

export function getNestedValue(obj: Record<string, unknown> | undefined | null, path: string): unknown {
	if (!obj) return undefined;
	if (path in obj && typeof obj[path] !== 'object') {
		return obj[path];
	}
	return path.split('.').reduce<unknown>((acc, part) => {
		if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
			return (acc as Record<string, unknown>)[part];
		}
		return undefined;
	}, obj);
}

export function interpolate(template: string, variables?: Record<string, string | number>): string {
	if (!variables) return template;
	return Object.entries(variables).reduce((str, [key, val]) => str.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val)), template);
}

export function createTranslator(dictionary: Record<string, unknown> = {}, fallbackDictionary?: Record<string, unknown>) {
	return function translate(path: string, variables?: Record<string, string | number>): string {
		let value = getNestedValue(dictionary, path);
		if (value === undefined && fallbackDictionary) {
			value = getNestedValue(fallbackDictionary, path);
		}
		if (value === undefined) {
			value = DEFAULT_UI_LOCALE[path];
		}
		if (value === undefined || value === null || typeof value === 'object') {
			return path;
		}
		return interpolate(String(value), variables);
	};
}
