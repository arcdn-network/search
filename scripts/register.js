require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });

const { client1, client2 } = require('../utils/client');
const { IS_DEV } = require('../utils/config');

async function register() {
  const client = IS_DEV ? client1 : client2;
  try {
    await client.connect();
    const bot = await client.getEntity('Atheneas_Data_Bot');
    if (!bot.bot) throw new Error('El destinatario no es un bot de Telegram.');

    const start = await client.sendMessage(bot, { message: '/start' });
    let welcome;
    for (let attempt = 0; attempt < 15 && !welcome; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const messages = await client.getMessages(bot, { minId: start.id, limit: 20 });
      welcome = messages.find((message) => !message.out && message.id > start.id);
    }

    if (!welcome) throw new Error('El bot no respondió a /start en 30 segundos.');
    console.log('Respuesta del bot:', welcome.message || '(sin texto)');
    if (welcome.replyMarkup) {
      throw new Error('El bot mostró opciones. Revisa el chat antes de enviar /register.');
    }
    await client.sendMessage(bot, { message: '/register' });
    console.log('Telegram aceptó /start y /register para @Atheneas_Data_Bot.');
  } finally {
    await client.disconnect();
  }
}

register().catch((error) => {
  console.error('No se pudo completar el envío de /register:', error.message);
  process.exitCode = 1;
});
