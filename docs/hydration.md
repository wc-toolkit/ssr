# Hydration

The server markup is correct; what the client bundle does with it is a page decision. `head()` on a preset and `hydrationScript()` return the script for you, and the default picks a mode from the manifest:

- **Auto** (default): the replace script when the manifest lists a Lit or Stencil element, since those append a second copy of their markup without it. Otherwise nothing, so the server markup stays.
- **Keep**: the server markup stays. FAST and LWC keep it.
- **Replace**: `clearServerShadowRootsScript` empties each declarative shadow root before the components run.

The replace script clears every declarative shadow root on the page. Auto mode chooses replace if the manifest lists any Lit or Stencil element, even if a particular route uses other elements. Check mixed-framework pages in a browser to confirm client components recreate the expected content.

Place the hydration script before the client bundles, and load the bundles at the end of `<body>`. If a bundle runs first, the browser discards the server's copy and logs "A second declarative shadow root cannot be created on a host." Components that create their shadow root in `connectedCallback` should reuse an existing one: `this.shadowRoot ?? this.attachShadow({ mode: "open" })`. The props in `state` must match what the client renders. The [`@wc-toolkit/ssr` README](../packages/ssr/README.md#hydration) has the details.

