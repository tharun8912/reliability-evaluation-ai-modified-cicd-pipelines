import mongoose from "mongoose";

const evaluationReportSchema = new mongoose.Schema(
    {
        ownerId: { type: Number, required: true, index: true },
        type: {
            type: String,
            enum: ["evaluation", "comparison", "generation", "correction"],
            required: true
        },
        originalScore: {
            type: Number,
            min: 0,
            max: 100,
            default: null
        },
        modifiedScore: {
            type: Number,
            min: 0,
            max: 100,
            default: null
        },
        scoreDifference: {
            type: Number,
            min: -100,
            max: 100,
            default: null
        },
        status: {
            type: String,
            enum: ["EVALUATED", "IMPROVED", "REGRESSION", "UNCHANGED"],
            required: true
        },
        securityIssueCount: {
            type: Number,
            min: 0,
            default: 0
        },
        syntaxValid: {
            type: Boolean,
            default: null
        },
        functionalValid: {
            type: Boolean,
            default: null
        },
        executionVerified: {
            type: Boolean,
            default: false
        },
        model: {
            type: String,
            maxlength: 100,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

evaluationReportSchema.index({ ownerId: 1, createdAt: -1 });
evaluationReportSchema.index({ type: 1, createdAt: -1 });

export default mongoose.model(
    "EvaluationReport",
    evaluationReportSchema
);
