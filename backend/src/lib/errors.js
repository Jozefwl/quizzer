/** An error the client is allowed to see. The code is translated in the frontend. */
export class HttpError extends Error {
  constructor(status, code, details) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = () => new HttpError(404, 'not_found');

/** MongoDB says a unique index was violated. */
export const isDuplicate = (error) => error?.code === 11000;

/** Express error handler: known errors keep their code, the rest is logged and hidden. */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.code, ...(error.details ? { details: error.details } : {}) });
  }
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'too_large' });
  if (error instanceof URIError) return res.status(400).json({ error: 'invalid_input' });
  console.error(error);
  res.status(500).json({ error: 'server_error' });
}
