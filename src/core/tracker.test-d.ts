import { describe, expectTypeOf, it } from 'vitest';

import type { Adapter } from './adapter';
import { defineEvent, defineEvents } from './define';
import { createTracker } from './tracker';
import type { EventParams, TrackingEvent } from './types';

const events = defineEvents({
  'banner-click': defineEvent({
    trigger: 'click',
    params: {} as { bannerId: string; position?: number },
    targets: {},
  }),
  'all-optional': defineEvent<{ note?: string }, 'manual'>({ trigger: 'manual', targets: {} }),
  'no-params': { trigger: 'manual', targets: {} },
});

const tracker = createTracker({ events });

describe('tracker.attrs', () => {
  const productParams = {
    '~standard': {
      version: 1 as const,
      vendor: 'test',
      validate: (value: unknown) => ({ value: value as { productId: string; position: number } }),
    },
  };
  const schemaEvents = defineEvents({
    'product-click': defineEvent({
      trigger: 'click',
      schema: productParams,
      targets: {
        ga4: ({ params }) => {
          expectTypeOf(params.position).toEqualTypeOf<number>();
          return { index: params.position };
        },
      },
    }),
  });
  const schemaTracker = createTracker({ events: schemaEvents });

  it('schema에서 숫자 params를 추론하고, 이벤트별 필수 params를 요구한다', () => {
    expectTypeOf<EventParams<typeof schemaEvents, 'product-click'>>().toEqualTypeOf<{
      productId: string;
      position: number;
    }>();
    schemaTracker.attrs('product-click', { productId: 'p1', position: 1 });
    // @ts-expect-error 필수 params가 빠져 있다
    schemaTracker.attrs('product-click');
    // @ts-expect-error 필수 position이 빠져 있다
    schemaTracker.attrs('product-click', { productId: 'p1' });
    // @ts-expect-error position은 number다
    schemaTracker.attrs('product-click', { productId: 'p1', position: '1' });
    // @ts-expect-error 등록되지 않은 키다
    schemaTracker.attrs('product-view', { productId: 'p1', position: 1 });
  });

  it('타입으로만 선언한 이벤트도 검사하고, 필수 params가 없으면 생략한다', () => {
    tracker.attrs('banner-click', { bannerId: 'b1', position: 1 }, 'data-analytics');
    // @ts-expect-error bannerId는 필수다
    tracker.attrs('banner-click');
    tracker.attrs('all-optional');
    tracker.attrs('no-params');
  });
});

describe('tracker.fire', () => {
  it('등록된 키만 받는다', () => {
    tracker.fire('banner-click', { bannerId: 'x' });
    // @ts-expect-error 등록되지 않은 키는 받지 않는다
    tracker.fire('nope');
  });

  it('필수 params가 있으면 params를 요구한다', () => {
    // @ts-expect-error 필수 params가 빠져 있다
    tracker.fire('banner-click');
    // @ts-expect-error 필수 키 bannerId가 빠져 있다
    tracker.fire('banner-click', { position: 1 });
    // @ts-expect-error 선언하지 않은 params 키다
    tracker.fire('banner-click', { bannerId: 'x', extra: 1 });
  });

  it('필수 params가 없으면 params를 생략할 수 있다', () => {
    tracker.fire('all-optional');
    tracker.fire('all-optional', { note: 'n' });
    tracker.fire('no-params');
    tracker.fire('no-params', { anything: 1 });
  });

  it('세 번째 인자로 meta를 받는다', () => {
    tracker.fire('banner-click', { bannerId: 'x' }, { trigger: 'click' });
    tracker.fire('no-params', undefined, { trigger: 'mount', element: document.body });
    // @ts-expect-error 등록되지 않은 트리거 이름이다
    tracker.fire('no-params', undefined, { trigger: 'hover' });
  });
});

describe('Adapter', () => {
  it('payload 타입을 지정한 어댑터를 등록할 수 있다', () => {
    interface Ga4Payload {
      name: string;
    }
    const ga4: Adapter<Ga4Payload> = {
      name: 'ga4',
      send(payload, event) {
        expectTypeOf(payload).toEqualTypeOf<Ga4Payload>();
        expectTypeOf(event).toEqualTypeOf<TrackingEvent>();
      },
    };
    createTracker({ events, adapters: [ga4] });
  });
});
