# declarative-tracker

## 0.3.0

### Minor Changes

- c0d151f: Add `tracker.attrs()` for event-map-typed JSX and HTML attributes. Require params in typed attribute helpers and React hooks for events with required fields. Include event keys and failing field paths in debug schema warnings.
- 0198f80: Expose schema issues through `onValidationIssue` independently of console logging. Show validation errors in the React and Vanilla demos and exercise their primary tracking flows in CI.

### Patch Changes

- 78e41f4: Fix `click` and `submit` dropping an event when the closest tracked element belongs to another trigger. The delegated listener now walks up the ancestors until it finds one whose trigger matches, so an impression-tracked child no longer swallows a click on the card around it.
- 75e7b82: `impression` now detects a missing `IntersectionObserver` instead of throwing. Where there is none it observes nothing and warns in debug mode, and a trigger that fails to attach one element no longer stops `observe()` from attaching the rest.
- 241519b: Move schema validation and issue reporting into an internal event validator.
- a809855: Middleware errors no longer reach the caller of `fire()`. A middleware that throws drops its own event and reports to `onError` with the new `middleware` phase, so a broken tracking layer cannot break the click handler or the render that fired the event.
- 31f28b4: Honor continuous impression thresholds, reconcile DOM changes within the observation root, and clean up composed React refs when they change or detach.

## 0.2.0

### Minor Changes

- a86aef4: Add `createTrackAttrs<Events>()`. Bind `trackAttrs` to your event map once and every call checks the key and params without spelling out generics.
- 0c168e5: Add `schema` to event definitions. Pass any Standard Schema (zod, valibot, arktype, ...) and, with `debug: true`, every `fire()` validates the merged params and warns about issues. `defineEvent` infers the params type from the schema's output.
