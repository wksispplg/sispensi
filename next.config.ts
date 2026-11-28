import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Hosting Hostinger memblokir koneksi ke port lokal, sehingga worker
    // PostCSS/Tailwind milik Turbopack (yang berjalan sebagai proses Node
    // terpisah dan berkomunikasi lewat socket) gagal dihubungi saat build:
    // "node process exited before we could connect to it with exit status: 0".
    // Jalankan evaluasi Node (PostCSS, loader webpack, Babel) sebagai worker
    // thread di dalam proses Next.js agar tidak perlu membuka port lokal.
    turbopackPluginRuntimeStrategy: "workerThreads",
  },
};

export default nextConfig;
