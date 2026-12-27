import type { Tracker } from '../core/tracker';
import type { EventDefinition, Params, TriggerName } from '../core/types';
import { DEFAULT_PREFIX, resolveElement } from './resolve';
import type { Trigger, TriggerInstance } from './trigger';
import { defaultTriggers } from './triggers';

export interface ObserveOptions {
  root?: Element;
  prefix?: string;
  triggers?: Trigger[];
}

export type Unobserve = () => void;

const noop: Unobserve = () => undefined;

/** root 아래의 data-track 요소를 찾아 트리거에 연결하고, DOM 변경을 계속 감시한다. */
export function observe(tracker: Tracker, options: ObserveOptions = {}): Unobserve {
  if (typeof document === 'undefined') return noop;

  const doc = document;
  const getBody = () => doc.body as HTMLElement | null;
  const { root = getBody(), prefix = DEFAULT_PREFIX, triggers = defaultTriggers() } = options;
  if (!root) {
    let stop = noop;
    const start = () => {
      const body = getBody();
      if (body) stop = observeRoot(tracker, body, prefix, triggers);
    };
    doc.addEventListener('DOMContentLoaded', start, { once: true });
    return () => {
      doc.removeEventListener('DOMContentLoaded', start);
      stop();
    };
  }
  return observeRoot(tracker, root, prefix, triggers);
}

function observeRoot(
  tracker: Tracker,
  root: Element,
  prefix: string,
  triggers: Trigger[],
): Unobserve {
  const { events, logger } = tracker;
  const selector = `[${prefix}]`;
  const warn = (message: string) => {
    logger.warn(message);
  };

  const names = new Set<TriggerName>();
  for (const trigger of triggers) {
    if (names.has(trigger.name)) {
      throw new Error(`[declarative-tracker] duplicate trigger name "${trigger.name}"`);
    }
    names.add(trigger.name);
  }

  const instances = new Map<TriggerName, TriggerInstance>();
  let attached = new WeakMap<Element, { key: string; instance: TriggerInstance }>();
  let unmounted = false;
  const warnedTriggers = new Set<string>();

  /** 요소의 params를 지금 읽어서 fire한다. 키의 트리거가 다르면 보내지 않는다. */
  function fireFrom(el: Element, trigger: TriggerName, extra?: Params): boolean {
    if (unmounted || !root.contains(el)) return false;
    const key = el.getAttribute(prefix);
    if (!key || !Object.hasOwn(events, key) || events[key]?.trigger !== trigger) return false;
    const resolved = resolveElement(el, { prefix, warn });
    if (!resolved) return false;

    const params = extra ? { ...resolved.params, ...extra } : resolved.params;
    (tracker as Tracker<Record<string, EventDefinition>>).fire(resolved.key, params, {
      trigger,
      element: el,
    });
    return true;
  }

  /** 키만 읽어 트리거에 연결한다. params는 전송 시점에 읽는다. 한 요소의 실패가 나머지를 막지 않는다. */
  function reconcile(el: Element): void {
    const key = root.contains(el) ? el.getAttribute(prefix) : null;
    const previous = attached.get(el);
    if (previous?.key === key) return;
    if (previous) detach(el);
    if (!key) return;
    const definition = Object.hasOwn(events, key) ? events[key] : undefined;
    if (!definition) {
      warn(`no event named "${key}"`);
      return;
    }
    if (definition.trigger === 'manual') return;

    const instance = instances.get(definition.trigger);
    if (!instance) {
      if (!warnedTriggers.has(definition.trigger)) {
        warnedTriggers.add(definition.trigger);
        warn(`no trigger registered for "${definition.trigger}" (used by event "${key}")`);
      }
      return;
    }
    try {
      instance.attach(el, definition.options);
    } catch (error) {
      logger.error(`trigger "${definition.trigger}" failed to attach "${key}"`, error);
      return;
    }
    if (!unmounted) attached.set(el, { key, instance });
  }

  function detach(el: Element): void {
    const previous = attached.get(el);
    if (!previous) return;
    attached.delete(el);
    try {
      previous.instance.detach?.(el);
    } catch (error) {
      logger.error('trigger failed to detach an element', error);
    }
  }

  /** node 자신과 하위의 data-track 요소를 순회한다. */
  function eachTracked(node: Node, visit: (el: Element) => void): void {
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (el.hasAttribute(prefix) || attached.has(el)) visit(el);
    if (el.childElementCount > 0) el.querySelectorAll(selector).forEach(visit);
  }

  /** 배치의 최종 상태를 기준으로 요소마다 한 번만 처리한다. */
  function onMutations(records: MutationRecord[]): void {
    const changed = new Set<Element>();
    const collect = (el: Element) => changed.add(el);
    for (const record of records) {
      if (record.type === 'attributes') {
        changed.add(record.target as Element);
        continue;
      }
      for (const node of record.removedNodes) eachTracked(node, collect);
      for (const node of record.addedNodes) eachTracked(node, collect);
    }
    for (const el of changed) {
      if (unmounted) break;
      reconcile(el);
    }
  }

  let observer: MutationObserver | undefined;
  function stop() {
    if (unmounted) return;
    unmounted = true;
    observer?.disconnect();
    for (const [name, instance] of instances) {
      try {
        instance.destroy();
      } catch (error) {
        logger.error(`trigger "${name}" failed to destroy`, error);
      }
    }
    instances.clear();
    attached = new WeakMap();
  }

  try {
    for (const trigger of triggers) {
      instances.set(
        trigger.name,
        trigger.setup({
          root,
          prefix,
          logger,
          fire: (el, extra) => fireFrom(el, trigger.name, extra),
        }),
      );
    }
    observer = new MutationObserver(onMutations);
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [prefix],
    });
    eachTracked(root, reconcile);
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}
