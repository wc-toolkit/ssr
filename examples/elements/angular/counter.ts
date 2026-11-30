import "@angular/compiler";
import { Component, Input } from "@angular/core";
import { createCustomElement } from "@angular/elements";
import { createApplication } from "@angular/platform-browser";

@Component({
  selector: "angular-counter",
  standalone: true,
  template: `<p>count: {{ start }}</p>`,
})
export class AngularCounter {
  @Input() start = 0;
}

export const ready = createApplication({ providers: [] }).then((app) => {
  customElements.define("angular-counter", createCustomElement(AngularCounter, { injector: app.injector }));
});
