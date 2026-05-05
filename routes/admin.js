import express from 'express';
import Token from '../models/Token.js';
import Service from '../models/Service.js';
import User from '../models/User.js';

const router = express.Router();

router.get('/analytics', async (req, res) => {
  try {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const services = await Service.find();

    const tokens = await Token.find({ createdAt: { $gte: startOfDay } });
    const completed = tokens.filter(t => t.status === 'completed');
    const waiting = tokens.filter(t => t.status === 'waiting');
    const serving = tokens.filter(t => t.status === 'serving');

    // Avg wait time for completed tokens
    const waitTimes = completed
      .filter(t => t.servedAt && t.joinedAt)
      .map(t => (new Date(t.servedAt) - new Date(t.joinedAt)) / 60000);
    const avgWaitTime = waitTimes.length ? (waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length).toFixed(1) : 0;

    // Hourly distribution
    const hourlyMap = {};
    tokens.forEach(t => {
      const hour = new Date(t.createdAt).getHours();
      const label = hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`;
      hourlyMap[label] = (hourlyMap[label] || 0) + 1;
    });
    const hourlyData = Object.entries(hourlyMap).map(([hour, count]) => ({ hour, tokens: count }));

    // Service breakdown
    const serviceData = await Promise.all(services.map(async (s) => {
      const count = await Token.countDocuments({ serviceId: s._id, createdAt: { $gte: startOfDay } });
      return { name: s.name, tokens: count };
    }));

    // Feedback stats
    const feedbackTokens = await Token.find({ feedback: { $ne: null } });
    const avgRating = feedbackTokens.length
      ? (feedbackTokens.reduce((a, b) => a + b.feedback, 0) / feedbackTokens.length).toFixed(1)
      : 0;

    const activeQueues = services.filter(s => s.active).length;
    const completionRate = tokens.length ? ((completed.length / tokens.length) * 100).toFixed(1) : 0;

    // Peak hour calculation
    const peakEntry = hourlyData.sort((a, b) => b.tokens - a.tokens)[0];

    res.json({
      totalTokensToday: tokens.length,
      completedToday: completed.length,
      waitingNow: waiting.length,
      servingNow: serving.length,
      avgWaitTime,
      activeQueues,
      completionRate,
      avgRating,
      peakHour: peakEntry ? peakEntry.hour : 'N/A',
      hourlyData,
      serviceData
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/staff', async (req, res) => {
  try {
    const staff = await User.find({ role: 'staff' });
    res.json(staff.map(u => ({ ...u._doc, id: u._id.toString() })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/feedback', async (req, res) => {
  try {
    const feedbacks = await Token.find({ feedback: { $ne: null } })
      .populate('serviceId', 'name')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(feedbacks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/history', async (req, res) => {
  try {
    const { date, serviceId, status } = req.query;
    const filter = {};
    if (serviceId) filter.serviceId = serviceId;
    if (status) filter.status = status;
    if (date) {
      const d = new Date(date); d.setHours(0,0,0,0);
      const end = new Date(date); end.setHours(23,59,59,999);
      filter.createdAt = { $gte: d, $lte: end };
    }
    const tokens = await Token.find(filter)
      .populate('serviceId', 'name')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(200);
    const result = tokens.map(t => ({
      ...t._doc, id: t._id.toString(),
      service: t.serviceId,
      user: t.userId,
      waitMinutes: t.servedAt && t.joinedAt
        ? Math.round((new Date(t.servedAt) - new Date(t.joinedAt)) / 60000) : null
    }));
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// In-memory announcement store (resets on server restart)

let latestAnnouncement = null;

router.get('/announcement', (req, res) => {
  res.json(latestAnnouncement || null);
});

router.post('/announcement', (req, res) => {
  const { message } = req.body;
  if (!message?.trim()) return res.status(400).json({ error: 'Message required' });
  latestAnnouncement = { message: message.trim(), createdAt: new Date() };
  // Broadcast to all connected clients
  const io = req.app.get('io');
  if (io) io.emit('announcement', latestAnnouncement);
  res.json({ success: true, announcement: latestAnnouncement });
});

router.delete('/announcement', (req, res) => {
  latestAnnouncement = null;
  const io = req.app.get('io');
  if (io) io.emit('announcement', null);
  res.json({ success: true });
});

export default router;

