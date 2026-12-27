import { fireEvent, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import html from '../index.html?raw';
import { mockViewport } from '../../test-viewport';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps tracking validation clear through the Vanilla demo and displays errors in the page', async () => {
  const viewport = mockViewport();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  await import('./main');
  const log = document.getElementById('log');
  const status = screen.getByRole('status');

  viewport.showHero();
  fireEvent.click(screen.getByRole('button', { name: 'Product 1' }));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pro' } });
  const form = screen.getByRole('button', { name: 'Subscribe' }).closest('form');
  if (!form) throw new Error('Newsletter form missing');
  fireEvent.submit(form);
  viewport.scrollToEnd();

  expect(status.textContent).toBe('');
  expect(log?.textContent).toContain('view_hero {"variant":"a"}');
  expect(log?.textContent).toContain('select_item {"item_id":"p1","index":1,"list":"featured"}');
  expect(log?.textContent).toContain('sign_up {"method":"pro"}');
  for (const percent of [25, 50, 75, 100]) {
    expect(log?.textContent).toContain(`scroll {"percent":${percent}}`);
  }

  const broken = screen.getByRole('button', { name: 'Product 2' });
  broken.setAttribute('data-track-params', '{"productId":"p2","position":"2"}');
  fireEvent.click(broken);
  expect(status.textContent).toBe(
    'Tracking errors: 1. product-click — position: must be a positive integer',
  );
});
