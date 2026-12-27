import { createTracker } from 'declarative-tracker';
import { createTrackingHooks } from 'declarative-tracker/react';

import { createValidationStatus } from '../../validation-status';
import { appsflyer, ga4 } from './adapters';
import { events } from './events';

export const validationStatus = createValidationStatus();

export const tracker = createTracker({
  events,
  adapters: [ga4, appsflyer],
  context: { page: 'home' },
  debug: true,
  onValidationIssue: validationStatus.report,
});

// 폼에서는 상태를 ref로 연결하는 타입 지정 훅을 사용한다
export const { useFire, useTrackProps } = createTrackingHooks<typeof events>();
