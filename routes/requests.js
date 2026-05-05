import express from 'express';
import QueueRequest from '../models/QueueRequest.js';
import Service from '../models/Service.js';

const router = express.Router();

// ── Staff: Submit a new queue proposal ───────────────────────────
router.post('/', async (req, res) => {
  try {
    const { staffId, staffName, staffEmail, queueName, description, counters, avgTime } = req.body;
    if (!staffId || !queueName?.trim()) {
      return res.status(400).json({ error: 'staffId and queueName are required' });
    }

    // Prevent duplicate pending request with same queue name from same staff
    const existing = await QueueRequest.findOne({ staffId, queueName: queueName.trim(), status: 'pending' });
    if (existing) return res.status(400).json({ error: 'You already have a pending request for this queue name' });

    const request = await QueueRequest.create({
      staffId, staffName, staffEmail,
      queueName: queueName.trim(),
      description: description?.trim() || '',
      counters: counters || 1,
      avgTime: avgTime || 5,
    });

    // Notify admin room in real-time
    const io = req.app.get('io');
    if (io) io.to('admin-room').emit('new-queue-request', { request });

    res.status(201).json(request);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Staff: Get their own requests ─────────────────────────────────
router.get('/my', async (req, res) => {
  try {
    const { staffId } = req.query;
    const requests = await QueueRequest.find({ staffId })
      .populate('createdServiceId', 'name active')
      .sort({ createdAt: -1 });
    res.json(requests);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Admin: Get all requests (optionally filter by status) ─────────
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const requests = await QueueRequest.find(filter)
      .populate('createdServiceId', 'name active')
      .sort({ createdAt: -1 });
    res.json(requests);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Admin: Approve a request → create the new service ─────────────
router.patch('/:id/approve', async (req, res) => {
  try {
    const request = await QueueRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: 'Request not found' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'Request already resolved' });

    // Create the new service and assign it to the requesting staff
    const newService = await Service.create({
      name:            request.queueName,
      counters:        request.counters,
      avgTime:         request.avgTime,
      active:          true,
      assignedStaffId: request.staffId,   // ← staff who proposed this queue
    });

    // Update the request
    request.status = 'approved';
    request.resolvedAt = new Date();
    request.resolvedBy = req.body.adminNote || req.body.adminName || 'Admin';
    request.adminNote = req.body.adminNote || '';
    request.createdServiceId = newService._id;
    await request.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('request-resolved', {
        requestId:   request._id,
        staffId:     request.staffId,
        status:      'approved',
        queueName:   request.queueName,
        serviceId:   newService._id,
        message:     `✅ Your "${request.queueName}" queue was approved and is now live!`,
      });
      // Broadcast service list update to all users
      io.emit('services-updated');
    }

    res.json({ success: true, request, service: newService });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── Admin: Reject a request ───────────────────────────────────────
router.patch('/:id/reject', async (req, res) => {
  try {
    const request = await QueueRequest.findByIdAndUpdate(
      req.params.id,
      {
        status: 'rejected',
        resolvedAt: new Date(),
        resolvedBy: req.body.adminName || 'Admin',
        adminNote: req.body.adminNote || '',
      },
      { new: true }
    );
    if (!request) return res.status(404).json({ error: 'Request not found' });

    const io = req.app.get('io');
    if (io) {
      io.emit('request-resolved', {
        requestId: request._id,
        staffId:   request.staffId,
        status:    'rejected',
        queueName: request.queueName,
        message:   `❌ Your "${request.queueName}" queue request was rejected.${request.adminNote ? ` Reason: ${request.adminNote}` : ''}`,
      });
    }

    res.json({ success: true, request });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

export default router;
