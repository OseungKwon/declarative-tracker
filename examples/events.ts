import { defineEvent, type InferParams, type TargetMap } from 'declarative-tracker';

import { heroParams, newsletterParams, productClickParams } from './event-schemas';

export function createDemoEvents<T extends 'manual' | 'submit'>({
  newsletterTrigger,
}: {
  newsletterTrigger: T;
}) {
  return {
    'hero-view': defineEvent({
      schema: heroParams,
      trigger: 'impression',
      options: { threshold: 0.5, minVisibleMs: 1000 },
      targets: {
        ga4: (e) => ({ name: 'view_hero', params: { variant: e.params.variant } }),
        appsflyer: { eventName: 'af_content_view' },
      },
    }),

    'product-click': defineEvent({
      schema: productClickParams,
      trigger: 'click',
      targets: {
        ga4: (e) => ({
          name: 'select_item',
          params: {
            item_id: e.params.productId,
            index: e.params.position,
            list: e.params.list,
          },
        }),
        appsflyer: (e) => ({
          eventName: 'af_content',
          eventValue: { af_content_id: e.params.productId },
        }),
      },
    }),

    'page-scroll': defineEvent({
      trigger: 'scroll-depth',
      options: { milestones: [0.25, 0.5, 0.75, 1] },
      targets: {
        ga4: (e) => ({ name: 'scroll', params: { percent: e.params.scrollDepthPercent } }),
      },
    }),

    'newsletter-submit': {
      schema: newsletterParams,
      trigger: newsletterTrigger,
      targets: {
        ga4: ({ params }) => ({ name: 'sign_up', params: { method: params.plan } }),
        appsflyer: { eventName: 'af_complete_registration' },
      } satisfies TargetMap<InferParams<{ schema: typeof newsletterParams }>>,
    },
  };
}
