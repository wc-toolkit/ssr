---
"@wc-toolkit/cem-ssr-metadata": minor
---

The generator entry (`./generator`) now merges a base class's SSR metadata into its subclasses, including a base declared in another file. A subclass inherits the base's static styles, client-only and ancestor needs, light DOM needs, and dependencies. Its own `static styles` replace the inherited ones. The analyzer entry is unchanged.
