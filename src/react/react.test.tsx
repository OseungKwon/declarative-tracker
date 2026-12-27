import { act, cleanup, render, renderHook } from '@testing-library/react';
import { createRef, type Ref } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { defineEvents } from '../core/define';
import { createTracker } from '../core/tracker';
import type { TrackingEvent } from '../core/types';
import { trackAttrs } from '../dom/attrs';
import { resolveElement } from '../dom/resolve';
import { createTrackingHooks, useFire, useTracker } from './hooks';
import { TrackingProvider } from './provider';
import { useTrackProps } from './track-props';

const events = defineEvents({
  'banner-click': {
    trigger: 'click',
    params: {} as { id: string; position?: number },
    targets: { log: (e) => e.params },
  },
  'page-view': { trigger: 'mount', targets: { log: (e) => e.params } },
  ping: { trigger: 'manual', targets: { log: 1 } },
});

type Send = (payload: unknown, event: TrackingEvent) => void;

/** 기록용 어댑터가 붙은 tracker를 만든다. */
function makeTracker() {
  const send = vi.fn<Send>();
  const tracker = createTracker({ events, adapters: [{ name: 'log', send }] });
  return { tracker, send };
}

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

afterEach(() => {
  cleanup();
});

describe('TrackingProvider', () => {
  it('마운트되면 DOM 감시를 시작한다', async () => {
    const { tracker, send } = makeTracker();
    const { getByText, unmount } = render(
      <TrackingProvider tracker={tracker}>
        <button {...trackAttrs('banner-click', { id: 'b1' })}>go</button>
      </TrackingProvider>,
    );
    await flush();

    getByText('go').click();
    expect(send).toHaveBeenCalledWith({ id: 'b1' }, expect.objectContaining({ trigger: 'click' }));

    unmount();
    document.body.innerHTML = `<button data-track="banner-click">late</button>`;
    document.querySelector('button')?.click();
    expect(send).toHaveBeenCalledOnce();
  });

  it('observe={false}면 DOM을 감시하지 않는다', async () => {
    const { tracker, send } = makeTracker();
    render(
      <TrackingProvider tracker={tracker} observe={false}>
        <div data-track="page-view" />
      </TrackingProvider>,
    );
    await flush();

    expect(send).not.toHaveBeenCalled();
  });

  it('tracker.attrs를 JSX에 펼치면 숫자 params가 이벤트에 그대로 들어간다', () => {
    const { tracker, send } = makeTracker();
    const { getByText } = render(
      <TrackingProvider tracker={tracker}>
        <button {...tracker.attrs('banner-click', { id: 'b1', position: 1 })}>go</button>
      </TrackingProvider>,
    );

    getByText('go').click();

    expect(send).toHaveBeenCalledWith(
      { id: 'b1', position: 1 },
      expect.objectContaining({ trigger: 'click' }),
    );
  });

  it('observeOptions를 mount에 넘긴다', async () => {
    const { tracker, send } = makeTracker();
    render(
      <TrackingProvider tracker={tracker} observeOptions={{ prefix: 'data-analytics' }}>
        <div data-analytics="page-view" data-analytics-slug="a" />
        <div data-track="page-view" />
      </TrackingProvider>,
    );
    await flush();

    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith({ slug: 'a' }, expect.anything());
  });
});

describe('useTracker', () => {
  it('Provider 밖에서 부르면 throw한다', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useTracker())).toThrow('TrackingProvider');
    vi.restoreAllMocks();
  });

  it('Provider의 tracker를 돌려준다', () => {
    const { tracker } = makeTracker();
    const { result } = renderHook(() => useTracker(), {
      wrapper: ({ children }) => (
        <TrackingProvider tracker={tracker} observe={false}>
          {children}
        </TrackingProvider>
      ),
    });
    expect(result.current).toBe(tracker);
  });
});

describe('useFire', () => {
  const { tracker, send } = makeTracker();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <TrackingProvider tracker={tracker} observe={false}>
      {children}
    </TrackingProvider>
  );

  it('키 없이 부르면 tracker.fire를 돌려준다', () => {
    const { result } = renderHook(() => useFire<typeof events>(), { wrapper });
    result.current('ping');
    expect(send).toHaveBeenCalledWith(1, expect.objectContaining({ key: 'ping' }));
  });

  it('키를 주면 그 키에 묶인 함수를 돌려주고 리렌더에도 같은 참조다', () => {
    const { result, rerender } = renderHook(
      () => useFire<typeof events, 'banner-click'>('banner-click'),
      { wrapper },
    );
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);

    first({ id: 'x' });
    expect(send).toHaveBeenCalledWith(
      { id: 'x' },
      expect.objectContaining({ key: 'banner-click' }),
    );
  });
});

