import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Inject, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

const THEME_STORAGE_KEY = 'fc-theme-mode';

export type ThemeMode = 'light' | 'dark' | 'system';

const isThemeMode = (value: string | null): value is ThemeMode =>
  value === 'light' || value === 'dark' || value === 'system';

@Injectable({
  providedIn: 'root',
})
export class Theme {
  private readonly modeSignal = signal<ThemeMode>('system');
  private readonly systemModeSignal = signal<'light' | 'dark'>('light');
  private readonly destroyRef = inject(DestroyRef);
  private mediaQuery: MediaQueryList | null = null;
  private restoreTransitionsFrame: number | null = null;

  readonly mode = computed(() => this.modeSignal());
  readonly resolvedMode = computed<'light' | 'dark'>(() => {
    const mode = this.modeSignal();
    return mode === 'system' ? this.systemModeSignal() : mode;
  });

  constructor(
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.mediaQuery = this.getMediaQuery();
    this.updateSystemMode();
    this.modeSignal.set(this.readStoredMode());
    this.applyTheme();
    this.subscribeToSystemThemeChanges();
    this.destroyRef.onDestroy(() => this.restoreTransitions());
  }

  setMode(mode: ThemeMode): void {
    this.modeSignal.set(mode);
    this.applyTheme();
    this.persistMode(mode);
  }

  toggle(): void {
    this.setMode(this.resolvedMode() === 'dark' ? 'light' : 'dark');
  }

  private applyTheme(): void {
    const root = this.document.documentElement;
    const useDark = this.resolvedMode() === 'dark';

    if (root.classList.contains('dark') !== useDark) {
      this.pauseTransitionsUntilPaint();
    }
    root.classList.toggle('dark', useDark);
    root.style.colorScheme = useDark ? 'dark' : 'light';
    root.setAttribute('data-theme-mode', this.modeSignal());
  }

  private pauseTransitionsUntilPaint(): void {
    const view = this.document.defaultView;
    if (!view?.requestAnimationFrame) return;

    this.restoreTransitions();
    this.document.documentElement.classList.add('theme-changing');
    // Keep color transitions paused through the paint that applies the new palette.
    this.restoreTransitionsFrame = view.requestAnimationFrame(() => {
      this.restoreTransitionsFrame = view.requestAnimationFrame(() => this.restoreTransitions());
    });
  }

  private restoreTransitions(): void {
    if (this.restoreTransitionsFrame !== null) {
      this.document.defaultView?.cancelAnimationFrame(this.restoreTransitionsFrame);
      this.restoreTransitionsFrame = null;
    }
    this.document.documentElement.classList.remove('theme-changing');
  }

  private readStoredMode(): ThemeMode {
    if (!isPlatformBrowser(this.platformId)) {
      return 'system';
    }

    try {
      const storedMode = window.localStorage.getItem(THEME_STORAGE_KEY);
      return isThemeMode(storedMode) ? storedMode : 'system';
    } catch {
      return 'system';
    }
  }

  private persistMode(mode: ThemeMode): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {
      if (mode === 'system') {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
        return;
      }

      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures (private mode / disabled storage).
    }
  }

  private updateSystemMode(): void {
    this.systemModeSignal.set(this.mediaQuery?.matches ? 'dark' : 'light');
  }

  private getMediaQuery(): MediaQueryList | null {
    if (!isPlatformBrowser(this.platformId) || !window.matchMedia) {
      return null;
    }

    return window.matchMedia('(prefers-color-scheme: dark)');
  }

  private subscribeToSystemThemeChanges(): void {
    if (!this.mediaQuery) {
      return;
    }

    const handler = () => {
      this.updateSystemMode();
      if (this.modeSignal() === 'system') {
        this.applyTheme();
      }
    };

    if (typeof this.mediaQuery.addEventListener === 'function') {
      this.mediaQuery.addEventListener('change', handler);
      this.destroyRef.onDestroy(() => this.mediaQuery?.removeEventListener('change', handler));
      return;
    }

    this.mediaQuery.addListener(handler);
    this.destroyRef.onDestroy(() => this.mediaQuery?.removeListener(handler));
  }
}
