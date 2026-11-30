<svelte:options customElement="svelte-counter" />

<script>
  let { start = 0 } = $props();
</script>

<p>count: {start}</p>
