import "server-only";

import { NextResponse } from "next/server";

/**
 * Host yang hanya bisa dijangkau dari dalam server. Alamat seperti ini tidak
 * pernah boleh dipakai untuk membuat tautan yang dibuka browser.
 */
function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "[::1]" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host === "[::]" ||
    host.startsWith("127.")
  );
}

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
 * Ubah URL/header host menjadi origin publik (`https://domain`), atau null
 * bila nilainya tidak valid atau mengarah ke alamat internal.
 */
function publicOriginOf(
  value: string | null | undefined,
  fallbackProtocol: string,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const candidate = trimmed.includes("://")
    ? trimmed
    : `${fallbackProtocol}://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (isLocalHostname(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Origin yang dilihat pengunjung, untuk membangun URL absolut (redirect, QR).
 *
 * `request.url` pada Route Handler TIDAK memakai header `Host`; di balik proxy
 * ia berisi alamat bind server (mis. `http://0.0.0.0:3000`). Karena itu kita
 * susun dari sumber paling tepercaya: env aplikasi, lalu header proxy, lalu
 * header `Host` — dan tolak semua alamat internal. Bila tidak ada yang bisa
 * dipakai, hasilnya null agar pemanggil memakai Location relatif.
 */
export function getPublicOrigin(request: Request): string | null {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol = forwardedProto === "http" ? "http" : "https";

  for (const value of [
    process.env.NEXT_PUBLIC_APP_URL,
    // Header proxy bisa berisi daftar dipisahkan koma; ambil host pertama.
    request.headers.get("x-forwarded-host")?.split(",")[0],
    request.headers.get("host"),
  ]) {
    const origin = publicOriginOf(value, protocol);
    if (origin) return origin;
  }

  return null;
}

/**
 * Redirect yang aman di balik reverse proxy: Location absolut bila origin
 * publik diketahui, atau Location relatif bila tidak (browser menyelesaikan
 * sendiri terhadap alamat yang sedang dibuka).
 */
export function redirectResponse(
  request: Request,
  path: string,
  status = 303,
): NextResponse {
  const origin = getPublicOrigin(request);
  return new NextResponse(null, {
    status,
    headers: { Location: origin ? new URL(path, origin).href : path },
  });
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
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;
  // Permintaan dari halaman SIPENSI sendiri sudah pasti sah; perbandingan host
  // tidak diperlukan dan bisa gagal bila proxy menulis ulang Host/Origin.
  if (site === "same-origin" || site === "same-site") return true;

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
