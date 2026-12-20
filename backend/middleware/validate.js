import { AppError } from './errorHandler.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`);
      return next(new AppError(details[0] || 'Invalid request payload', 400, details));
    }
    req.validated = result.data;
    next();
  };
}
