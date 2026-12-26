import mongoose from 'mongoose';
import { newUid } from '../lib/ids.js';

const playerSchema = new mongoose.Schema({
  uid: { type: String, default: newUid, unique: true },
  gameId: { type: mongoose.ObjectId, required: true },
  name: { type: String, required: true },
  // Lower-case name, so "Jana" and "jana" in one game get different labels.
  nameKey: { type: String, required: true },
  joinedAt: { type: Date, default: Date.now },
});

playerSchema.index({ gameId: 1, nameKey: 1 }, { unique: true });

export const Player = mongoose.model('Player', playerSchema);
