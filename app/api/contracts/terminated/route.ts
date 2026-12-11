import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import Contract from "@/db/models/Contract";
import Financial from "@/db/models/Finance";

/**
 * DELETE /api/contracts/terminated
 * Deletes the owner's terminated contracts, except those in a renewal chain (renewed from or into
 * another contract): those are kept as records, like active and completed contracts.
 */
export async function DELETE() {
  try {
    await connectDB();
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const filter = {
      ownerId: clerkId,
      contractStatus: "terminated",
      $and: [
        { $or: [{ renewedFrom: { $exists: false } }, { renewedFrom: null }] },
        { $or: [{ renewedTo: { $exists: false } }, { renewedTo: { $size: 0 } }] },
      ],
    };
    const ids = (await Contract.find(filter).select("_id").lean()).map((c) => c._id);
    await Financial.deleteMany({ contract: { $in: ids } });
    const result = await Contract.deleteMany({ _id: { $in: ids } });
    const kept = await Contract.countDocuments({ ownerId: clerkId, contractStatus: "terminated" });

    return NextResponse.json({
      message: `Deleted ${result.deletedCount} terminated contracts${kept ? `; kept ${kept} that are part of a renewal` : ""}`,
      count: result.deletedCount,
      kept,
    });
  } catch (err) {
    console.error("Bulk Delete Error:", err);
    return NextResponse.json({ error: "Failed to delete contracts" }, { status: 500 });
  }
}
