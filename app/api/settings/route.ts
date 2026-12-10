// app/api/settings/route.ts
// GET:   profile (from Clerk), display preferences, and today's exchange rates (for client-side formatting).
// PATCH: update display preferences { currency?, locale? }.
import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import User from "@/db/models/User";
import { getRates } from "@/lib/fx";
import { isCurrency, isLocale, normalizePreferences } from "@/lib/preferencesShared";

export async function GET() {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const [user, clerkUser, rates] = await Promise.all([
      User.findOne({ clerkId }).select("preferences name email").lean(),
      currentUser(),
      getRates(),
    ]);

    const fullName =
      [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ").trim() || user?.name || null;

    return NextResponse.json({
      profile: {
        name: fullName,
        email: clerkUser?.primaryEmailAddress?.emailAddress ?? user?.email ?? null,
        imageUrl: clerkUser?.imageUrl ?? null,
      },
      preferences: normalizePreferences(user?.preferences),
      rates,
    });
  } catch (err) {
    console.error("GET Settings Error", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const update: Record<string, string> = {};
    if (body.currency !== undefined) {
      if (!isCurrency(body.currency)) return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
      update["preferences.currency"] = body.currency.toUpperCase();
    }
    if (body.locale !== undefined) {
      if (!isLocale(body.locale)) return NextResponse.json({ error: "Unsupported format" }, { status: 400 });
      update["preferences.locale"] = body.locale;
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    await connectDB();
    const user = await User.findOneAndUpdate({ clerkId }, { $set: update }, { new: true }).select("preferences").lean();
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    return NextResponse.json({ preferences: normalizePreferences(user.preferences) });
  } catch (err) {
    console.error("PATCH Settings Error", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
