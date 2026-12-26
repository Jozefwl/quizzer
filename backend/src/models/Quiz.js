import mongoose from 'mongoose';
import { newUid } from '../lib/ids.js';
import { questionSchema } from './question.js';

const quizSchema = new mongoose.Schema({
  uid: { type: String, default: newUid, unique: true },
  ownerId: { type: mongoose.ObjectId, required: true, index: true },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  questions: [questionSchema],
  isTemplate: { type: Boolean, default: false },
  share: { type: Boolean, default: false },
  shareId: { type: String },
  // Grows with every save. An editor with an old number is told about the newer version.
  revision: { type: Number, default: 1 },
}, { timestamps: true });

quizSchema.index({ shareId: 1 }, { unique: true, partialFilterExpression: { shareId: { $type: 'string' } } });

export const Quiz = mongoose.model('Quiz', quizSchema);