describe('createTrackingHooks', () => {
  it('맵 타입이 고정된 훅을 돌려준다', () => {
    const { tracker, send } = makeTracker();
    const hooks = createTrackingHooks<typeof events>();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <TrackingProvider tracker={tracker} observe={false}>
        {children}
      </TrackingProvider>
    );

    const { result } = renderHook(
      () => ({
        tracker: hooks.useTracker(),
        fire: hooks.useFire(),
        fireBanner: hooks.useFire('banner-click'),
      }),
      { wrapper },
    );

    expect(result.current.tracker).toBe(tracker);
    result.current.fire('ping');
    result.current.fireBanner({ id: 'y' });
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('useTrackProps', () => {
  it('data-track 속성과 ref를 만들고 params는 최신 값을 읽는다', async () => {
    const { tracker, send } = makeTracker();
    function Button({ id }: { id: string }) {
      return (
        <button {...useTrackProps<typeof events, 'banner-click'>('banner-click', { id })}>
          go
        </button>
      );
    }
    const { getByText, rerender } = render(
      <TrackingProvider tracker={tracker}>
        <Button id="first" />
      </TrackingProvider>,
    );
    await flush();

    const button = getByText('go');
    expect(button.getAttribute('data-track')).toBe('banner-click');
    expect(button.getAttribute('data-track-params')).toBeNull();

    rerender(
      <TrackingProvider tracker={tracker}>
        <Button id="second" />
      </TrackingProvider>,
    );
    button.click();

    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      { id: 'second' },
      expect.objectContaining({ trigger: 'click' }),
    );
  });

  it('prefix를 바꿀 수 있다', () => {
    const { result } = renderHook(() =>
      useTrackProps('k', undefined, { prefix: 'data-analytics' }),
    );
    expect(result.current['data-analytics']).toBe('k');
    expect(typeof result.current.ref).toBe('function');
  });

  it('options.ref로 넘긴 객체 ref와 콜백 ref를 같이 채운다', () => {
    const objectRef = createRef<Element>();
    const callbackRef = vi.fn<(el: Element | null) => void>();

    function Button({ target, label }: { target: Ref<Element>; label: string }) {
      return <button {...useTrackProps('k', undefined, { ref: target })}>{label}</button>;
    }
    const { getByText, unmount } = render(
      <>
        <Button target={objectRef} label="first" />
        <Button target={callbackRef} label="second" />
      </>,
    );

    expect(objectRef.current).toBe(getByText('first'));
    expect(callbackRef).toHaveBeenCalledWith(getByText('second'));

    unmount();
    expect(objectRef.current).toBeNull();
    expect(callbackRef).toHaveBeenLastCalledWith(null);
  });

  it('ref가 바뀌면 이전 객체 ref를 비우고 새 ref를 채운다', () => {
    const first = createRef<Element>();
    const second = createRef<Element>();
    function Button({ target }: { target: Ref<Element> }) {
      return <button {...useTrackProps('k', undefined, { ref: target })}>go</button>;
    }
    const { getByText, rerender } = render(<Button target={first} />);
    const button = getByText('go');

    expect(first.current).toBe(button);
    rerender(<Button target={second} />);
    expect(first.current).toBeNull();
    expect(second.current).toBe(button);
  });

  it('React 19 콜백 ref의 cleanup을 호출하고 요소에 붙인 params를 지운다', () => {
    const cleanupRef = vi.fn();
    const callbackRef = vi.fn(() => cleanupRef);
    function Button() {
      return <button {...useTrackProps('k', { id: 'b1' }, { ref: callbackRef })}>go</button>;
    }
    const { getByText, unmount } = render(<Button />);
    const button = getByText('go');

    expect(resolveElement(button)?.params).toEqual({ id: 'b1' });
    unmount();

    expect(callbackRef).toHaveBeenCalledExactlyOnceWith(button);
    expect(cleanupRef).toHaveBeenCalledOnce();
    expect(resolveElement(button)?.params).toEqual({});
  });
});
