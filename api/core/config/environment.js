const path = require('node:path');

function splitCsv(value, transform) {
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => (transform ? transform(entry) : entry));
}

function parseUserApiTokens(value) {
  const tokens = {};

  for (const entry of splitCsv(value)) {
    const separatorIndex = entry.indexOf(':');
    if (separatorIndex <= 0 || separatorIndex === entry.length - 1) {
      throw new Error(`Invalid USER_API_TOKENS entry "${entry}". Expected userId:token.`);
    }

    const userId = entry.slice(0, separatorIndex).trim();
    const token = entry.slice(separatorIndex + 1).trim();

    if (!userId || !token) {
      throw new Error(`Invalid USER_API_TOKENS entry "${entry}". Expected userId:token.`);
    }

    tokens[token] = userId;
  }

  return tokens;
}

function toOrigin(value) {
  try {
    return new URL(value).origin;
  } catch (_error) {
    return null;
  }
}

function buildAllowedOrigins({ parsed, telegramMiniAppUrl }) {
  const origins = new Set(
    splitCsv(parsed.CORS_ALLOWED_ORIGINS, (entry) => {
      if (entry.includes('*')) {
        return entry.replace(/\/+$/, '');
      }

      return toOrigin(entry) || entry.replace(/\/+$/, '');
    })
  );

  [parsed.APP_BASE_URL, parsed.FRONTEND_URL, telegramMiniAppUrl].forEach((url) => {
    const origin = toOrigin(url);
    if (origin) {
      origins.add(origin);
    }
  });

  return [...origins];
}

function parseTelegramUserIds(value) {
  return new Set(
    splitCsv(value, (entry) => {
      const id = Number(entry);
      if (!Number.isFinite(id) || id <= 0) {
        throw new Error(`Invalid Telegram user ID: ${entry}. Expected positive integer.`);
      }
      return String(id);
    })
  );
}

function deriveEnvironmentConfig(parsed, { resolvePath = path.resolve } = {}) {
  const telegramMiniAppUrl = parsed.TELEGRAM_MINI_APP_URL || parsed.MINI_APP_URL || parsed.FRONTEND_URL;
  const botApiHmacSecret = parsed.BOT_API_HMAC_SECRET || parsed.API_HMAC_SECRET;

  return {
    SQLITE_DATABASE_PATH: resolvePath(parsed.SQLITE_DATABASE_PATH),
    JOB_WAIT_MS: parsed.JOB_WAIT_MS ?? parsed.WEBHOOK_QUEUE_WAIT_MS ?? 30000,
    WEBHOOK_QUEUE_WAIT_MS: parsed.JOB_WAIT_MS ?? parsed.WEBHOOK_QUEUE_WAIT_MS ?? 30000,
    TELEGRAM_MINI_APP_URL: telegramMiniAppUrl,
    CORS_ALLOWED_ORIGINS: buildAllowedOrigins({ parsed, telegramMiniAppUrl }),
    ADMIN_AUTH_ENABLED: Boolean(parsed.ADMIN_API_TOKEN),
    BOT_API_HMAC_SECRET: botApiHmacSecret,
    BOT_API_HMAC_ENABLED: Boolean(botApiHmacSecret),
    BOT_API_HMAC_REQUIRED: parsed.BOT_API_HMAC_REQUIRED,
    BOT_API_HMAC_REPLAY_STORE: parsed.BOT_API_HMAC_REPLAY_STORE || (parsed.NODE_ENV === 'production' ? 'redis' : 'memory'),
    JWT_AUTH_ENABLED: Boolean(parsed.JWT_SECRET),
    DEFAULT_ADMIN_ACTOR_ID: parsed.ADMIN_API_ACTOR_ID || parsed.SEED_ADMIN_ACTOR_ID || 'system-admin',
    USER_API_TOKEN_MAP: parseUserApiTokens(parsed.USER_API_TOKENS),
    OWNER_TELEGRAM_USER_IDS: parseTelegramUserIds(parsed.TRANSFERLY_OWNER_TELEGRAM_USER_IDS),
    ADMIN_TELEGRAM_USER_IDS: parseTelegramUserIds(parsed.TRANSFERLY_ADMIN_TELEGRAM_USER_IDS),
    ENABLED_SERVICE_FEATURE_FLAGS: new Set(splitCsv(parsed.SERVICE_FEATURE_FLAGS)),
    ENABLED_PAYMENT_PROVIDERS: new Set(splitCsv(parsed.PAYMENT_PROVIDER_FEATURE_FLAGS, (entry) => entry.toLowerCase())),
    HIGH_RISK_COUNTRIES: splitCsv(parsed.HIGH_RISK_COUNTRIES, (entry) => entry.toUpperCase()),
    HIGH_RISK_CURRENCIES: splitCsv(parsed.HIGH_RISK_CURRENCIES, (entry) => entry.toUpperCase()),
    SUSPICIOUS_INVOICE_KEYWORDS: splitCsv(parsed.SUSPICIOUS_INVOICE_KEYWORDS, (entry) => entry.toLowerCase())
  };
}

module.exports = {
  buildAllowedOrigins,
  deriveEnvironmentConfig,
  parseTelegramUserIds,
  parseUserApiTokens,
  splitCsv,
  toOrigin
};