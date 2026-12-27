import { defineTrigger } from '../trigger';
import { createObserverPool } from './observer-pool';

const DEFAULT_THRESHOLD = 0.5;
const DEFAULT_ROOT_MARGIN = '0px';

interface Watched {
  observer: IntersectionObserver;
  threshold: number;
  rootMargin: string;
  minVisibleMs: number;
  once: boolean;
  adjusted: boolean;
  sent: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/** 뷰포트보다 큰 요소는 threshold에 닿을 수 없으므로 "뷰포트의 threshold만큼 채움"으로 바꿔 계산한다. */
function neededRatio(entry: IntersectionObserverEntry, threshold: number): number {
  const rootHeight = entry.rootBounds?.height;
  const height = entry.boundingClientRect.height;
  if (!rootHeight || height <= rootHeight) return threshold;
  return (rootHeight * threshold) / height;
}

/** 요소에 걸린 minVisibleMs 타이머를 취소한다. */
function clearTimer(state: Watched): void {
  if (state.timer === undefined) return;
  clearTimeout(state.timer);
  state.timer = undefined;
}

/** 요소가 뷰포트에 threshold 이상, minVisibleMs 이상 보이면 이벤트를 보낸다. once가 false면 다시 보일 때마다 보낸다. IntersectionObserver가 없는 환경에서는 아무것도 관찰하지 않는다. */
export function impressionTrigger() {
  return defineTrigger({
    name: 'impression',
    setup({ fire, logger }) {
      if (typeof IntersectionObserver === 'undefined') {
        let warned = false;
        return {
          attach: () => {
            if (warned) return;
            warned = true;
            logger.warn('impression needs IntersectionObserver; nothing is observed');
          },
          destroy: () => undefined,
        };
      }

      const watched = new Map<Element, Watched>();
      const pool = createObserverPool((entries, observer) => {
        for (const entry of entries) handle(entry, observer);
      });

      const finish = (el: Element, state: Watched) => {
        clearTimer(state);
        state.sent = true;
        if (state.once) {
          state.observer.unobserve(el);
          watched.delete(el);
        }
        fire(el);
      };

      /** 뷰포트보다 큰 요소면 닿을 수 있는 threshold의 observer로 옮긴다. 옮겼으면 true. */
      const reobserveIfTall = (entry: IntersectionObserverEntry, state: Watched) => {
        const needed = neededRatio(entry, state.threshold);
        if (needed >= state.threshold) return false;
        state.observer.unobserve(entry.target);
        state.threshold = needed;
        state.observer = pool.get(needed, state.rootMargin);
        state.observer.observe(entry.target);
        return true;
      };

      /** 탭이 가려지면 대기 중인 타이머를 모두 취소하고, 다시 보이면 IO가 현재 상태를 새로 알리도록 다시 건다. */
      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          for (const state of watched.values()) {
            clearTimer(state);
            state.sent = false;
          }
          return;
        }
        for (const [el, state] of watched) {
          state.observer.unobserve(el);
          state.observer.observe(el);
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const handle = (entry: IntersectionObserverEntry, observer: IntersectionObserver) => {
        const el = entry.target;
        const state = watched.get(el);
        if (state?.observer !== observer || document.visibilityState === 'hidden') return;
        if (!state.adjusted) {
          state.adjusted = true;
          if (reobserveIfTall(entry, state)) return;
        }
        if (!entry.isIntersecting || entry.intersectionRatio < state.threshold) {
          clearTimer(state);
          state.sent = false;
          return;
        }
        if (state.sent) return;
        if (state.minVisibleMs <= 0) {
          finish(el, state);
        } else {
          state.timer ??= setTimeout(() => {
            finish(el, state);
          }, state.minVisibleMs);
        }
      };

      return {
        attach(el, options) {
          const threshold = options?.threshold ?? DEFAULT_THRESHOLD;
          const rootMargin = options?.rootMargin ?? DEFAULT_ROOT_MARGIN;
          const observer = pool.get(threshold, rootMargin);
          watched.set(el, {
            observer,
            threshold,
            rootMargin,
            minVisibleMs: options?.minVisibleMs ?? 0,
            once: options?.once ?? true,
            adjusted: false,
            sent: false,
            timer: undefined,
          });
          observer.observe(el);
        },
        detach(el) {
          const state = watched.get(el);
          if (!state) return;
          clearTimer(state);
          state.observer.unobserve(el);
          watched.delete(el);
        },
        destroy() {
          document.removeEventListener('visibilitychange', onVisibilityChange);
          for (const state of watched.values()) clearTimer(state);
          watched.clear();
          pool.disconnectAll();
        },
      };
    },
  });
}
