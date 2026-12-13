import mongoose, { Schema, Document, Model } from "mongoose";
import { getGeminiEmbedding } from "@/lib/gemini";


// --- NEW: Interface for Version History Objects ---
// This defines the shape of a single edit snapshot.
// Each entry is one version of the contract text (see lib/contractVersions.ts): `contentSnapshot` is the
// whole document AFTER the change. Entries without `revision` are older ones that stored the text
// before an edit; normalizeVersions() reads both.
export interface IVersionSnapshot {
  revision?: number;
  updatedBy: string;
  updatedAt: Date;
  contentSnapshot: string;
  action: "created" | "proposed_edit" | "reverted" | "accepted" | "edited" | "renewed";
  message?: string;
}

export interface IContract extends Document {
  ownerId: string;
  contractId: string;
  contractTitle: string;
  companyName: string;
  companyLogoUrl?: string;
  bgImageUrl?: string;
  description?: string;
  startDate: Date;
  deadline: Date;
  progress: number;
  /** Linked profiles. Only the creator's side may be set; the other party is known by partyB_Email / partyB_ClerkId. */
  client?: mongoose.Types.ObjectId;
  contractor?: mongoose.Types.ObjectId;
  conversationId?: string;
  summary?: string;
  clauses: string[];
  keypoints: string[];
  contractType?: string;
  contractContent?: string;
  
  // --- UPDATED: Expanded Status Enum ---
  // Replaced the simple 3 statuses with a strict 6-step state machine
  contractStatus: "draft" | "sent_for_review" | "in_negotiation" | "locked" | "active" | "completed" | "terminated";
  
  embeddings: number[];
  createdAt: Date;
  updatedAt: Date;

  // --- NEW: Phase 2 Negotiation Fields ---
  partyB_Email?: string;         // The email of the person invited to negotiate
  partyB_ClerkId?: string;       // The authenticated Clerk ID of Party B (once they log in)
  versionHistory: IVersionSnapshot[]; // Array holding previous versions of the contract text
  currentTurn: "owner" | "partyB";    // Tracks whose turn it is to edit to prevent collisions

  // --- NEW: Phase 3 Signature Fields ---
  ownerSigned: boolean;
  partyBSigned: boolean;

  // --- NEW: Mutual Agreement Fields ---
  ownerAgreed: boolean;
  partyBAgreed: boolean;
  // --- NEW: Mutual Termination Fields ---
  ownerRequestedTermination: boolean;
  partyBRequestedTermination: boolean;
  // Who Party B was before a termination unlinked them, so the contract can be renewed with them.
  previousPartyB_Email?: string;
  previousPartyB_ClerkId?: string;
  terminatedAt?: Date;

  // --- Lifecycle (see lib/contractLifecycle.ts) ---
  /** Every status change: who, when, from what to what. */
  lifecycle: ILifecycleEntry[];
  /** Mutual completion, like mutual termination. */
  ownerRequestedCompletion: boolean;
  partyBRequestedCompletion: boolean;
  completedAt?: Date;
  /** Renewals: a renewal is a new contract linked to the one it renews. */
  renewedFrom?: mongoose.Types.ObjectId;
  renewedTo: mongoose.Types.ObjectId[];
}

export interface ILifecycleEntry {
  type: string;
  at: Date;
  by: string;
  from?: string;
  to?: string;
  note?: string;
  ref?: mongoose.Types.ObjectId;
}

