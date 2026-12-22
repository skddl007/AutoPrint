import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function apiProxyRule(target: string) {
  return {
    target,
    // Keep Host header matching browser Origin so FastAPI's same_origin CSRF check passes in dev.
    changeOrigin: false,
    bypass(req: { headers: Record<string, string | string[] | undefined>; url?: string }) {
      const accept = String(req.headers.accept || "");
      const pathname = (req.url || "").split("?")[0];
      if (
        accept.includes("text/html") &&
        (pathname.endsWith(".html") ||
          pathname === "/admin/login" ||
          pathname === "/admin/register" ||
          pathname === "/platform/login")
      ) {
        return "/index.html";
      }
      return undefined;
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const backendUrl = env.VITE_API_TARGET || "http://127.0.0.1:8000";
  const srcPath = decodeURIComponent(new URL("./src", import.meta.url).pathname).replace(
    /^\/([A-Za-z]:)/,
    "$1"
  );

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": srcPath,
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/public/": apiProxyRule(backendUrl),
        "/admin/": apiProxyRule(backendUrl),
        "/platform/": apiProxyRule(backendUrl),
        "/setup/": apiProxyRule(backendUrl),
        "/webhooks/": apiProxyRule(backendUrl),
        "/s/": { target: backendUrl, changeOrigin: false },
        "/download/": { target: backendUrl, changeOrigin: false },
        "/health": { target: backendUrl, changeOrigin: false },
      },
    },
  };
});
