---
'declarative-tracker': patch
---

`impression` now detects a missing `IntersectionObserver` instead of throwing. Where there is none it observes nothing and warns in debug mode, and a trigger that fails to attach one element no longer stops `observe()` from attaching the rest.
