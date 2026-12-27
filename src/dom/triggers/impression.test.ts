import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineEvents } from '../../core/define';
import { createTracker } from '../../core/tracker';
import type { TrackingEvent } from '../../core/types';
import { observe } from '../observe';
import { impressionTrigger } from './impression';

const events = defineEvents({
  hero: { trigger: 'impression', targets: { log: (e) => e.params } },
  card: {
    trigger: 'impression',
    options: { threshold: 0.2, rootMargin: '10px', minVisibleMs: 1000 },
    targets: { log: 1 },
  },
  feed: {
    trigger: 'impression',
    options: { once: false, minVisibleMs: 100 },
    targets: { log: 1 },
  },
});

type Send = (payload: unknown, event: TrackingEvent) => void;
class FakeIO {
  observe = vi.fn<(el: Element) => void>();
  unobserve = vi.fn<(el: Element) => void>();
  disconnect = vi.fn<() => void>();

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    instances.push(this);
  }

  /** 요소가 보이거나 사라진 것으로 콜백을 부른다. 기본은 뷰포트 1000px, 요소 100px */
  see(
    el: Element,
    isIntersecting = true,
    { height = 100, rootHeight = 1000, ratio = isIntersecting ? 1 : 0 } = {},
  ) {
    this.callback(
      [
        {
          target: el,
          isIntersecting,
          intersectionRatio: ratio,
          boundingClientRect: { height } as DOMRectReadOnly,
          rootBounds: { height: rootHeight } as DOMRectReadOnly,
        } as IntersectionObserverEntry,
      ],
      this as unknown as IntersectionObserver,
    );
  }
}

const instances: FakeIO[] = [];

let unmount: (() => void) | undefined;
let send: ReturnType<typeof vi.fn<Send>>;

