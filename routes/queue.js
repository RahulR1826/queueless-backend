import express from 'express';
import Token from '../models/Token.js';
import Service from '../models/Service.js';

const router = express.Router();

// Join a queue
router.post('/join', async (req, res) => {
  try {
    const { serviceId, userId, userName, userPhone, priority = 'normal' } = req.body;
    const service = await Service.findById(serviceId);
    if (!service) return res.status(404).json({ error: 'Service not found' });
    if (!service.active) return res.status(400).json({ error: 'This queue is currently paused' });

    const token = new Token({ serviceId, userId, userName, userPhone, priority });
    await token.save();
    await token.populate('serviceId');

    res.status(201).json({ ...token._doc, id: token._id.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get queue status for a service
router.get('/:serviceId/status', async (req, res) => {
  try {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const tokens = await Token.find({ serviceId: req.params.serviceId, createdAt: { $gte: startOfDay } });

    const waiting = tokens.filter(t => t.status === 'waiting');
    const serving = tokens.filter(t => t.status === 'serving');
    const completed = tokens.filter(t => t.status === 'completed');
    const service = await Service.findById(req.params.serviceId);

    const countersMap = {};
    serving.forEach(t => { if (t.counterId) countersMap[t.counterId] = t.number; });

    res.json({
      serviceId: req.params.serviceId,
      queueLength: waiting.length,
      currentlyServing: serving.map(t => ({ number: t.number, counterId: t.counterId })),
      counters: countersMap,
      completedToday: completed.length,
      eta: waiting.length * (service?.avgTime || 5)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get my active + recently completed (awaiting feedback) tokens
router.get('/my-tokens', async (req, res) => {
  try {
    const { userId } = req.query;
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    const tokens = await Token.find({
      userId,
      createdAt: { $gte: startOfDay },
      $or: [
        { status: { $in: ['waiting', 'serving'] } },
        { status: 'completed', feedback: null }   // completed but not yet rated
      ]
    }).populate('serviceId');
    res.json(tokens.map(t => ({ ...t._doc, id: t._id.toString(), service: t.serviceId })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get position in queue
router.get('/:tokenId/position', async (req, res) => {
  try {
    const token = await Token.findById(req.params.tokenId);
    if (!token) return res.status(404).json({ error: 'Token not found' });

    const position = await Token.countDocuments({
      serviceId: token.serviceId,
      status: 'waiting',
      number: { $lt: token.number }
    });

    const service = await Service.findById(token.serviceId);
    res.json({ position: position + 1, eta: position * (service?.avgTime || 5), token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Submit feedback
router.post('/:tokenId/feedback', async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const token = await Token.findByIdAndUpdate(
      req.params.tokenId,
      { feedback: rating, feedbackComment: comment },
      { new: true }
    );
    res.json({ success: true, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cancel a token
router.post('/:tokenId/cancel', async (req, res) => {
  try {
    const token = await Token.findByIdAndUpdate(
      req.params.tokenId,
      { status: 'cancelled' },
      { new: true }
    );
    res.json({ success: true, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Token history — all past tokens for a user
router.get('/history', async (req, res) => {
  try {
    const { userId } = req.query;
    const tokens = await Token.find({ userId })
      .populate('serviceId', 'name avgTime')
      .sort({ createdAt: -1 })
      .limit(50);
    const result = tokens.map(t => ({
      ...t._doc,
      id: t._id.toString(),
      service: t.serviceId,
      waitMinutes: t.servedAt && t.joinedAt
        ? Math.round((new Date(t.servedAt) - new Date(t.joinedAt)) / 60000)
        : null
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

