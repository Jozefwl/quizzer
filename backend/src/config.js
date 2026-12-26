// All settings come from environment variables, so the same image runs anywhere.
// In Kubernetes MONGODB_URI and JWT_SECRET come from the secret "quizzer-secrets".

const MIN_SECRET_LENGTH = 32;

export function loadConfig(env) {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is missing');
  if (!env.JWT_SECRET || env.JWT_SECRET.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must have at least ${MIN_SECRET_LENGTH} characters`);
  }

  return {
    port: Number(env.PORT) || 5000,
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
    // Used in share links and social previews, never taken from request headers.
    publicUrl: (env.PUBLIC_URL || 'https://quizzer.waldhauser.sk').replace(/\/+$/, ''),
    registrationOpen: env.REGISTRATION_OPEN !== 'false',
    // How many proxies stand in front of us (traefik = 1). Needed to see real client IPs.
    trustProxy: Number(env.TRUST_PROXY ?? 1),
    // Only local development over plain http turns this off.
    secureCookies: env.SECURE_COOKIES !== 'false',
  };
}
