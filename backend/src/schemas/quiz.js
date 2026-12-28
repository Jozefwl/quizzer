import { z } from 'zod';

export const QUESTION_TYPES = ['single', 'yesno', 'multiple', 'correct'];
const id = z.string().regex(/^[\w-]{1,40}$/);
const uniqueIds = (items) => new Set(items.map((item) => item.id)).size === items.length;

// A draft may be unfinished: empty texts and strange times are saved as they are.
// Only size and shape are checked here. What is missing for a game is in quizRules.js.
const draftQuestion = z.object({
  id,
  type: z.enum(QUESTION_TYPES),
  title: z.string().max(300),
  imageUrl: z.string().max(2000),
  options: z.array(z.object({ id, text: z.string().max(200) })).max(20).refine(uniqueIds),
  correctId: z.string().max(40).default(''),
  answerSeconds: z.number().min(0).max(100_000).nullable(),
  resultSeconds: z.number().min(0).max(100_000).nullable(),
});

const content = {
  title: z.string().max(150),
  description: z.string().max(1000),
  questions: z.array(draftQuestion).max(100).refine(uniqueIds),
};

export const saveSchema = z.object({ revision: z.number().int(), ...content });
export const createSchema = z.object({ title: z.string().max(150).default(''), templateUid: z.string().max(40).optional() });
export const duplicateSchema = z.object({ asTemplate: z.boolean().default(false) });
export const shareSchema = z.object({ share: z.boolean() });

// The JSON people write by hand: options are plain strings and most fields may be left out.
export const importSchema = z.object({
  title: z.string().max(150),
  description: z.string().max(1000).default(''),
  questions: z.array(z.object({
    type: z.enum(QUESTION_TYPES),
    title: z.string().max(300),
    imageUrl: z.string().max(2000).default(''),
    options: z.array(z.string().max(200)).max(20).default([]),
    correct: z.number().int().optional(), // which option is right, counted from 1
    answerSeconds: z.number().default(15),
    resultSeconds: z.number().default(8),
  })).max(100),
});
