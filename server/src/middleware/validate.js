export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join('.') : source;
        return `${path}: ${issue.message}`;
      });
      return res.status(400).json({
        error: messages.join('; '),
        details: messages,
      });
    }

    req.validated = { ...(req.validated || {}), [source]: result.data };
    if (source === 'body') {
      req.body = result.data;
    }
    next();
  };
}
