// scripts/seed-received-contract.ts
// Adds ONE contract that shows up in the "Received" tab of /dashboard/requests
// for the given email. Additive only: nothing is deleted.
//
// Usage:
//   npx tsx scripts/seed-received-contract.ts [receiverEmail] [ownerEmail]
// receiverEmail defaults to shibin24666@gmail.com; ownerEmail defaults to any other user.
import "dotenv/config";
import mongoose from "mongoose";
import crypto from "crypto";
import User from "../db/models/User";
import ClientProfile from "../db/models/ClientProfile";
import ContractProfile from "../db/models/ContractProfile";
import Contract from "../db/models/Contract";
import Financial from "../db/models/Finance";
import { buildServiceAgreement } from "./seedContractData";

const RECEIVER_EMAIL = (process.argv[2] || "shibin24666@gmail.com").toLowerCase().trim();
const OWNER_EMAIL = process.argv[3]?.toLowerCase().trim();

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  await mongoose.connect(uri);

  const receiver = await User.findOne({ email: new RegExp(`^${RECEIVER_EMAIL.replace(/[.+]/g, "\\$&")}$`, "i") });

  const owner = OWNER_EMAIL
    ? await User.findOne({ email: new RegExp(`^${OWNER_EMAIL.replace(/[.+]/g, "\\$&")}$`, "i") })
    : await User.findOne({ _id: { $ne: receiver?._id }, clerkId: { $ne: receiver?.clerkId } });
  if (!owner) throw new Error("No sender (owner) user found");

  const ownerClient = await ClientProfile.findOneAndUpdate(
    { user: owner._id },
    { $setOnInsert: { user: owner._id, name: owner.name || "Sender" } },
    { upsert: true, new: true }
  );

  // Receiver's contractor profile. If the receiver has never logged in there is no User yet;
  // the contract still reaches them through partyB_Email, so reuse the owner's contractor profile.
  const contractor = await ContractProfile.findOneAndUpdate(
    { user: receiver ? receiver._id : owner._id },
    { $setOnInsert: { user: receiver ? receiver._id : owner._id, name: receiver?.name || RECEIVER_EMAIL } },
    { upsert: true, new: true }
  );

  const now = new Date();
  const day = 24 * 60 * 60 * 1000;
  // Same text, key points and payments the app's "Create contract" flow produces (see seedContractData.ts).
  const { contract: fields, finance } = buildServiceAgreement({
    owner: { name: owner.name || owner.email, email: owner.email },
    receiver: { name: receiver?.name || RECEIVER_EMAIL, email: RECEIVER_EMAIL },
    start: new Date(now.getTime() + 3 * day),
    end: new Date(now.getTime() + 45 * day),
  });

  const contract = await Contract.create({
    ...fields,
    ownerId: owner.clerkId,
    contractId: crypto.randomUUID(),
    progress: 0,
    client: ownerClient._id,
    contractor: contractor._id,
    contractStatus: "sent_for_review",
    partyB_Email: RECEIVER_EMAIL,
    ...(receiver ? { partyB_ClerkId: receiver.clerkId } : {}),
    currentTurn: "partyB",
    ownerAgreed: true, // sending a version counts as the sender's approval
    versionHistory: [
      // Version 1: the text as sent (see lib/contractVersions.ts for the history format).
      { revision: 1, updatedBy: owner.clerkId, updatedAt: now, contentSnapshot: fields.contractContent, action: "created" },
    ],
    lifecycle: [
      { type: "created", at: now, by: owner.clerkId, to: "draft" },
      { type: "send", at: now, by: owner.clerkId, from: "draft", to: "sent_for_review", note: `Sent to ${RECEIVER_EMAIL}` },
    ],
  });

  await Financial.create({
    ...finance,
    financialId: `FIN-${contract._id}`,
    contract: contract._id,
    client: ownerClient._id,
    contractor: contractor._id,
  });

  console.log("Created received contract:");
  console.log(`  _id:        ${contract._id}`);
  console.log(`  contractId: ${contract.contractId}`);
  console.log(`  from:       ${owner.name ?? owner.clerkId} (${owner.email ?? "no email"})`);
  console.log(`  to:         ${RECEIVER_EMAIL}${receiver ? ` (${receiver.clerkId})` : " (no User record yet)"}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
