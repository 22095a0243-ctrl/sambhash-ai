import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400 });
  }

  if (typeof body.email !== "string" || typeof body.password !== "string" || !body.email.trim() || !body.password) {
    return NextResponse.json({ error: "Enter your email address and password." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase is not configured for this app." }, { status: 503 });
  }

  const { error } = await supabase.auth.signInWithPassword({
    email: body.email.trim(),
    password: body.password,
  });

  if (error) {
    const message = error.message.toLowerCase().includes("email not confirmed")
      ? "Please confirm your email using the link we sent, then try signing in again. If you already clicked it, request a fresh confirmation email."
      : error.message;
    return NextResponse.json({ error: message }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
