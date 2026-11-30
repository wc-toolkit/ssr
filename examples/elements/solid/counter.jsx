import { customElement } from "solid-element";

customElement("solid-counter", { start: 0 }, (props) => <p>count: {props.start}</p>);
