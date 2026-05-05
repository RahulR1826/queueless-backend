import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema({
  name:             { type: String, required: true },
  counters:         { type: Number, required: true, default: 1 },
  avgTime:          { type: Number, required: true, default: 5 },
  active:           { type: Boolean, default: false },
  assignedStaffId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdAt:        { type: Date, default: Date.now }
});

export default mongoose.model('Service', serviceSchema);
