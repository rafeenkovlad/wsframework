import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import http from "http";
import https from "https";
import { URL } from "url";

/**
 * Vite plugin: reverse-proxy for /queue-api/{encodedTargetUrl}
 * Forwards the request body to the real target, passing all headers.
 * This avoids CORS issues during local development.
 */
function queueProxyPlugin(): Plugin {
  return {
    name: "queue-proxy",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/queue-api/")) return next();

        const match = req.url.match(/^\/queue-api\/([^/?]+)/);
        if (!match) return next();

        const targetUrl = decodeURIComponent(match[1]);
        let parsed: URL;
        try {
          parsed = new URL(targetUrl);
        } catch {
          res.statusCode = 400;
          res.end("Invalid target URL");
          return;
        }

        // Collect request body
        const chunks: Buffer[] = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          const body = Buffer.concat(chunks);
          const isHttps = parsed.protocol === "https:";
          const transport = isHttps ? https : http;

          const proxyReq = transport.request(
            {
              hostname: parsed.hostname,
              port: parsed.port || (isHttps ? 443 : 80),
              path: "/",
              method: req.method,
              headers: {
                ...req.headers,
                host: parsed.host,
              },
            },
            (proxyRes) => {
              // Forward status & headers, add CORS
              res.writeHead(proxyRes.statusCode || 200, {
                ...proxyRes.headers,
                "access-control-allow-origin": "*",
                "access-control-allow-headers": "*",
                "access-control-allow-methods": "*",
              });
              proxyRes.pipe(res);
            }
          );

          proxyReq.on("error", (err) => {
            res.statusCode = 502;
            res.end(`Proxy error: ${err.message}`);
          });

          proxyReq.end(body);
        });
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    proxy: {
      "/proxy-api": {
        target: "https://intelion.cloud",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/proxy-api/, ""),
        secure: true,
      },
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    queueProxyPlugin(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
