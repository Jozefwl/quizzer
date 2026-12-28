import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  text: { type: String, default: '' },
}, { _id: false });

// Shared by Quiz (being edited) and Game (frozen copy).
export const questionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, enum: ['single', 'yesno', 'multiple', 'correct'], required: true },
  title: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  options: [optionSchema],
  // Id of the right option, only for the type "correct".
  correctId: { type: String, default: '' },
  answerSeconds: { type: Number, default: 15 },
  resultSeconds: { type: Number, default: 8 },
}, { _id: false });
