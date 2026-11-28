// src/models/Counter.model.ts
import { Schema, model } from "mongoose";

// Atomic named counters (used for employee IDs). `$inc` on one document is safe under
// concurrent requests, so two employees can never be handed the same number.
const counterSchema = new Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
});

export const Counter = model("Counter", counterSchema);
