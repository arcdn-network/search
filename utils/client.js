const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const { Logger } = require('telegram/extensions');

const createClient = (apiId, apiHash, session) => {
  if (!apiId || !apiHash || !session) {
    throw new Error(`Faltan variables para el cliente ${apiId}`);
  }
  return new TelegramClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 5,
    baseLogger: new Logger('error'),
  });
};

const { IS_DEV } = require('./config');
const suffix = IS_DEV ? 1 : 2;
const client = createClient(
  Number(process.env[`TELEGRAM_API_ID_${suffix}`]),
  process.env[`TELEGRAM_API_HASH_${suffix}`],
  process.env[`TELEGRAM_SESSION_${suffix}`],
);

module.exports = { client };
