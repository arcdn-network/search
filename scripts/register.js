require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });

const { client } = require('../utils/client');
const BOT_USERNAME = 'Atheneas_Data_Bot';

async function register() {
  try {
    await client.connect();
    const bot = await client.getEntity(BOT_USERNAME);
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
    const invitesRegistration = /registra tu cuenta[^\r\n]*\/register\b/i.test(welcome.message || '');
    if (welcome.replyMarkup && !invitesRegistration) {
      throw new Error('El bot mostró opciones. Revisa el chat antes de enviar /register.');
    }
    await client.sendMessage(bot, { message: '/register' });
    console.log(`Telegram aceptó /start y /register para @${BOT_USERNAME}.`);
  } finally {
    await client.disconnect();
  }
}

register().catch((error) => {
  console.error('No se pudo completar el envío de /register:', error.message);
  process.exitCode = 1;
});
