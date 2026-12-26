import mongoose from 'mongoose';

// One document per issued refresh token. Tokens that replaced each other share a familyId,
// so a stolen and reused token can switch off the whole chain.
const refreshTokenSchema = new mongoose.Schema({
  userId: { type: mongoose.ObjectId, required: true, index: true },
  familyId: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  usedAt: { type: Date, default: null },
  // MongoDB deletes the document by itself after this moment.
  expiresAt: { type: Date, required: true, expires: 0 },
});

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
