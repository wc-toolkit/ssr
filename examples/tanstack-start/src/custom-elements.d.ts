import "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "acme-counter": { start?: string | number; children?: unknown };
    }
  }
}
