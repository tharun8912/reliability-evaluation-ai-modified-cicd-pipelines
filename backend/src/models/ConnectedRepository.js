import mongoose from "mongoose";

const schema = new mongoose.Schema({
    installationId: { type: Number, required: true },
    repositoryId: { type: Number, required: true },
    name: { type: String, required: true },
    defaultBranch: { type: String, required: true },
    connectedBy: { type: Number, required: true },
    active: { type: Boolean, default: true }
}, { timestamps: true });

schema.index({ installationId: 1, repositoryId: 1 }, { unique: true });
export default mongoose.model("ConnectedRepository", schema);
