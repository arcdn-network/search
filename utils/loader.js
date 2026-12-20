const { telegramOsiptel } = require('../commands/osiptel');

const loadCommands = (app, client) => {
  let running = false;
  let waiting;
  const queued = (handler) => async (req, res) => {
    if (waiting) {
      return res.set('Retry-After', '10').status(429).json({ success: false, code: 'QUEUE_FULL' });
    }
    if (running) {
      const admitted = await new Promise((resolve) => {
        const onClose = () => {
          waiting = undefined;
          resolve(false);
        };
        waiting = () => {
          res.off('close', onClose);
          resolve(true);
        };
        res.once('close', onClose);
      });
      if (!admitted) return;
    } else {
      running = true;
    }
    try {
      if (!res.destroyed) await handler(req, res);
    } finally {
      if (waiting) {
        const next = waiting;
        waiting = undefined;
        next();
      } else {
        running = false;
      }
    }
  };
  telegramOsiptel(app, client, queued);
};

module.exports = { loadCommands };