const ContractSchema = new Schema<IContract>(
  {
    ownerId: { type: String, required: true },
    contractId: { type: String, required: true, unique: true },
    contractTitle: { type: String, required: true },
    companyName: { type: String, required: true },
    companyLogoUrl: { type: String },
    bgImageUrl: { type: String },
    description: { type: String },
    startDate: { type: Date, required: true },
    deadline: { type: Date, required: true },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    client: { type: Schema.Types.ObjectId, ref: "ClientProfile" },
    contractor: { type: Schema.Types.ObjectId, ref: "ContractProfile" },
    conversationId: { type: String },
    summary: { type: String },
    clauses: { type: [String], default: [] },
    keypoints: { type: [String], default: [] },
    contractType: { type: String },
    contractContent: { type: String },
    
    // --- UPDATED: State Machine Implementation ---
    // The default is now "draft". It moves through these steps sequentially.
    contractStatus: {
      type: String,
      enum: ["draft", "sent_for_review", "in_negotiation", "locked", "active", "completed", "terminated"],
      default: "draft",
    },
    
    embeddings: {
      type: [Number],
      default: [],
    },

    // --- NEW: Negotiation Data Storage ---
    
    // Captures the target email before Party B even creates an account.
    partyB_Email: { type: String, trim: true },
    
    // Acts as the security key. Party B can only access the document if their Clerk ID matches this.
    partyB_ClerkId: { type: String },
    
    // The ledger of changes. Prevents Party B from deleting data without Party A noticing.
    versionHistory: [
      {
        revision: { type: Number },
        updatedBy: { type: String },
        updatedAt: { type: Date, default: Date.now },
        contentSnapshot: { type: String },
        action: { type: String, enum: ["created", "proposed_edit", "reverted", "accepted", "edited", "renewed"] },
        message: { type: String, maxlength: 500 },
      }
    ],

    // The traffic light system. Only the person whose turn it is can see the "Edit" buttons.
    currentTurn: {
      type: String,
      enum: ["owner", "partyB"],
      default: "owner"
    },

    // --- NEW: Signature Tracking ---
    ownerSigned: { type: Boolean, default: false },
    partyBSigned: { type: Boolean, default: false },

    // --- NEW: Mutual Agreement Tracking ---
    ownerAgreed: { type: Boolean, default: false },
    partyBAgreed: { type: Boolean, default: false },
    // --- NEW: Mutual Termination Fields ---
    ownerRequestedTermination: { type: Boolean, default: false },
    partyBRequestedTermination: { type: Boolean, default: false },
    previousPartyB_Email: { type: String, trim: true },
    previousPartyB_ClerkId: { type: String },
    terminatedAt: { type: Date },

    lifecycle: [
      {
        _id: false,
        type: { type: String, required: true },
        at: { type: Date, default: Date.now },
        by: { type: String },
        from: { type: String },
        to: { type: String },
        note: { type: String, maxlength: 500 },
        ref: { type: Schema.Types.ObjectId, ref: "Contract" },
      },
    ],
    ownerRequestedCompletion: { type: Boolean, default: false },
    partyBRequestedCompletion: { type: Boolean, default: false },
    completedAt: { type: Date },
    renewedFrom: { type: Schema.Types.ObjectId, ref: "Contract" },
    renewedTo: { type: [{ type: Schema.Types.ObjectId, ref: "Contract" }], default: [] },
  },
  { timestamps: true }
);

/**
 * UTILITY: Generate Embedding Text
 */
const getEmbedText = (doc: any) => {
  return `
    Title: ${doc.contractTitle}
    Company: ${doc.companyName}
    Summary: ${doc.summary || ""}
    Keypoints: ${doc.keypoints?.join(", ") || ""}
    Content: ${doc.contractContent || ""}
  `.trim();
};

/**
 * PRE-SAVE HOOK (For .save() and .create())
 */
ContractSchema.pre("save", async function () {
  const needsUpdate =
    this.isModified("contractContent") ||
    this.isModified("summary") ||
    this.isModified("contractTitle") ||
    this.embeddings.length === 0;

  if (needsUpdate) {
    try {
      this.embeddings = await getGeminiEmbedding(getEmbedText(this));
    } catch (err) {
      console.error("Embedding generation failed on save:", err);
    }
  }
});

/**
 * PRE-UPDATE HOOK (For findOneAndUpdate)
 */
ContractSchema.pre("findOneAndUpdate", async function () {
  const update = this.getUpdate() as any;

  // Check if any text fields are being updated
  const textChanged = update.contractContent || update.summary || update.contractTitle;

  if (textChanged) {
    try {
      const newEmbeddings = await getGeminiEmbedding(getEmbedText(update));
      this.setUpdate({ ...update, embeddings: newEmbeddings });
    } catch (err) {
      console.error("Embedding generation failed on update:", err);
    }
  }
});

const Contract: Model<IContract> =
  mongoose.models.Contract || mongoose.model<IContract>("Contract", ContractSchema);

export default Contract;