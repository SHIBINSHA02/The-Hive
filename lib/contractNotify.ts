// lib/contractNotify.ts
// Refreshes notifications for both parties of a contract after a change. Never throws: a failed
// notification must not fail the action that triggered it.
import User from "@/db/models/User";
import { generateUserNotifications } from "@/lib/notificationService";

export async function notifyParties(c: { ownerId?: string; partyB_ClerkId?: string | null }, opts: { includePartyB?: boolean } = {}) {
  try {
    const ids = [c.ownerId, opts.includePartyB === false ? null : c.partyB_ClerkId].filter(Boolean) as string[];
    for (const clerkId of ids) {
      const user = await User.findOne({ clerkId });
      if (user) await generateUserNotifications(user._id as never);
    }
  } catch (err) {
    console.error("Failed to refresh notifications", err);
  }
}
