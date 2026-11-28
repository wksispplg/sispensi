import "server-only";

/**
 * Ambil host (domain[:port]) dari sebuah URL, origin, atau header host.
 * Nilai tanpa skema dianggap https agar header seperti `x-forwarded-host`
 * tetap bisa diproses.
 */
function hostOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const candidate = value.includes("://") ? value : `https://${value}`;
  try {
    return new URL(candidate).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Pastikan permintaan datang dari website SIPENSI sendiri (proteksi CSRF).
 *
 * Di balik reverse proxy (Hostinger, Vercel, dan sejenisnya) `request.url`
 * bisa berisi alamat internal (mis. `http://127.0.0.1:3000`) atau skema yang
 * berbeda dari yang dilihat browser (http vs https). Membandingkan origin
 * secara utuh karena itu selalu gagal dan permintaan yang sah ikut ditolak.
 * Jadi kita bandingkan host-nya saja, memakai header proxy bila tersedia.
 */
export function isTrustedOrigin(request: Request): boolean {
  // Browser modern menandai permintaan dari situs lain sebagai cross-site.
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;

  const origin = request.headers.get("origin");
  // Permintaan tanpa Origin (mis. curl) tidak membawa risiko CSRF; validasi
  // autentikasi dan rate limit tetap berjalan di route masing-masing.
  if (!origin) return true;

  const allowedHosts = new Set<string>();
  for (const value of [
    // Header proxy bisa berisi daftar dipisahkan koma; ambil host pertama.
    request.headers.get("x-forwarded-host")?.split(",")[0],
    request.headers.get("host"),
    process.env.NEXT_PUBLIC_APP_URL,
    request.url,
  ]) {
    const host = hostOf(value?.trim());
    if (host) allowedHosts.add(host);
  }

  const requestHost = hostOf(origin);
  return requestHost !== null && allowedHosts.has(requestHost);
}
