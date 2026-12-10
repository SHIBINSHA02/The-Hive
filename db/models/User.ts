// db/models/User.ts
import mongoose, { Schema, Document, Model } from "mongoose";

// 1. Define the interface representing a document in MongoDB
export interface IUser extends Document {
  clerkId: string;
  email?: string;
  name?: string;
  lastSeen?: Date;
  // Display preferences set on the Settings page (see lib/preferencesShared.ts for allowed values).
  preferences?: {
    currency?: string; // ISO code amounts are converted to for display
    locale?: string; // BCP 47 locale for number and date formatting
  };
}

// 2. Create the Schema corresponding to the document interface
const UserSchema = new Schema<IUser>({
  clerkId: { type: String, required: true, unique: true },
  email: String,
  name: String,
  lastSeen: Date,
  preferences: {
    currency: String,
    locale: String,
  },
});

// 3. Export the model with the IUser type
// This tells TypeScript that "User" follows the IUser interface
const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

export default User;