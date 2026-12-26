<!-- @format -->

# `@xernerx/react-providers`

Framework-agnostic React 19 context providers for the Xernerx Design System (Next.js, Vite, Electron).

## Installation

```bash
pnpm add @xernerx/styles @xernerx/react-providers lucide-react
```

## Usage

```css
@import '@xernerx/styles/globals.css';
@import '@xernerx/react-providers/styles.css';
```

```tsx
import { XernerxProvider, useTheme, useToast } from '@xernerx/react-providers';

export function App({ children }: { children: React.ReactNode }) {
	return <XernerxProvider>{children}</XernerxProvider>;
}
```

## License

Apache-2.0 © Xernerx Studios
