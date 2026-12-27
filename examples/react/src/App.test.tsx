import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { mockViewport } from '../../test-viewport';
import App from './App';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('keeps tracking validation clear through the React demo and displays errors in the page', () => {
  const viewport = mockViewport();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const { container } = render(<App />);
  const log = container.querySelector('#log');
  const status = screen.getByRole('status');

  act(() => viewport.showHero());
  fireEvent.click(screen.getByRole('button', { name: 'Product 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'add product' }));
  fireEvent.click(screen.getByRole('button', { name: 'Product 4' }));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pro' } });
  const form = screen.getByRole('button', { name: 'Subscribe' }).closest('form');
  if (!form) throw new Error('Newsletter form missing');
  fireEvent.submit(form);
  act(() => viewport.scrollToEnd());

  expect(status.textContent).toBe('');
  expect(log?.textContent).toContain('view_hero {"variant":"a"}');
  expect(log?.textContent).toContain('select_item {"item_id":"p1","index":1,"list":"featured"}');
  expect(log?.textContent).toContain('select_item {"item_id":"p4","index":4,"list":"featured"}');
  expect(log?.textContent).toContain('sign_up {"method":"pro"}');
  for (const percent of [25, 50, 75, 100]) {
    expect(log?.textContent).toContain(`scroll {"percent":${percent}}`);
  }

  const broken = screen.getByRole('button', { name: 'Product 4' });
  broken.setAttribute('data-track-params', '{"position":4}');
  fireEvent.click(broken);
  expect(status.textContent).toBe('Tracking errors: 1. product-click — productId: is required');
});
