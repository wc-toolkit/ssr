/// <reference types="@solidjs/start/env" />

declare module "solid-js" {
  namespace JSX {
    interface IntrinsicElements {
      "acme-counter": { start?: string | number; children?: unknown };
    }
  }
}
