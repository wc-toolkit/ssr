import { defineConfig } from "vite-plus";
import analog from '@analogjs/platform';
import angular from '@analogjs/vite-plugin-angular';

export default defineConfig({
  build: {
    target: ['es2020'],
  },
  resolve: {
    mainFields: ['module'],
  },
  plugins: [
    analog({ server: { entry: 'src/server/main.ts' } }),
    angular(),
  ],
});
