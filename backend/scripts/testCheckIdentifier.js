import assert from "node:assert/strict";
import { getCheckIdentifier } from "../src/services/githubChecksService.js";

const report = {
    repository: "test/repository",
    commit: "a".repeat(40),
    workflow: "baseline.yml",
    path: ".github/workflows/baseline.yml"
};

const first = getCheckIdentifier(report);
const second = getCheckIdentifier(report);

assert.equal(first, second);
console.log("Deterministic identifier: PASS");

assert.notEqual(first, getCheckIdentifier({
    ...report,
    commit: "b".repeat(40)
}));

console.log("Different commit isolation: PASS");

assert.notEqual(first, getCheckIdentifier({
    ...report,
    path: ".github/workflows/modified.yml"
}));

console.log("Different workflow isolation: PASS");

assert.notEqual(first, getCheckIdentifier({
    ...report,
    repository: "test/another-repository"
}));

console.log("Different repository isolation: PASS");

console.log("All 4 identifier tests passed.");
