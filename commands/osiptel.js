const { NewMessage } = require('telegram/events');
const { GRUPO_ID } = require('../utils/config');
const CMDS_VALIDOS = ['telp', 'serum', 'op', 'claro', 'movistar', 'bitel'];
const restringirHorario = true;

const telegramOsiptel = (app, client, queued) => {
  app.get('/osiptel/:cmd/:telefono', queued(async (req, res) => {
    try {
      if (restringirHorario && !estaEnHorarioPermitido()) {
        return res.status(403).json({
          success: false,
          code: 'OUTSIDE_HOURS',
          error: 'Servicio disponible de 8am a 10pm',
        });
      }

      const { cmd, telefono } = req.params;
      const requestId = req.get('x-request-id');
      const email = req.get('x-audit-email');
      const reseller = req.get('x-audit-reseller');

      if (!CMDS_VALIDOS.includes(cmd)) {
        return res.status(400).json({
          success: false,
          error: `Comando inválido. Usa: ${CMDS_VALIDOS.join(', ')}`,
        });
      }

      if (!/^9\d{8}$/.test(telefono)) {
        return res.status(400).json({
          success: false,
          error: 'Teléfono inválido. Debe tener 9 dígitos y empezar con 9',
        });
      }

      const validEmail = typeof email === 'string' && /^[^\s@]+@[^\s@]+$/.test(email) && email.length <= 254;
      const validReference = /^[a-f0-9-]{36}$/i.test(requestId ?? '');
      if (validEmail || validReference || reseller) {
        const supplier = /^[a-z0-9 _-]{1,40}$/i.test(reseller ?? '') ? reseller : 'DESCONOCIDO';
        const escapedEmail = validEmail ? email.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
        const reference = validEmail
          ? `Consulta realizada por <code>${escapedEmail}</code>\n`
          : validReference ? `Consulta ${requestId}\n` : '';
        await client.sendMessage(GRUPO_ID, { message: `${reference}Cliente de ${supplier}`, parseMode: 'html' });
      }
      if (res.destroyed) return;

      const texto = await prepararYEnviar(client, cmd, telefono);
      const confirmedNotFound = sinResultados(texto);
      const titular = confirmedNotFound ? null : parsearRespuesta(texto);

      res.json({ success: true, telefono, titular, confirmedNotFound });
    } catch (error) {
      if (res.destroyed) return;
      const timeout = error.code === 'PROVIDER_TIMEOUT';
      res.status(timeout ? 504 : 502).json({ success: false, code: timeout ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE' });
    }
  }));
};

const prepararYEnviar = async (client, cmd, telefono) => {
  const idPromise = Promise.resolve().then(() => client.sendMessage(GRUPO_ID, {
    message: `/${cmd} ${telefono}`,
  })).then((sent) => sent.id);
  const [, respuesta] = await Promise.allSettled([idPromise, esperarRespuesta(client, idPromise)]);
  if (respuesta.status === 'rejected') throw respuesta.reason;
  return respuesta.value;
};

const esperarRespuesta = (client, idPromise, timeout = 25000, ventana = 3000) => {
  return new Promise((resolve, reject) => {
    const respuestas = [];
    let ventanaTimer = null;
    let mensajeEnviadoId = null;

    const timer = setTimeout(() => {
      clearTimeout(ventanaTimer);
      client.removeEventHandler(handler);
      reject(Object.assign(new Error('Telegram no respondió a tiempo'), { code: 'PROVIDER_TIMEOUT' }));
    }, timeout);

    const resolverConMejor = () => {
      clearTimeout(timer);
      client.removeEventHandler(handler);
      const mejor = respuestas.sort((a, b) => b.fecha - a.fecha)[0];
      resolve(mejor.texto);
    };

    const handler = async (event) => {
      const msg = event.message;

      if (!mensajeEnviadoId) return;
      if (msg.id === mensajeEnviadoId) return;
      if (msg.replyTo?.replyToMsgId !== mensajeEnviadoId) return;

      const msgText = msg.text || msg.message || '';

      const esRespuestaFinal =
        msgText.includes('OSIPTEL') ||
        msgText.includes('CLARO') ||
        msgText.includes('ENTEL') ||
        msgText.includes('BITEL') ||
        msgText.includes('MOVISTAR') ||
        msgText.includes('TITULAR') ||
        sinResultados(msgText);

      if (!esRespuestaFinal) return;

      respuestas.push({ texto: msgText, fecha: new Date() });

      clearTimeout(ventanaTimer);
      ventanaTimer = setTimeout(resolverConMejor, ventana);
    };

    client.addEventHandler(handler, new NewMessage({ chats: [GRUPO_ID] }));
    idPromise.then((id) => {
      mensajeEnviadoId = id;
    }, (error) => {
      clearTimeout(timer);
      client.removeEventHandler(handler);
      reject(error);
    });
  });
};

const toTitleCase = (str) => str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

const sinResultados = (texto) => {
  const normalizado = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return /sin resultados|no se hallaron|no se encontro informacion/.test(normalizado);
};

const parsearRespuesta = (texto) => {
  if (!texto || typeof texto !== 'string') return null;

  const limpio = texto.replace(/\*\*|`/g, '');
  const linea = limpio.split('\n').find((l) => l.toUpperCase().includes('TITULAR'));

  if (!linea) return null;

  let titular = linea.split(/➣|➾|:/)[1]?.trim();
  if (!titular) return null;

  titular = limpiarNombre(titular);

  return toTitleCase(titular);
};

const limpiarNombre = (nombre) => {
  if (!nombre) return null;

  const partes = nombre.trim().split(/\s+/);
  if (partes.length >= 4) return [partes[0], ...partes.slice(2)].join(' ');
  return nombre;
};

const estaEnHorarioPermitido = () => {
  const hora = Number(new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima', hour: 'numeric', hourCycle: 'h23',
  }).format(new Date()));
  return hora >= 8 && hora < 22;
};

module.exports = { telegramOsiptel };
