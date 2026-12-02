import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Ошибки типов блокируют сборку — ловим их на CI, а не в рантайме.
  // Проверка: bunx tsc --noEmit (tsconfig excludes examples/, skills/, mini-services/)
  typescript: {
    ignoreBuildErrors: false,
  },
  // React Strict Mode: двойной вызов эффектов в dev помогает ловить
  // неидемпотентные побочные эффекты до продакшена.
  reactStrictMode: true,
};

export default nextConfig;
