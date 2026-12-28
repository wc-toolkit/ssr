declare class LitElement extends HTMLElement {}
declare const css: (strings: TemplateStringsArray) => unknown;

export class StyledBase extends LitElement {
  static styles = css`
    :host {
      display: block;
    }
  `;
}
