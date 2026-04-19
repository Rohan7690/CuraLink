import mongoose, { Schema, Document } from 'mongoose';

export interface IUserContext extends Document {
  userId: string;
  name?: string;
  knownConditions?: string[];
  location?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UserContextSchema: Schema = new Schema({
  userId: { type: String, required: true, unique: true },
  name: { type: String },
  knownConditions: { type: [String], default: [] },
  location: { type: String },
}, { timestamps: true });

export default mongoose.model<IUserContext>('UserContext', UserContextSchema);
