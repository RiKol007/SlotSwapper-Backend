require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const eventRoutes = require('./routes/events');
const swapRoutes = require('./routes/swaps');

const app = express();

const defaultOrigins = [
  'https://slot-swapper-frontend-eta.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173'
];
const allowedOrigins = (process.env.CLIENT_ORIGIN || process.env.FRONTEND_URL || defaultOrigins.join(','))
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

if (process.env.NODE_ENV === 'production') {
  const weakSecrets = new Set(['mystrongsecret', 'secret', 'changeme', 'password']);
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || weakSecrets.has(process.env.JWT_SECRET)) {
    throw new Error('JWT_SECRET must be set to a strong production secret of at least 32 characters');
  }
}

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json());

const MONGO_URI = process.env.MONGO_URI;

// Reuse the DB connection between serverless requests
let cached = global._mongoose;
if (!cached) cached = global._mongoose = { conn: null, promise: null };

async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!MONGO_URI) throw new Error('MONGO_URI is not configured');
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGO_URI, { bufferCommands: false });
  }
  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }
  return cached.conn;
}

// Connect to the DB before any route runs
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Mongo connect error', err);
    res.status(500).json({ message: 'Database connection failed' });
  }
});

// routes
app.get('/', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api', swapRoutes); // swappable-slots, swap-request, swap-response

// Local development only. Vercel uses the exported app.
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log('Server running on', PORT));
}

module.exports = app;
