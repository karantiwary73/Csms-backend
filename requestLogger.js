/**
 * Request logging middleware
 * Logs incoming requests for debugging and monitoring
 */

const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  
  // Log request details
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`, {
    method: req.method,
    url: req.url,
    userAgent: req.get('User-Agent'),
    ip: req.ip || req.connection.remoteAddress,
    body: req.method === 'POST' || req.method === 'PUT' ? 
      JSON.stringify(req.body).substring(0, 200) : undefined
  });

  // Override res.end to log response time
  const originalEnd = res.end;
  res.end = function(...args) {
    const duration = Date.now() - startTime;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - ${res.statusCode} (${duration}ms)`);
    originalEnd.apply(this, args);
  };

  next();
};

module.exports = requestLogger;