import { Router } from 'express';
import { findSharedQuiz } from '../services/shareService.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text) => text.replace(/[&<>"']/g, (char) => ESCAPES[char]);

/**
 * WhatsApp, Facebook and others read only plain HTML, they do not run our React app.
 * They get title, text and picture here. A person is sent on to the real page at once.
 */
export function sharePageRoutes({ config }) {
  const router = Router();

  router.get('/:shareId', async (req, res) => {
    let quiz;
    try {
      quiz = await findSharedQuiz(req.params.shareId);
    } catch (error) {
      if (error.status !== 404) throw error;
      // The React page explains nicely that the link does not work any more.
      return res.status(404).send('<!doctype html><meta http-equiv="refresh" content="0; url=/shared/unknown"><title>Quizzer</title>');
    }

    const title = escapeHtml(quiz.title.trim() || 'Quizzer');
    const description = escapeHtml(quiz.description.trim() || `Live poll with ${quiz.questions.length} questions`);
    res.set('Cache-Control', 'no-cache').send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title} · Quizzer</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Quizzer">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${config.publicUrl}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:url" content="${config.publicUrl}/s/${quiz.shareId}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=/shared/${quiz.shareId}">
</head>
<body><a href="/shared/${quiz.shareId}">${title}</a></body>
</html>`);
  });

  return router;
}
