import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export default defineConfig(({ mode }) => ({
  plugins: [
    {
      name: "pages-entry",
      // The root HTML checked into the publishing branch already points at the last build.
      transformIndexHtml: {
        order: "pre" as const,
        handler(html: string) {
          return html
            .replace(/^[ \t]*<script type="module"[^>]+src="[^"]*\/assets\/index-[^"]+\.js"><\/script>\r?\n/gm, "")
            .replace(/^[ \t]*<link rel="stylesheet"[^>]+href="[^"]*\/assets\/index-[^"]+\.css">\r?\n/gm, "")
            .replace(/href="[^"]*favicon[^"]*\.png"/, 'href="PAGE_FAVICON"')
            .replace("</head>", '  <script type="module" src="/src/main.tsx"></script>\n  </head>');
        },
      },
    },
    { name: "pages-favicon", transformIndexHtml: { order: "post" as const, handler: (html: string) => html.replace("PAGE_FAVICON", "./favicon.png") } },
    react(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  base: './',
  build: { outDir: '.site-build' },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
}));
