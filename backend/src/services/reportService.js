import { manualReportScope } from "./accessPolicy.js";
import EvaluationReport from "../models/EvaluationReport.js";

export async function saveEvaluationReport(type, result, ownerId) {
    let original = null;
    let modified = null;

    switch (type) {
        case "evaluation":
            modified = result;
            break;
        case "comparison":
            original = result.original;
            modified = result.modified;
            break;
        case "generation":
            original = result.original_evaluation;
            modified = result.modified_evaluation;
            break;
        case "correction":
            original = result.before;
            modified = result.after;
            break;
        default:
            throw new Error("Unsupported report type");
    }

    const originalScore = original?.combined_score ?? null;
    const modifiedScore = modified?.combined_score ?? null;

    const difference =
        originalScore !== null && modifiedScore !== null
            ? Math.round((modifiedScore - originalScore) * 100) / 100
            : null;

    const status =
        difference === null ? "EVALUATED" :
        difference > 0 ? "IMPROVED" :
        difference < 0 ? "REGRESSION" : "UNCHANGED";

    return EvaluationReport.create({
        ...manualReportScope(ownerId),
        type,
        originalScore,
        modifiedScore,
        scoreDifference: difference,
        status,
        securityIssueCount: modified?.security?.issues?.length ?? 0,
        syntaxValid: modified?.syntax?.valid ?? null,
        functionalValid: modified?.functional_policy?.valid ?? null,
        executionVerified: modified?.execution_verified === true,
        model: result.model ?? null
    });
}
