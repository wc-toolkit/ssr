export default defineNuxtConfig({
  compatibilityDate: "2026-01-01",
  app: {
    head: {
      script: [{ src: "/components.js" }],
    },
  },
  vue: {
    compilerOptions: {
      isCustomElement: (tag) => tag.startsWith("acme-"),
    },
  },
});
