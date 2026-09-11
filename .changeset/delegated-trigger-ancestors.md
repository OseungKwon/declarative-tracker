---
'declarative-tracker': patch
---

Fix `click` and `submit` dropping an event when the closest tracked element belongs to another trigger. The delegated listener now walks up the ancestors until it finds one whose trigger matches, so an impression-tracked child no longer swallows a click on the card around it.
