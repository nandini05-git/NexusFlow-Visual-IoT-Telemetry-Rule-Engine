/**
 * Centralized Environment & Production Configuration Helper
 * Validates required secrets/origins on startup in production and exposes
 * clean configuration accessors for CORS, WebSockets, JWT, and Demo Mode.
 */

const PLACEHOLDER_PATTERNS = [
  'change_me',
  'changeme',
  'your_jwt',
  'your_mongo',
  'your-frontend',
  'placeholder',
  '<username>',
  '<password>',
  '<cluster>',
  'nexusflow_jwt_secret_key_production_random_string',
];

const DEV_JWT_FALLBACK = 'nexusflow_dev_only_jwt_secret_not_for_production_use_2026';
const MIN_JWT_SECRET_LENGTH = 32;

const containsPlaceholder = (val = '') => {
  const lower = String(val).toLowerCase();
  return PLACEHOLDER_PATTERNS.some((pattern) => lower.includes(pattern));
};

export const isProduction = (env = process.env) => env.NODE_ENV === 'production';

export const isDemoMode = (env = process.env) => env.DEMO_MODE === 'true';

export const isRegistrationEnabled = (env = process.env) => env.REGISTRATION_ENABLED !== 'false';

export const getAllowedOrigins = (env = process.env) => {
  const raw = env.CLIENT_ORIGIN || '';
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => item.length > 0 && item !== '*');
};

export const isOriginAllowed = (origin, env = process.env) => {
  if (!origin) return true;
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins(env);

  if (allowed.length > 0) {
    return allowed.includes(cleanOrigin);
  }

  return !isProduction(env);
};

export const getJwtSecret = (env = process.env) => {
  if (env.JWT_SECRET && env.JWT_SECRET.trim().length > 0) {
    return env.JWT_SECRET.trim();
  }
  if (isProduction(env)) {
    throw new Error('FATAL: JWT_SECRET environment variable is required in production.');
  }
  return DEV_JWT_FALLBACK;
};

export const getMongoUri = (env = process.env) => {
  const uri = env.MONGODB_URI || env.MONGO_URI;
  if (uri && uri.trim().length > 0) {
    return uri.trim();
  }
  if (isProduction(env)) {
    throw new Error(
      'FATAL: MONGO_URI (or MONGODB_URI) environment variable is required in production.'
    );
  }
  return 'mongodb://127.0.0.1:27017/nexusflow';
};

export const getDemoLimits = (env = process.env) => {
  const allowedHostsRaw = env.WEBHOOK_ALLOWED_HOSTS || '';
  const webhookAllowedHosts = allowedHostsRaw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  return {
    demoMode: isDemoMode(env),
    registrationEnabled: isRegistrationEnabled(env),
    maxGraphsPerUser: parseInt(env.DEMO_MAX_GRAPHS_PER_USER, 10) || 5,
    maxWebhookTargetsPerGraph: parseInt(env.DEMO_MAX_WEBHOOK_TARGETS, 10) || 2,
    webhookAllowedHosts,
  };
};

/**
 * Validates critical environment variables on startup.
 * Fails fast in NODE_ENV=production (or when strict=true) if secrets or origins
 * are missing, too short, or still contain template placeholders.
 */
export const validateEnv = (env = process.env, { strict = false } = {}) => {
  const shouldEnforce = strict || isProduction(env);
  if (!shouldEnforce) {
    return { valid: true, errors: [] };
  }

  const errors = [];

  // 1. JWT_SECRET check
  const jwtSecret = (env.JWT_SECRET || '').trim();
  if (!jwtSecret) {
    errors.push('JWT_SECRET is missing.');
  } else if (jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    errors.push(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`);
  } else if (containsPlaceholder(jwtSecret)) {
    errors.push('JWT_SECRET still contains a template placeholder value.');
  }

  // 2. MONGO_URI / MONGODB_URI check
  const mongoUri = (env.MONGODB_URI || env.MONGO_URI || '').trim();
  if (!mongoUri) {
    errors.push('MONGO_URI (or MONGODB_URI) is missing.');
  } else if (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://')) {
    errors.push('MONGO_URI must start with "mongodb://" or "mongodb+srv://".');
  } else if (containsPlaceholder(mongoUri)) {
    errors.push('MONGO_URI still contains a template placeholder value.');
  }

  // 3. CLIENT_ORIGIN check (no wildcard in production)
  const rawOrigin = (env.CLIENT_ORIGIN || '').trim();
  if (!rawOrigin) {
    errors.push('CLIENT_ORIGIN is missing (must specify exact frontend origin URL(s)).');
  } else if (rawOrigin === '*' || rawOrigin.split(',').some((o) => o.trim() === '*')) {
    errors.push('CLIENT_ORIGIN cannot be wildcard "*" in production.');
  } else if (containsPlaceholder(rawOrigin)) {
    errors.push('CLIENT_ORIGIN still contains a template placeholder value.');
  } else {
    const origins = getAllowedOrigins(env);
    const invalid = origins.filter((o) => !o.startsWith('http://') && !o.startsWith('https://'));
    if (origins.length === 0 || invalid.length > 0) {
      errors.push('CLIENT_ORIGIN must contain valid http:// or https:// origin URL(s).');
    }
  }

  if (errors.length > 0) {
    const err = new Error(
      `Startup Configuration Validation Failed (NODE_ENV=production):\n  - ${errors.join('\n  - ')}`
    );
    err.validationErrors = errors;
    throw err;
  }

  return { valid: true, errors: [] };
};
