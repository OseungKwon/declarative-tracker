# Examples

Each example links the library from the repo root, so build it first.

```bash
pnpm install
pnpm build
pnpm --filter example-vanilla dev   # http://localhost:5173
pnpm --filter example-react dev
```

| Example                | Shows                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| [`vanilla`](./vanilla) | `createTracker` + `observe`, `data-track-*` attributes, ancestor `data-track-ctx-*`, manual `fire`      |
| [`react`](./react)     | `TrackingProvider`, `createTrackingHooks`, `trackAttrs`, `useTrackProps`, submit trigger, late elements |

Both demos display validation errors at the top of the page, including the event key and the latest failing field. To see it, remove the product ID from a product button's `data-track-params` attribute and click it.

`pnpm test` runs the demo flows in CI. The tests require the impression, product click, newsletter, and scroll events to produce their expected payloads with an empty validation status. They also verify that malformed product data appears in the status.
