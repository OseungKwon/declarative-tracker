import { type Ref, type RefCallback, useCallback, useRef } from 'react';

import type { EventKeys, EventMap, EventParams, ParamsArgs } from '../core/types';
import { bindParams } from '../dom/params';
import { DEFAULT_PREFIX } from '../dom/resolve';

export type TrackProps = Record<string, string | RefCallback<Element>> & {
  ref: RefCallback<Element>;
};

export interface TrackPropsOptions {
  prefix?: string;
  ref?: Ref<Element> | undefined;
}

export type TrackPropsArgs<M extends EventMap, K extends EventKeys<M>> = ParamsArgs<
  EventParams<M, NoInfer<K>>,
  [options?: TrackPropsOptions]
>;

/** 요소에 펼칠 data-track 속성과 ref를 만든다. params는 ref로 붙이고, options.ref가 있으면 같이 채운다. */
export function useTrackProps<M extends EventMap, K extends EventKeys<M>>(
  key: K,
  ...[params, options = {}]: TrackPropsArgs<M, K>
): TrackProps {
  const { prefix = DEFAULT_PREFIX, ref: outer } = options;

  const latest = useRef(params);
  latest.current = params;
  const detach = useRef<(() => void) | undefined>(undefined);

  const ref = useCallback<RefCallback<Element>>(
    (el) => {
      if (!el) {
        const cleanup = detach.current;
        detach.current = undefined;
        cleanup?.();
        return;
      }

      bindParams(el, () => latest.current ?? {});
      const cleanupOuter = typeof outer === 'function' ? outer(el) : undefined;
      if (outer && typeof outer !== 'function') outer.current = el;

      detach.current = () => {
        bindParams(el, null);
        if (typeof cleanupOuter === 'function') cleanupOuter();
        else if (typeof outer === 'function') outer(null);
        else if (outer) outer.current = null;
      };
    },
    [outer],
  );

  return { [prefix]: key, ref };
}
