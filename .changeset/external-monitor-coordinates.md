---
"@shipworthy/anchor": patch
"@shipworthy/anchor-cli": patch
---

Fix external-monitor restoration by converting AppKit screen bounds to Accessibility window coordinates before assigning monitors or clamping window positions. Existing saved layouts keep their monitor configuration and can be restored without being recreated.
