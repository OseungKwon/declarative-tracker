import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineEvent, defineEvents } from '../core/define';
import { createTracker } from '../core/tracker';
import { observe } from './observe';
import type { Trigger, TriggerContext, TriggerInstance } from './trigger';

const events = defineEvents({
  'banner-click': { trigger: 'click', targets: { log: (e) => e.params } },
  'hero-view': { trigger: 'impression', options: { threshold: 0.7 }, targets: { log: 1 } },
  'manual-only': { trigger: 'manual', targets: { log: 1 } },
  'page-scroll': { trigger: 'scroll-depth', options: { milestones: [1] }, targets: { log: 1 } },
});

interface FakeTrigger extends Trigger {
  attach: ReturnType<typeof vi.fn<TriggerInstance['attach']>>;
  detach: ReturnType<typeof vi.fn<NonNullable<TriggerInstance['detach']>>>;
  destroy: ReturnType<typeof vi.fn<TriggerInstance['destroy']>>;
  ctx: TriggerContext | undefined;
}

/** attach/detach/destroy 호출을 기록하는 가짜 트리거를 만든다. */
function fakeTrigger(name: Trigger['name']): FakeTrigger {
  const trigger: FakeTrigger = {
    name,
    attach: vi.fn<TriggerInstance['attach']>(),
    detach: vi.fn<NonNullable<TriggerInstance['detach']>>(),
    destroy: vi.fn<TriggerInstance['destroy']>(),
    ctx: undefined,
    setup(ctx) {
      trigger.ctx = ctx;
      return { attach: trigger.attach, detach: trigger.detach, destroy: trigger.destroy };
    },
  };
  return trigger;
}

