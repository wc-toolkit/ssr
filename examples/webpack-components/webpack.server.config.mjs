import { resolve } from "node:path";
import webpack from "webpack";
import { WcSsrWebpackPlugin } from "@wc-toolkit/ssr/webpack";

export default {
  mode: "production",
  target: "web",
  entry: resolve(import.meta.dirname, "wc/components.js"),
  output: {
    path: resolve(import.meta.dirname, "dist"),
    filename: "ssr-components.js",
    library: { type: "var", name: "components" },
  },
  optimization: { splitChunks: false, runtimeChunk: false },
  plugins: [new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }), new WcSsrWebpackPlugin()],
};
