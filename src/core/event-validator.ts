import { type ErrorHandler, guard } from './errors';
import type { Logger } from './logger';
import type { EventMap, TrackingEvent } from './types';

export interface ValidationIssue {
  readonly eventKey: string;
  readonly path: readonly PropertyKey[];
  readonly message: string;
  readonly element?: Element;
}

interface EventValidatorOptions {
  events: EventMap;
  debug: boolean;
  logger: Logger;
  onError: ErrorHandler;
  onValidationIssue: ((issue: ValidationIssue) => void) | undefined;
}

/** schema 검증 결과를 보고한다. 이벤트에는 원래 params를 사용한다. */
export function createEventValidator({
  events,
  debug,
  logger,
  onError,
  onValidationIssue,
}: EventValidatorOptions): ((event: TrackingEvent) => void) | undefined {
  if (!debug && !onValidationIssue) return undefined;
  const asyncSchemaWarned = new Set<string>();

  return (event) => {
    guard(
      () => {
        const { key, params, element } = event;
        const schema = events[key]?.schema;
        if (!schema) return;

        const result = schema['~standard'].validate(params);
        if (result instanceof Promise) {
          if (!asyncSchemaWarned.has(key)) {
            asyncSchemaWarned.add(key);
            logger.warn(`schema for "${key}" validates asynchronously; skipped`);
          }
          return result;
        }
        if (!result.issues) return;

        const issues = result.issues.map(({ path, message }) => ({
          eventKey: key,
          path: path?.map((segment) => (typeof segment === 'object' ? segment.key : segment)) ?? [],
          message,
          ...(element ? { element } : {}),
        }));
        if (debug) {
          const summary = issues.map(({ path, message }) => {
            const field = path.map(String).join('.');
            return field ? `${field}: ${message}` : message;
          });
          logger.warn(`invalid params for "${key}": ${summary.join('; ')}`, result.issues);
        }
        if (onValidationIssue) {
          for (const issue of issues) {
            guard(
              onValidationIssue.bind(undefined, issue),
              { phase: 'validation', event },
              onError,
            );
          }
        }
      },
      { phase: 'validation', event },
      onError,
    );
  };
}
