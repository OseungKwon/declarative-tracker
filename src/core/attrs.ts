import type { EventKeys, EventMap, EventParams, Params, ParamsArgs } from './types';

export const DEFAULT_PREFIX = 'data-track';

export type TrackAttrs = Record<string, string>;

export type TrackAttrsFor<M extends EventMap, Tail extends unknown[] = []> = <
  K extends EventKeys<M>,
>(
  key: K,
  ...args: ParamsArgs<EventParams<M, NoInfer<K>>, Tail>
) => TrackAttrs;

function serializeAttrs(key: string, params: Params | undefined, prefix: string): TrackAttrs {
  const attrs: TrackAttrs = { [prefix]: key };
  if (params && Object.keys(params).length > 0) {
    attrs[`${prefix}-params`] = JSON.stringify(params);
  }
  return attrs;
}

/** 요소에 펼칠 data-track 속성을 만든다. params가 있으면 JSON 속성으로 넣는다. */
export function trackAttrs<M extends EventMap, K extends EventKeys<M>>(
  key: K,
  ...[params, prefix = DEFAULT_PREFIX]: ParamsArgs<EventParams<M, NoInfer<K>>, [prefix?: string]>
): TrackAttrs {
  return serializeAttrs(key, params, prefix);
}

/** 이벤트 맵 타입을 고정한 trackAttrs를 만든다. 호출할 때마다 제네릭을 쓰지 않아도 키와 params가 검사된다. */
export function createTrackAttrs<M extends EventMap>(
  prefix: string = DEFAULT_PREFIX,
): TrackAttrsFor<M> {
  return (key, ...[params]) => serializeAttrs(key, params, prefix);
}
