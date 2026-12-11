require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });

const { client1, client2 } = require('../utils/client');
const { GRUPO_ID, IS_DEV } = require('../utils/config');

async function register() {
  const client = IS_DEV ? client1 : client2;
  try {
    await client.connect();
    await client.sendMessage(GRUPO_ID, { message: '/register' });
    console.log('Telegram recibió /register.');
  } finally {
    await client.disconnect();
  }
}

register().catch((error) => {
  console.error('No se pudo completar el envío de /register:', error.message);
  process.exitCode = 1;
});