/** MutationObserver 콜백이 돌 때까지 기다린다. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let unmount: (() => void) | undefined;

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.restoreAllMocks();
});

describe('mount', () => {
  it('triggers를 주지 않으면 내장 트리거 4개를 쓴다', () => {
    document.body.innerHTML = `<button data-track="banner-click"></button>`;
    const send = vi.fn();
    unmount = observe(createTracker({ events, adapters: [{ name: 'log', send }] }));

    document.querySelector('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(send).toHaveBeenCalledOnce();
  });

  it('document가 없으면 아무것도 하지 않는다', () => {
    vi.stubGlobal('document', undefined);
    const tracker = createTracker({ events });
    expect(() => {
      observe(tracker)();
    }).not.toThrow();
    vi.unstubAllGlobals();
  });

  it('body가 생긴 뒤 감시를 시작하고 시작 전에 취소할 수 있다', () => {
    const body = document.body;
    const tracker = createTracker({ events });
    const active = fakeTrigger('click');
    const cancelled = fakeTrigger('click');
    body.remove();
    try {
      unmount = observe(tracker, { triggers: [active] });
      observe(tracker, { triggers: [cancelled] })();
      expect(active.ctx).toBeUndefined();
    } finally {
      document.documentElement.append(body);
    }

    body.innerHTML = `<button data-track="banner-click"></button>`;
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(active.attach).toHaveBeenCalledOnce();
    expect(cancelled.ctx).toBeUndefined();
  });

  it('처음에 있던 요소를 트리거에 붙이고 options를 넘긴다', () => {
    document.body.innerHTML = `
      <button data-track="banner-click"></button>
      <div data-track="hero-view"></div>`;
    const click = fakeTrigger('click');
    const impression = fakeTrigger('impression');
    unmount = observe(createTracker({ events }), { triggers: [click, impression] });

    expect(click.attach).toHaveBeenCalledWith(document.querySelector('button'), undefined);
    expect(impression.attach).toHaveBeenCalledWith(document.querySelector('div'), {
      threshold: 0.7,
    });
  });

  it('root 자신도 검사한다', () => {
    document.body.innerHTML = `<section data-track="banner-click"></section>`;
    const click = fakeTrigger('click');
    const root = document.querySelector('section');
    if (!root) throw new Error('no root');
    unmount = observe(createTracker({ events }), { root, triggers: [click] });

    expect(click.attach).toHaveBeenCalledWith(root, undefined);
  });

  it('manual 이벤트와 없는 키는 붙이지 않고, 없는 키는 경고한다', () => {
    document.body.innerHTML = `
      <div data-track="manual-only"></div>
      <div data-track="nope"></div>`;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events, debug: true }), { triggers: [click] });

    expect(click.attach).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('"nope"');
  });

  it('등록되지 않은 트리거는 한 번만 경고한다', () => {
    document.body.innerHTML = `
      <div data-track="hero-view"></div>
      <div data-track="hero-view"></div>`;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    unmount = observe(createTracker({ events, debug: true }), { triggers: [] });

    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('"impression"');
  });

  it('트리거의 attach가 throw해도 나머지 요소는 계속 붙인다', () => {
    document.body.innerHTML = `
      <div data-track="hero-view"></div>
      <button data-track="banner-click"></button>`;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const impression = fakeTrigger('impression');
    impression.attach.mockImplementation(() => {
      throw new Error('attach boom');
    });
    const click = fakeTrigger('click');

    expect(() => {
      unmount = observe(createTracker({ events }), { triggers: [impression, click] });
    }).not.toThrow();

    expect(click.attach).toHaveBeenCalledOnce();
    expect(error).toHaveBeenCalledOnce();
  });

  it('트리거 이름이 겹치면 throw한다', () => {
    const click = fakeTrigger('click');
    expect(() =>
      observe(createTracker({ events }), {
        triggers: [click, fakeTrigger('click')],
      }),
    ).toThrow('duplicate trigger name "click"');
    expect(click.ctx).toBeUndefined();
  });

  it('setup에 실패하면 앞서 시작한 트리거를 정리한다', () => {
    const click = fakeTrigger('click');
    const impression = fakeTrigger('impression');
    impression.setup = () => {
      throw new Error('setup boom');
    };

    expect(() => observe(createTracker({ events }), { triggers: [click, impression] })).toThrow(
      'setup boom',
    );
    expect(click.destroy).toHaveBeenCalledOnce();
  });

  it('나중에 추가된 서브트리의 요소를 붙인다', async () => {
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `<span><button data-track="banner-click"></button></span>`;
    document.body.append(wrapper);
    await flush();

    expect(click.attach).toHaveBeenCalledOnce();
    expect(click.attach).toHaveBeenCalledWith(wrapper.querySelector('button'), undefined);
  });

  it('제거된 요소는 뗀다', async () => {
    document.body.innerHTML = `<div id="w"><button data-track="banner-click"></button></div>`;
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });
    const button = document.querySelector('button');

    document.getElementById('w')?.remove();
    await flush();

    expect(click.detach).toHaveBeenCalledWith(button);
  });

  it('이동한 요소는 떼지도 다시 붙이지도 않는다', async () => {
    document.body.innerHTML = `
      <div id="a"><button data-track="banner-click"></button></div>
      <div id="b"></div>`;
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });
    const button = document.querySelector('button');
    if (!button) throw new Error('no button');

    document.getElementById('b')?.append(button);
    await flush();

    expect(click.attach).toHaveBeenCalledOnce();
    expect(click.detach).not.toHaveBeenCalled();
  });

  it('감시 범위 밖으로 옮기면 떼고, 돌아오면 다시 붙인다', async () => {
    document.body.innerHTML = `<section><button data-track="banner-click"></button></section>`;
    const root = document.querySelector('section');
    const button = document.querySelector('button');
    if (!root || !button) throw new Error('missing elements');
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { root, triggers: [click] });

    document.body.append(button);
    expect(click.ctx?.fire(button)).toBe(false);
    await flush();
    expect(click.detach).toHaveBeenCalledWith(button);

    root.append(button);
    await flush();
    expect(click.attach).toHaveBeenCalledTimes(2);
  });

  it('문서에 연결되지 않은 root도 하위 변경을 감시한다', async () => {
    const root = document.createElement('section');
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { root, triggers: [click] });

    root.innerHTML = `<button data-track="banner-click"></button>`;
    await flush();
    expect(click.attach).toHaveBeenCalledOnce();
  });

  it('한 배치에서 키가 여러 번 바뀌어도 최종 키를 한 번만 연결한다', async () => {
    document.body.innerHTML = `<div data-track="banner-click"></div>`;
    const click = fakeTrigger('click');
    const impression = fakeTrigger('impression');
    unmount = observe(createTracker({ events }), { triggers: [click, impression] });

    const el = document.querySelector('div');
    el?.setAttribute('data-track', 'manual-only');
    el?.setAttribute('data-track', 'hero-view');
    await flush();

    expect(click.detach).toHaveBeenCalledOnce();
    expect(impression.attach).toHaveBeenCalledOnce();
  });

  it('data-track 값이 바뀌면 떼고 다시 붙인다', async () => {
    document.body.innerHTML = `<div data-track="banner-click"></div>`;
    const click = fakeTrigger('click');
    const impression = fakeTrigger('impression');
    unmount = observe(createTracker({ events }), { triggers: [click, impression] });
    const el = document.querySelector('div');
    if (!el) throw new Error('no el');

    el.setAttribute('data-track', 'hero-view');
    await flush();

    expect(click.detach).toHaveBeenCalledWith(el);
    expect(impression.attach).toHaveBeenCalledWith(el, { threshold: 0.7 });
  });

  it('data-track 값이 같으면 건드리지 않는다', async () => {
    document.body.innerHTML = `<div data-track="banner-click"></div>`;
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });

    document.querySelector('div')?.setAttribute('data-track', 'banner-click');
    await flush();

    expect(click.attach).toHaveBeenCalledOnce();
    expect(click.detach).not.toHaveBeenCalled();
  });

  it('data-track 속성이 사라지면 뗀다', async () => {
    document.body.innerHTML = `<div data-track="banner-click"></div>`;
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });
    const el = document.querySelector('div');

    el?.removeAttribute('data-track');
    await flush();

    expect(click.detach).toHaveBeenCalledWith(el);
  });

  it('prefix를 바꿀 수 있다', () => {
    document.body.innerHTML = `
      <div data-analytics="banner-click"></div>
      <div data-track="banner-click"></div>`;
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { prefix: 'data-analytics', triggers: [click] });

    expect(click.attach).toHaveBeenCalledOnce();
    expect(click.attach).toHaveBeenCalledWith(
      document.querySelector('[data-analytics]'),
      undefined,
    );
  });

  it('Vanilla 마크업에서 이벤트가 발생하면 누락되거나 타입이 잘못된 params를 경고한다', () => {
    const logger = { warn: vi.fn(), error: vi.fn() };
    const send = vi.fn();
    const validatedEvents = defineEvents({
      'product-click': defineEvent({
        trigger: 'click',
        schema: {
          '~standard': {
            version: 1,
            vendor: 'test',
            validate(input) {
              const { productId, position } = input as Record<string, unknown>;
              if (typeof productId !== 'string') {
                return { issues: [{ path: ['productId'], message: 'expected string' }] };
              }
              if (typeof position !== 'number') {
                return { issues: [{ path: [{ key: 'position' }], message: 'expected number' }] };
              }
              return { value: { productId, position } };
            },
          },
        },
        targets: { log: (e) => e.params },
      }),
    });
    document.body.innerHTML = `
      <section data-track-ctx-product-id="p1">
        <button id="valid" data-track="product-click" data-track-params='{"position":1}'></button>
        <button id="wrong-type" data-track="product-click" data-track-position="1"></button>
      </section>
      <button id="missing" data-track="product-click" data-track-params='{"position":1}'></button>
    `;
    unmount = observe(
      createTracker({
        events: validatedEvents,
        adapters: [{ name: 'log', send }],
        debug: true,
        logger,
      }),
    );

    document.getElementById('valid')?.click();
    expect(send).toHaveBeenCalledWith(
      { productId: 'p1', position: 1 },
      expect.objectContaining({ trigger: 'click' }),
    );
    expect(logger.warn).not.toHaveBeenCalled();

    document.getElementById('missing')?.click();
    document.getElementById('wrong-type')?.click();
    expect(logger.warn).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenNthCalledWith(
      1,
      'invalid params for "product-click": productId: expected string',
      [{ path: ['productId'], message: 'expected string' }],
    );
    expect(logger.warn).toHaveBeenNthCalledWith(
      2,
      'invalid params for "product-click": position: expected number',
      [{ path: [{ key: 'position' }], message: 'expected number' }],
    );
    expect(send).toHaveBeenCalledTimes(3);
  });

  it('unmount하면 트리거를 destroy하고 감시를 멈춘다', async () => {
    const click = fakeTrigger('click');
    unmount = observe(createTracker({ events }), { triggers: [click] });

    unmount();
    unmount();
    document.body.innerHTML = `<button data-track="banner-click"></button>`;
    await flush();

    expect(click.destroy).toHaveBeenCalledOnce();
    expect(click.attach).not.toHaveBeenCalled();
  });

  describe('ctx.fire', () => {
    it('전송 시점의 params를 읽어 trigger와 element를 붙여 보낸다', () => {
      document.body.innerHTML = `
        <main data-track-ctx-page="home">
          <button data-track="banner-click" data-track-id="1"></button>
        </main>`;
      const send = vi.fn();
      const tracker = createTracker({ events, adapters: [{ name: 'log', send }] });
      const click = fakeTrigger('click');
      unmount = observe(tracker, { triggers: [click] });
      const button = document.querySelector('button');
      if (!button) throw new Error('no button');

      button.setAttribute('data-track-id', '2');
      expect(click.ctx?.fire(button, { extra: true })).toBe(true);

      expect(send).toHaveBeenCalledWith(
        { page: 'home', id: '2', extra: true },
        expect.objectContaining({ key: 'banner-click', trigger: 'click', element: button }),
      );
    });

    it('키의 트리거가 다르거나 키가 없으면 보내지 않는다', () => {
      document.body.innerHTML = `
        <div data-track="hero-view"></div>
        <div data-track="nope"></div>
        <div></div>`;
      const send = vi.fn();
      const tracker = createTracker({ events, adapters: [{ name: 'log', send }] });
      const click = fakeTrigger('click');
      unmount = observe(tracker, { triggers: [click, fakeTrigger('impression')] });
      const [hero, nope, plain] = document.querySelectorAll('div');

      expect(click.ctx?.fire(hero as Element)).toBe(false);
      expect(click.ctx?.fire(nope as Element)).toBe(false);
      expect(click.ctx?.fire(plain as Element)).toBe(false);
      expect(send).not.toHaveBeenCalled();
    });

    it('root, prefix, logger를 트리거에 넘긴다', () => {
      const tracker = createTracker({ events });
      const click = fakeTrigger('click');
      unmount = observe(tracker, { triggers: [click] });

      expect(click.ctx?.root).toBe(document.body);
      expect(click.ctx?.prefix).toBe('data-track');
      expect(click.ctx?.logger).toBe(tracker.logger);
    });
  });
});
