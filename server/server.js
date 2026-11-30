require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  }
});

app.set('io', io);

app.use(helmet());
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use('/api/v1/kill', require('./routes/killRoutes'));
app.use('/api/v1/services', require('./routes/serviceCategoryRoutes'));

// Health Check Endpoint
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    version: 'v3.8.1 LOCK',
    dbState: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
  });
});

// Database Connection (Supports both MONGO_URI and MONGODB_URI)
const dbUri = process.env.MONGO_URI || process.env.MONGODB_URI || process.env.DATABASE_URI;

if (dbUri) {
  mongoose.connect(dbUri)
    .then(() => console.log('[MONGODB] Database Connected Successfully'))
    .catch((err) => console.error('[MONGODB] Connection Error:', err.message));
} else {
  console.warn('[WARNING] No MongoDB URI found in environment variables.');
}

const PORT = process.env.PORT || 10000;
server.listen(PORT, () => {
  console.log(`[SERVER] Running v3.8.1 LOCK on port ${PORT}`);
});
