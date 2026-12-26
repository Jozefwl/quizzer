import mongoose from 'mongoose';
import { newJoinCode, newUid } from '../lib/ids.js';
import { questionSchema } from './question.js';

const gameSchema = new mongoose.Schema({
  uid: { type: String, default: newUid, unique: true },
  quizId: { type: mongoose.ObjectId, required: true },
  ownerId: { type: mongoose.ObjectId, required: true, index: true },
  joinCode: { type: String, default: newJoinCode, unique: true },
  title: { type: String, default: '' },
  // Copy from the moment of start: editing the quiz must not change a running game.
  questions: [questionSchema],
  // False means nobody can join or vote any more.
  quizRunning: { type: Boolean, default: true, index: true },
  phase: { type: String, enum: ['lobby', 'question', 'result', 'finished'], default: 'lobby' },
  currentIndex: { type: Number, default: -1 },
  phaseEndsAt: { type: Date, default: null },
  startedAt: { type: Date, default: Date.now },
  endedAt: { type: Date, default: null },
});

gameSchema.index({ quizId: 1, startedAt: -1 });
// The database itself guarantees one running game per quiz, even for two clicks at once.
gameSchema.index({ quizId: 1 }, { unique: true, name: 'one_running_game', partialFilterExpression: { quizRunning: true } });

export const Game = mongoose.model('Game', gameSchema);
