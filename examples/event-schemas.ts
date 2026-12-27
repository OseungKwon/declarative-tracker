import type { StandardSchemaV1 } from 'declarative-tracker';

function schema<T>(
  validate: StandardSchemaV1<unknown, T>['~standard']['validate'],
): StandardSchemaV1<unknown, T> {
  return { '~standard': { version: 1, vendor: 'declarative-tracker-examples', validate } };
}

export const productClickParams = schema<{ productId: string; position: number; list?: string }>(
  (input) => {
    if (typeof input !== 'object' || input === null) {
      return { issues: [{ message: 'must be an object' }] };
    }

    const { productId, position, list } = input as Record<string, unknown>;
    if (typeof productId !== 'string' || productId.trim() === '') {
      return {
        issues: [
          {
            path: ['productId'],
            message: productId === undefined ? 'is required' : 'must be a non-empty string',
          },
        ],
      };
    }
    if (typeof position !== 'number' || !Number.isInteger(position) || position < 1) {
      return { issues: [{ path: ['position'], message: 'must be a positive integer' }] };
    }
    if (list !== undefined && typeof list !== 'string') {
      return { issues: [{ path: ['list'], message: 'must be a string' }] };
    }
    return {
      value: list === undefined ? { productId, position } : { productId, position, list },
    };
  },
);

export const heroParams = schema<{ variant: string }>((input) => {
  if (
    typeof input === 'object' &&
    input !== null &&
    'variant' in input &&
    typeof input.variant === 'string' &&
    input.variant.trim() !== ''
  ) {
    return { value: { variant: input.variant } };
  }
  return { issues: [{ path: ['variant'], message: 'must be a non-empty string' }] };
});

export const newsletterParams = schema<{ plan: 'free' | 'pro' }>((input) => {
  const plan = typeof input === 'object' && input !== null && 'plan' in input ? input.plan : null;
  if (plan === 'free' || plan === 'pro') return { value: { plan } };
  return { issues: [{ path: ['plan'], message: 'must be free or pro' }] };
});