/** body에 HTML을 넣고 impression 트리거로 mount한다. */
function setup(html: string) {
  document.body.innerHTML = html;
  send = vi.fn<Send>();
  unmount = observe(createTracker({ events, adapters: [{ name: 'log', send }] }), {
    triggers: [impressionTrigger()],
  });
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** document.visibilityState를 바꾸고 visibilitychange를 보낸다. */
function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  instances.length = 0;
  vi.stubGlobal('IntersectionObserver', FakeIO);
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  setVisibility('visible');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('impressionTrigger', () => {
  it('IntersectionObserver가 없으면 경고만 하고 observe를 멈추지 않는다', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    document.body.innerHTML = `<div data-track="hero"></div><div data-track="card"></div>`;

    expect(() => {
      unmount = observe(createTracker({ events, debug: true }), {
        triggers: [impressionTrigger()],
      });
    }).not.toThrow();

    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('IntersectionObserver');
  });

  it('기본 threshold 0.5, rootMargin 0px로 관찰한다', () => {
    setup(`<div data-track="hero"></div>`);

    expect(instances).toHaveLength(1);
    expect(instances[0]?.options).toEqual({ threshold: 0.5, rootMargin: '0px' });
    expect(instances[0]?.observe).toHaveBeenCalledWith(document.querySelector('div'));
  });

  it('같은 옵션끼리 observer를 공유하고 다른 옵션은 따로 만든다', () => {
    setup(`
      <div data-track="hero"></div>
      <div data-track="hero"></div>
      <div data-track="card"></div>`);

    expect(instances).toHaveLength(2);
    expect(instances[0]?.observe).toHaveBeenCalledTimes(2);
    expect(instances[1]?.options).toEqual({ threshold: 0.2, rootMargin: '10px' });
  });

  it('보이면 한 번만 보내고 관찰을 멈춘다', () => {
    setup(`<div data-track="hero" data-track-id="h1"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    instances[0]?.see(el);

    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      { id: 'h1' },
      expect.objectContaining({ key: 'hero', trigger: 'impression', element: el }),
    );
    expect(instances[0]?.unobserve).toHaveBeenCalledWith(el);
  });

  it('minVisibleMs 동안 계속 보여야 보낸다', () => {
    vi.useFakeTimers();
    setup(`<div data-track="card"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    vi.advanceTimersByTime(999);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledOnce();
  });

  it('threshold를 충족한 시간만 연속 노출로 센다', () => {
    vi.useFakeTimers();
    setup(`<div data-track="card"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    const observer = instances[0];
    observer?.see(el, true, { ratio: 0.1 });
    vi.advanceTimersByTime(1000);
    expect(send).not.toHaveBeenCalled();

    observer?.see(el, true, { ratio: 0.2 });
    vi.advanceTimersByTime(500);
    observer?.see(el, true, { ratio: 0.1 });
    observer?.see(el, true, { ratio: 0.2 });
    vi.advanceTimersByTime(999);
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledOnce();
  });

  it('minVisibleMs 전에 사라지면 보내지 않는다', () => {
    vi.useFakeTimers();
    setup(`<div data-track="card"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    vi.advanceTimersByTime(500);
    instances[0]?.see(el, false);
    vi.advanceTimersByTime(1000);

    expect(send).not.toHaveBeenCalled();
  });

  it('once가 false면 관찰을 유지하고 다시 보일 때마다 보낸다', () => {
    vi.useFakeTimers();
    setup(`<div data-track="feed"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledOnce();
    expect(instances[0]?.unobserve).not.toHaveBeenCalled();

    instances[0]?.see(el, true, { ratio: 0.9 });
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledOnce();

    instances[0]?.see(el, true, { ratio: 0.4 });
    instances[0]?.see(el);
    vi.advanceTimersByTime(100);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('탭이 가려진 동안은 보이지 않은 것으로 치고, 다시 보이면 관찰을 새로 건다', () => {
    setup(`<div data-track="hero"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    setVisibility('hidden');
    instances[0]?.see(el);
    expect(send).not.toHaveBeenCalled();

    setVisibility('visible');
    expect(instances[0]?.unobserve).toHaveBeenCalledWith(el);
    expect(instances[0]?.observe).toHaveBeenCalledTimes(2);
    instances[0]?.see(el);
    expect(send).toHaveBeenCalledOnce();
  });

  it('minVisibleMs 대기 중에 탭이 가려지면 타이머를 취소한다', () => {
    vi.useFakeTimers();
    setup(`<div data-track="card"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    vi.advanceTimersByTime(500);
    setVisibility('hidden');
    vi.advanceTimersByTime(1000);

    expect(send).not.toHaveBeenCalled();
  });

  it('요소가 제거되면 타이머를 취소하고 관찰을 멈춘다', async () => {
    vi.useFakeTimers();
    setup(`<div data-track="card"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el);
    el.remove();
    await vi.advanceTimersByTimeAsync(0);
    vi.advanceTimersByTime(1000);

    expect(instances[0]?.unobserve).toHaveBeenCalledWith(el);
    expect(send).not.toHaveBeenCalled();
  });

  it('뷰포트보다 큰 요소는 뷰포트를 threshold만큼 채우는 비율로 다시 관찰한다', () => {
    setup(`<div data-track="hero"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el, false, { height: 2000, rootHeight: 1000 });

    expect(instances[0]?.unobserve).toHaveBeenCalledWith(el);
    expect(instances).toHaveLength(2);
    expect(instances[1]?.options).toEqual({ threshold: 0.25, rootMargin: '0px' });
    expect(instances[1]?.observe).toHaveBeenCalledWith(el);

    instances[0]?.see(el, true, { height: 2000, rootHeight: 1000, ratio: 0.5 });
    instances[1]?.see(el, true, { height: 2000, rootHeight: 1000, ratio: 0.24 });
    expect(send).not.toHaveBeenCalled();
    instances[1]?.see(el, true, { height: 2000, rootHeight: 1000, ratio: 0.25 });
    expect(send).toHaveBeenCalledOnce();
  });

  it('뷰포트보다 작은 요소는 그대로 관찰한다', () => {
    setup(`<div data-track="hero"></div>`);
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    instances[0]?.see(el, false, { height: 800, rootHeight: 1000 });

    expect(instances).toHaveLength(1);
    expect(instances[0]?.unobserve).not.toHaveBeenCalled();
  });

  it('unmount하면 observer를 모두 끊는다', async () => {
    setup(`<div data-track="hero"></div><div data-track="card"></div>`);
    await flush();

    unmount?.();
    unmount = undefined;

    expect(instances[0]?.disconnect).toHaveBeenCalledOnce();
    expect(instances[1]?.disconnect).toHaveBeenCalledOnce();
  });
});
