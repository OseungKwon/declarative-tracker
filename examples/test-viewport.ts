import { vi } from 'vitest';

export function mockViewport() {
  let showHero: (() => void) | undefined;
  vi.useFakeTimers();
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(2000);
  vi.stubGlobal('innerHeight', 1000);
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    window.setTimeout(() => callback(0), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}

      observe(target: Element) {
        showHero = () => {
          this.callback(
            [
              {
                target,
                isIntersecting: true,
                intersectionRatio: 1,
                boundingClientRect: target.getBoundingClientRect(),
                rootBounds: document.documentElement.getBoundingClientRect(),
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
        };
      }

      unobserve() {}
      disconnect() {}
    },
  );

  return {
    showHero() {
      if (!showHero) throw new Error('Hero impression is not observed');
      showHero();
      vi.advanceTimersByTime(1000);
    },
    scrollToEnd() {
      vi.stubGlobal('scrollY', 1000);
      window.dispatchEvent(new Event('scroll'));
      vi.advanceTimersByTime(16);
    },
  };
}
