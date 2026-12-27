import type { StandardSchemaV1 } from 'declarative-tracker';

// Standard Schema에 맞춘 검증기. 앱에서 이미 쓰는 스키마 라이브러리의 객체도 같은 자리에 쓸 수 있다.
export const productClickParams = {
  '~standard': {
    version: 1,
    vendor: 'declarative-tracker-examples',
    validate(input) {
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
  },
} satisfies StandardSchemaV1<unknown, { productId: string; position: number; list?: string }>;

export const heroParams = {
  '~standard': {
    version: 1,
    vendor: 'declarative-tracker-examples',
    validate(input) {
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
    },
  },
} satisfies StandardSchemaV1<unknown, { variant: string }>;

export const newsletterParams = {
  '~standard': {
    version: 1,
    vendor: 'declarative-tracker-examples',
    validate(input) {
      const plan =
        typeof input === 'object' && input !== null && 'plan' in input ? input.plan : null;
      if (plan === 'free' || plan === 'pro') return { value: { plan } };
      return { issues: [{ path: ['plan'], message: 'must be free or pro' }] };
    },
  },
} satisfies StandardSchemaV1<unknown, { plan: 'free' | 'pro' }>;
