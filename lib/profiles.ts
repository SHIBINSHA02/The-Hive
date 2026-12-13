// lib/profiles.ts
import type { Model } from "mongoose";
import type { IUser } from "@/db/models/User";
import ClientProfile, { type IClientProfile } from "@/db/models/ClientProfile";
import ContractProfile, { type IContractProfile } from "@/db/models/ContractProfile";

async function ensureProfile<T>(Profile: Model<T>, user: IUser): Promise<T> {
  const filter = { user: user._id };
  const name = user.name || user.email?.split("@")[0] || "";
  try {
    return (await Profile.findOneAndUpdate(filter, { $setOnInsert: { name } }, { new: true, upsert: true }))!;
  } catch (err) {
    // Two requests at once can both try to insert; the loser reads the winner's document.
    if ((err as { code?: number }).code !== 11000) throw err;
    return (await Profile.findOne(filter))!;
  }
}

/** The user's client and contractor profiles, created if missing. Existing profiles aren't changed. */
export async function ensureProfiles(user: IUser) {
  const [clientProfile, contractorProfile] = await Promise.all([
    ensureProfile<IClientProfile>(ClientProfile, user),
    ensureProfile<IContractProfile>(ContractProfile, user),
  ]);
  return { clientProfile, contractorProfile };
}
