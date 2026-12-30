/** @format */

export type ToastLocationX = 'left' | 'middle' | 'right';
export type ToastLocationY = 'top' | 'middle' | 'bottom';
export type ToastLocation = ToastLocationX | ToastLocationY | `${ToastLocationX} ${ToastLocationY}` | `${ToastLocationY} ${ToastLocationX}`;

export function parseToastLocation(raw?: string | null, fallbackRightAligned = false, defaultY: ToastLocationY = 'bottom'): { x: ToastLocationX; y: ToastLocationY } {
	const defaultX: ToastLocationX = fallbackRightAligned ? 'left' : 'right';
	if (!raw || typeof raw !== 'string') return { x: defaultX, y: defaultY };

	const tokens = raw
		.trim()
		.toLowerCase()
		.split(/[\s-]+/)
		.map((token) => (token === 'center' ? 'middle' : token))
		.filter(Boolean);

	if (tokens.length === 0) return { x: defaultX, y: defaultY };

	if (tokens.length === 1) {
		const single = tokens[0];
		if (single === 'left') return { x: 'left', y: 'middle' };
		if (single === 'right') return { x: 'right', y: 'middle' };
		if (single === 'top') return { x: 'middle', y: 'top' };
		if (single === 'bottom') return { x: 'middle', y: 'bottom' };
		if (single === 'middle') return { x: 'middle', y: defaultY };
		return { x: defaultX, y: defaultY };
	}

	let x: ToastLocationX | null = null;
	let y: ToastLocationY | null = null;
	for (const token of tokens.slice(0, 2)) {
		if (token === 'left' || token === 'right') x = token;
		else if (token === 'top' || token === 'bottom') y = token;
	}
	if (x === null && y === null) {
		if (tokens[0] === 'middle' && tokens[1] === 'middle') return { x: 'middle', y: 'middle' };
		return { x: defaultX, y: defaultY };
	}
	return { x: x ?? 'middle', y: y ?? 'middle' };
}
