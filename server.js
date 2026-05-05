import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import serviceRoutes from './routes/services.js';
import User from './models/User.js';
import Service from './models/Service.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || 'http://localhost:3000', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

// Make io accessible in routes via app
app.set('io', io);

// Middleware
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json());

// Routes (queue & staff imported after io is set)
app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);

// Dynamically import routes that use io
import('./routes/queue.js').then(m => app.use('/api/queue', m.default));
import('./routes/staff.js').then(m => app.use('/api/staff', m.default));
import('./routes/admin.js').then(m => app.use('/api/admin', m.default));
import('./routes/requests.js').then(m => app.use('/api/requests', m.default));

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/queueless';

const seedDatabase = async () => {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    await User.create([
      { name: 'Admin User', email: 'admin@test.com', password: 'password', role: 'admin', phone: '1122334455' },
      { name: 'Jane Smith', email: 'staff@test.com', password: 'password', role: 'staff', phone: '0987654321' },
      { name: 'John Doe', email: 'user@test.com', password: 'password', role: 'user', phone: '1234567890' },
      { name: 'Priya Kumar', email: 'priya@test.com', password: 'password', role: 'user', phone: '9876543210' },
      { name: 'Rahul Singh', email: 'rahul@test.com', password: 'password', role: 'user', phone: '8765432109' },
    ]);
    console.log('🌱 Seeded users');
  }
  const serviceCount = await Service.countDocuments();
  if (serviceCount === 0) {
    await Service.create([
      { name: 'Doctor Consultation', counters: 3, avgTime: 15, active: false },
      { name: 'Certificate Issuance', counters: 2, avgTime: 10, active: false },
      { name: 'Lab Tests', counters: 2, avgTime: 8, active: false },
      { name: 'Pharmacy', counters: 4, avgTime: 5, active: false }
    ]);
    console.log('🌱 Seeded services');
  }
};

mongoose.connect(MONGODB_URI)
  .then(async () => {
    console.log('✅ Connected to Local MongoDB successfully!');
    await seedDatabase();
  })
  .catch(err => console.error('❌ MongoDB error:', err.message));

// ─── Socket.IO Events ────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`⚡ Connected: ${socket.id}`);

  socket.on('join-service-room', (serviceId) => {
    socket.join(`service-${serviceId}`);
  });

  socket.on('join-admin-room', () => {
    socket.join('admin-room');
  });

  // Frontend triggers this after actions to broadcast to all clients
  socket.on('broadcast-queue-update', ({ serviceId }) => {
    io.to(`service-${serviceId}`).emit('queue-update', { serviceId });
    io.to('admin-room').emit('queue-update', { serviceId });
  });

  socket.on('new-token', ({ serviceId }) => {
    io.to(`service-${serviceId}`).emit('queue-update', { serviceId });
    io.to('admin-room').emit('queue-update', { serviceId });
  });

  socket.on('disconnect', () => {
    console.log(`🔴 Disconnected: ${socket.id}`);
  });
});

export { io };

app.get('/', (req, res) => res.send('QueueLess API is running! 🚀'));

const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use.`);
    console.error(`✅ The backend is already running! No need to start it again.`);
    console.error(`   If you want to restart, kill the existing process first:\n`);
    console.error(`   netstat -ano | findstr :${PORT}   (get the PID)`);
    console.error(`   taskkill /PID <PID> /F            (kill it)\n`);
    process.exit(0);
  } else {
    throw err;
  }
});
