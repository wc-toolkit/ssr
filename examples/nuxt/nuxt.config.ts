export default defineNuxtConfig({
  compatibilityDate: "2026-01-01",
  app: {
    head: {
      script: [{ src: "/components.js", tagPosition: "bodyClose" }],
    },
  },
  vue: {
    compilerOptions: {
      isCustomElement: (tag) => tag.startsWith("acme-"),
    },
  },
});
