import mongoose from 'mongoose';

const queueRequestSchema = new mongoose.Schema({
  // Staff info
  staffId:          { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  staffName:        { type: String, required: true },
  staffEmail:       { type: String },

  // Proposed queue details (staff fills these in)
  queueName:        { type: String, required: true },
  description:      { type: String, default: '' },
  counters:         { type: Number, default: 1, min: 1, max: 10 },
  avgTime:          { type: Number, default: 5, min: 1 },   // minutes per customer

  // Admin notes
  adminNote:        { type: String, default: '' },

  // Lifecycle
  status:           { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  resolvedAt:       { type: Date },
  resolvedBy:       { type: String },
  createdServiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' }, // set on approval
}, { timestamps: true });

export default mongoose.model('QueueRequest', queueRequestSchema);
