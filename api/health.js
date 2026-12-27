import { setApiSecurityHeaders, checkRateLimit, getServiceSupabase } from './_security.js';

export default async function handler(req, res) {
  setApiSecurityHeaders(res);
  if (!checkRateLimit(req, res, 'health', { max: 120, windowMs: 60_000 })) return;

  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const hasAdminEnv = Boolean(process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD);

  let dbOk = false;
  try {
    const sb = getServiceSupabase();
    if (sb) {
      const { error } = await sb.from('admin_settings').select('id').eq('id', 1).maybeSingle();
      dbOk = !error;
    }
  } catch {
    dbOk = false;
  }

  res.status(200).json({
    ok: true,
    service: 'crvper-api',
    region: process.env.VERCEL_REGION || 'local',
    serverTime: Date.now(),
    securityStatus: {
      adminServerAuthConfigured: hasAdminEnv,
      serviceRoleConfigured: hasServiceRole,
      databaseReachable: dbOk
    }
  });
}
