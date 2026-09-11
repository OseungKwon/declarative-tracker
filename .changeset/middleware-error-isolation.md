---
'declarative-tracker': patch
---

Middleware errors no longer reach the caller of `fire()`. A middleware that throws drops its own event and reports to `onError` with the new `middleware` phase, so a broken tracking layer cannot break the click handler or the render that fired the event.
