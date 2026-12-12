export function getFeatureFlags() {
  function parseFlag(val: unknown, def = true) {
    if (typeof val === 'string') {
      const v = val.toLowerCase()
      if (v === 'true' || v === '1') return true
      if (v === 'false' || v === '0') return false
    }
    return def
  }

  const flags = {
    email: parseFlag(process.env.IS_EMAIL_ENABLED, true),
    whatsapp: parseFlag(process.env.IS_WHATSAPP_ENABLED, true),
    instagram: parseFlag(process.env.IS_INSTAGRAM_ENABLED, true),
    sms: parseFlag(process.env.IS_SMS_ENABLED, true),
  }

  return flags
}
