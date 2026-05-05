import mongoose from 'mongoose';

const tokenSchema = new mongoose.Schema({
  number: { type: Number },
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: { type: String },
  userPhone: { type: String },
  status: { type: String, enum: ['waiting', 'serving', 'completed', 'cancelled', 'no-show'], default: 'waiting' },
  counterId: { type: Number },
  priority: { type: String, enum: ['normal', 'senior', 'emergency'], default: 'normal' },
  notes: { type: String, default: '' },
  feedback: { type: Number, min: 1, max: 5, default: null },
  feedbackComment: { type: String, default: '' },
  joinedAt: { type: Date, default: Date.now },
  servedAt: { type: Date },
  completedAt: { type: Date }
}, { timestamps: true });

// Auto-increment token number per service per day — runs BEFORE validation
tokenSchema.pre('validate', async function (next) {
  if (this.isNew && !this.number) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const count = await mongoose.model('Token').countDocuments({
      serviceId: this.serviceId,
      createdAt: { $gte: startOfDay }
    });
    this.number = count + 1;
  }
  next();
});

export default mongoose.model('Token', tokenSchema);

