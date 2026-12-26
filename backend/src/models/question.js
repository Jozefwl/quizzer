import mongoose from 'mongoose';

const optionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  text: { type: String, default: '' },
}, { _id: false });

// Shared by Quiz (being edited) and Game (frozen copy).
export const questionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, enum: ['single', 'yesno', 'multiple'], required: true },
  title: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  options: [optionSchema],
  answerSeconds: { type: Number, default: 20 },
  resultSeconds: { type: Number, default: 8 },
}, { _id: false });
