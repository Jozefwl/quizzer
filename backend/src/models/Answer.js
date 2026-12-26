import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema({
  gameId: { type: mongoose.ObjectId, required: true },
  questionId: { type: String, required: true },
  playerId: { type: mongoose.ObjectId, required: true },
  optionIds: { type: [String], required: true },
  // How many times the player changed their mind.
  changes: { type: Number, default: 0 },
}, { timestamps: true });

// One answer per player and question, whatever the network does.
answerSchema.index({ gameId: 1, questionId: 1, playerId: 1 }, { unique: true });

export const Answer = mongoose.model('Answer', answerSchema);
