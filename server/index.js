const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { db } = require('./db');
const { sweep } = require('./smart');

const app = express();
app.set('trust proxy', 1);
app.use(cors(process.env.CORS_ORIGIN ? { origin: process.env.CORS_ORIGIN.split(',') } : undefined));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
app.use('/api', require('./routes/auth'));
app.use('/api', require('./routes/booking'));
app.use('/api', require('./routes/iot'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Serve the built website (npm run build) from the same server.
const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
if (require.main === module) {
  setInterval(sweep, 10_000).unref();
  app.listen(PORT, () => console.log(`Room scheduler running on http://localhost:${PORT}`));
}
module.exports = app;
