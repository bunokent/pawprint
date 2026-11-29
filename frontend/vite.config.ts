import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  // frontend/.env (copied from frontend/.env.example); real environment variables always win.
  const env = loadEnv(mode, process.cwd(), "");
  const apiUrl = env.PAWPRINT_API_URL ?? "http://127.0.0.1:8000";

  return {
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    plugins: [
      react({
        babel: {
          plugins: ["babel-plugin-react-compiler"],
        },
      }),
      tailwindcss(),
    ],
    server: {
      port: 5173,
      proxy: {
        "/api": { target: apiUrl, changeOrigin: true },
        "/media": { target: apiUrl, changeOrigin: true },
        "/private-media": { target: apiUrl, changeOrigin: true },
        "/ws": { target: apiUrl.replace(/^http/, "ws"), ws: true },
      },
    },
  };
});
