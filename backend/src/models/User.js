import mongoose from 'mongoose';
import { newUid } from '../lib/ids.js';

const userSchema = new mongoose.Schema({
  uid: { type: String, default: newUid, unique: true },
  // Both are stored in lower case, so login does not care about letter case.
  username: { type: String, required: true, lowercase: true, trim: true, unique: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  passwordHash: { type: String, required: true },
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
