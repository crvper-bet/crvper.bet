import { setApiSecurityHeaders, checkRateLimit } from './_security.js';

export default function handler(req, res) {
  setApiSecurityHeaders(res, '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (!checkRateLimit(req, res, 'server_time', { max: 120, windowMs: 60_000 })) return;

  res.status(200).json({
    serverTime: Date.now(),
    region: process.env.VERCEL_REGION || 'local'
  });
}
