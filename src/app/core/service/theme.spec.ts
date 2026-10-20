import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Theme } from './theme';

describe('Theme', () => {
  const root = document.documentElement;
  let listeners: Set<() => void>;
  let frames: Map<number, FrameRequestCallback>;
  let mediaQuery: MediaQueryList;

  beforeEach(() => {
    localStorage.removeItem('fc-theme-mode');
    root.classList.remove('dark', 'theme-changing');
    root.style.removeProperty('color-scheme');
    root.removeAttribute('data-theme-mode');
    listeners = new Set();
    frames = new Map();
    let frameId = 0;
    mediaQuery = {
      matches: false,
      addEventListener: vi.fn((_type, listener) => listeners.add(listener)),
      removeEventListener: vi.fn((_type, listener) => listeners.delete(listener)),
    } as unknown as MediaQueryList;
    vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery));
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
      frames.set(++frameId, callback);
      return frameId;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.removeItem('fc-theme-mode');
    root.classList.remove('dark', 'theme-changing');
    root.style.removeProperty('color-scheme');
    root.removeAttribute('data-theme-mode');
  });

  function systemChanged(dark: boolean): void {
    Object.defineProperty(mediaQuery, 'matches', {value:dark, configurable:true});
    listeners.forEach(listener => listener());
  }

  function paint(): void {
    const pending = [...frames.values()];
    frames.clear();
    pending.forEach(callback => callback(performance.now()));
  }

  it('restores the stored theme before interaction', () => {
    localStorage.setItem('fc-theme-mode', 'dark');
    const service = TestBed.inject(Theme);
    expect(service.mode()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
  });

  it('switches the visible theme on every click and persists the choice', () => {
    const service = TestBed.inject(Theme);
    expect(service.mode()).toBe('system');
    service.toggle();
    expect(service.resolvedMode()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('fc-theme-mode')).toBe('dark');
    service.toggle();
    expect(service.mode()).toBe('light');
    expect(root.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('fc-theme-mode')).toBe('light');
  });

  it('switches from a dark system preference directly to light', () => {
    systemChanged(true);
    const service = TestBed.inject(Theme);
    expect(service.resolvedMode()).toBe('dark');
    service.toggle();
    expect(service.resolvedMode()).toBe('light');
    expect(root.style.colorScheme).toBe('light');
  });

  it('responds to system preference changes in both directions', () => {
    const service = TestBed.inject(Theme);
    expect(service.resolvedMode()).toBe('light');
    systemChanged(true);
    expect(service.resolvedMode()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
    systemChanged(false);
    expect(service.resolvedMode()).toBe('light');
    expect(root.classList.contains('dark')).toBe(false);
  });

  it('keeps an explicit choice and remembers the latest system preference', () => {
    const service = TestBed.inject(Theme);
    service.setMode('light');
    systemChanged(true);
    expect(service.resolvedMode()).toBe('light');
    expect(root.classList.contains('dark')).toBe(false);
    service.setMode('system');
    expect(service.resolvedMode()).toBe('dark');
    expect(localStorage.getItem('fc-theme-mode')).toBeNull();
  });

  it('pauses transitions through the palette paint and then restores them', () => {
    const service = TestBed.inject(Theme);
    service.toggle();
    expect(root.classList.contains('theme-changing')).toBe(true);
    paint();
    expect(root.classList.contains('theme-changing')).toBe(true);
    paint();
    expect(root.classList.contains('theme-changing')).toBe(false);
  });

  it('handles rapid switches without leaving transitions disabled', () => {
    const service = TestBed.inject(Theme);
    service.toggle();
    paint();
    service.toggle();
    service.toggle();
    expect(frames.size).toBe(1);
    expect(root.classList.contains('dark')).toBe(true);
    paint();
    paint();
    expect(root.classList.contains('theme-changing')).toBe(false);
    expect(frames.size).toBe(0);
  });

  it('releases system listeners and pending frames on destruction', () => {
    TestBed.inject(Theme).toggle();
    expect(listeners.size).toBe(1);
    TestBed.resetTestingModule();
    expect(listeners.size).toBe(0);
    expect(frames.size).toBe(0);
    expect(root.classList.contains('theme-changing')).toBe(false);
  });
});
