import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/constants";
import { redirectResponse } from "@/lib/request-origin";

/** Keluar (sign out) lalu arahkan kembali ke halaman login. */
export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // 303 agar POST diarahkan menjadi GET ke halaman login. Origin disusun dari
  // header proxy, bukan `request.url` yang berisi alamat bind internal server.
  return redirectResponse(request, LOGIN_PATH, 303);
}
