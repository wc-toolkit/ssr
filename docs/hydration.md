# Hydration

The server markup is correct. What the client bundle does with it is the page's decision. This page covers the three modes and when to use each.

The server markup is correct. What the client bundle does with it is a page decision. `head()` on a preset and `hydrationScript()` return the script for you, and the default picks the right one for the manifest:

- **Auto** (default): the replace script when the manifest lists a Lit or Stencil element, since those append a second copy of their markup without it. Otherwise nothing, so the server markup stays.
- **Keep**: the server markup stays. FAST and LWC keep it.
- **Replace**: `clearServerShadowRootsScript` empties each declarative shadow root before the components run.

Place the hydration script before the client bundles, and load the bundles at the end of `<body>`. If a bundle runs first, the browser discards the server's copy and logs "A second declarative shadow root cannot be created on a host." Components that create their shadow root in `connectedCallback` should reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`. The props in `state` must match what the client renders. The [`@wc-toolkit/ssr` README](../packages/ssr/README.md#hydration) has the details.

