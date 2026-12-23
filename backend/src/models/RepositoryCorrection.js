import mongoose from "mongoose";

// Only scores and gate metadata are retained. Never store workflow YAML or model output.
const schema = new mongoose.Schema({
    ownerId: { type: Number, required: true },
    installationId: { type: Number, required: true },
    repositoryId: { type: Number, required: true },
    commit: { type: String, required: true, maxlength: 40 },
    path: { type: String, required: true, maxlength: 300 },
    originalScore: { type: Number, required: true, min: 0, max: 100 },
    modifiedScore: { type: Number, required: true, min: 0, max: 100 },
    scoreDifference: { type: Number, required: true, min: -100, max: 100 },
    originalGate: { type: String, required: true, enum: ["PASS", "FAIL", "INCONCLUSIVE"] },
    modifiedGate: { type: String, required: true, enum: ["PASS", "FAIL", "INCONCLUSIVE"] },
    outcome: { type: String, required: true, enum: ["IMPROVED", "REGRESSION", "UNCHANGED"] },
    changed: { type: Boolean, required: true },
    proposalHash: { type: String, maxlength: 64, default: null },
    model: { type: String, maxlength: 100, default: null }
}, { timestamps: true, versionKey: false });

schema.index({ ownerId: 1, installationId: 1, repositoryId: 1, commit: 1, path: 1 }, { unique: true });

export default mongoose.model("RepositoryCorrection", schema);
