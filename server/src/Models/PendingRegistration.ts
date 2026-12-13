import mongoose, { Schema } from 'mongoose';

const pendingRegistrationSchema = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['student', 'researcher', 'supervisor', 'admin'], default: 'researcher' },
  otpHash: { type: String, required: true },
  otpExpiresAt: { type: Date, required: true },
  otpAttempts: { type: Number, default: 0 },
  resendCount: { type: Number, default: 0 },
  lastOtpSentAt: { type: Date, default: Date.now },
}, { timestamps: true });

// Automatically remove expired unverified pending registrations.
pendingRegistrationSchema.index({ otpExpiresAt: 1 }, { expireAfterSeconds: 0 });

export const PendingRegistration =
  mongoose.models.PendingRegistration ||
  mongoose.model('PendingRegistration', pendingRegistrationSchema);
