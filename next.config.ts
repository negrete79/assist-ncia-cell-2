import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* web-push fora do bundle: carregado nativamente em runtime (evita
     quebra de interop CJS no ambiente da Vercel) */
  serverExternalPackages: ["web-push"],
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
