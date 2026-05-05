import express from 'express';
import Token from '../models/Token.js';
import Service from '../models/Service.js';

const router = express.Router();

// Get queues assigned to THIS staff member only
router.get('/queues', async (req, res) => {
  try {
    const { staffId } = req.query;
    if (!staffId) return res.json([]);

    // Only return services that were approved for this specific staff member
    const services = await Service.find({ assignedStaffId: staffId });
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);

    const queues = await Promise.all(services.map(async (service) => {
      const waiting = await Token.find({ serviceId: service._id, status: 'waiting', createdAt: { $gte: startOfDay } }).sort({ number: 1 });
      const serving = await Token.find({ serviceId: service._id, status: 'serving' });
      return { service: { ...service._doc, id: service._id.toString() }, waiting, serving };
    }));

    res.json(queues);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Call next token
router.post('/call-next', async (req, res) => {
  try {
    const { serviceId, counterId } = req.body;
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);

    // Mark current serving token as completed
    await Token.updateMany(
      { serviceId, counterId, status: 'serving' },
      { status: 'completed', completedAt: new Date() }
    );

    // Get next waiting token (priority first, then by number)
    const nextToken = await Token.findOne({
      serviceId,
      status: 'waiting',
      createdAt: { $gte: startOfDay }
    }).sort({ priority: -1, number: 1 });

    if (!nextToken) return res.json({ success: true, token: null, message: 'Queue is empty' });

    nextToken.status = 'serving';
    nextToken.counterId = counterId;
    nextToken.servedAt = new Date();
    await nextToken.save();

    res.json({ success: true, token: { ...nextToken._doc, id: nextToken._id.toString() } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Complete current token
router.post('/complete-token', async (req, res) => {
  try {
    const { tokenId } = req.body;
    const token = await Token.findByIdAndUpdate(
      tokenId,
      { status: 'completed', completedAt: new Date() },
      { new: true }
    );
    res.json({ success: true, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark token as no-show
router.post('/no-show', async (req, res) => {
  try {
    const { tokenId } = req.body;
    const token = await Token.findByIdAndUpdate(tokenId, { status: 'no-show' }, { new: true });
    res.json({ success: true, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Pause / Resume a queue
router.post('/pause-queue', async (req, res) => {
  try {
    const { serviceId } = req.body;
    await Service.findByIdAndUpdate(serviceId, { active: false });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/resume-queue', async (req, res) => {
  try {
    const { serviceId } = req.body;
    await Service.findByIdAndUpdate(serviceId, { active: true });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
