import express from 'express';
import User from '../models/User.js';

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email, password: req.body.password });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    
    res.json({ user: {...user._doc, id: user._id.toString()}, token: 'jwt-token-' + user.role });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/register', async (req, res) => {
  try {
    // Only 'user' or 'staff' can self-register — admin accounts are seeded only
    const allowedRoles = ['user', 'staff'];
    const role = allowedRoles.includes(req.body.role) ? req.body.role : 'user';
    const newUser = new User({ ...req.body, role });
    await newUser.save();
    res.status(201).json({
      user: { ...newUser._doc, id: newUser._id.toString() },
      token: `jwt-token-${role}`
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
