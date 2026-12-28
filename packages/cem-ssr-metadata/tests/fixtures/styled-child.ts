import { StyledBase } from "./styled-base";
declare const css: (strings: TemplateStringsArray) => unknown;

export class StyledChild extends StyledBase {}
customElements.define("styled-child", StyledChild);

export class OverrideChild extends StyledBase {
  static styles = css`
    :host {
      display: inline;
    }
  `;
}
customElements.define("override-child", OverrideChild);
