import type { ValidationIssue } from 'declarative-tracker';

export function createValidationStatus() {
  let count = 0;
  let snapshot = '';
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    report({ eventKey, path, message }: ValidationIssue) {
      const field = path.map(String).join('.');
      const issue = field ? `${field}: ${message}` : message;
      count += 1;
      snapshot = `Tracking errors: ${count}. ${eventKey} — ${issue}`;
      for (const listener of listeners) listener();
    },
  };
}
