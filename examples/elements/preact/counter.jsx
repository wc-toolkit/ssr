import register from "preact-custom-element";

function Counter({ start = 0 }) {
  return <p>count: {start}</p>;
}

register(Counter, "preact-counter", ["start"], { shadow: true });
