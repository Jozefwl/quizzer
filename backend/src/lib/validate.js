import { HttpError } from './errors.js';

/** Check input against a Zod schema. The error names the wrong fields, never their values. */
export function validate(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
  throw new HttpError(400, 'invalid_input', { fields });
}
