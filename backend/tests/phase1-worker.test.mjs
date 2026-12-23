import assert from "node:assert/strict";
import { test, mock } from "node:test";

let publicationCount = 0;
let connectionActive = true;
let fetches = 0;
const commit = "a".repeat(40);
const access = { owner: "team", repo: "demo", repository: "team/demo",
    installationId: 123, repositoryId: 456, dynamic: true };
const payload = {
    after: commit, ref: "refs/heads/main", deleted: false,
    repository: { full_name: "team/demo", id: 456, default_branch: "main" },
    installation: { id: 123 }
};

mock.module("../src/services/repositoryAuthorization.js", {
    namedExports: { authorizeRepository: async () => connectionActive ? access : null }
});
mock.module("../src/services/pullRequestService.js", {
    namedExports: { processPullRequest: async () => ({status: "PROCESSED", published: 1}) }
});
mock.module("../src/services/githubService.js", {
    namedExports: { getWorkflowFiles: async (owner, repo, sha, context) => {
        fetches++;
        assert.equal(context.installationId, 123);
        return [{name: "ci.yml", path: ".github/workflows/ci.yml", commit: sha, content: "name: CI"}];
    } }
});
mock.module("../src/services/engineService.js", {
    namedExports: { callEngine: async (_, path) => path === "/evaluate"
        ? {syntax:{valid:true},workflow:{valid:true},security:{valid:true,issues:[]},
            functional_policy:{valid:true},combined_score:100,execution_verified:false}
        : {valid:true} }
});
mock.module("../src/services/githubChecksService.js", {
    namedExports: { publishCheck: async (_, context) => {
        assert.equal(context.repositoryId, 456);
        publicationCount++;
        return {url: "test"};
    } }
});
const { processGithubEvent } = await import("../src/services/githubEventService.js");

test("initial scan evaluates an exact commit, returns scores and never publishes Checks", async () => {
    const result = await processGithubEvent("initial_scan", payload);
    assert.equal(result.status, "PROCESSED");
    assert.equal(result.published, 0);
    assert.equal(publicationCount, 0);
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].modifiedScore, 100);
    assert.equal(result.results[0].originalScore, null);
    assert.equal(result.decision, "PASS");
});

test("normal push still publishes a Check with the correct installation/repository context", async () => {
    const result = await processGithubEvent("push", payload);
    assert.equal(result.status, "PROCESSED");
    assert.equal(result.published, 1);
    assert.equal(publicationCount, 1);
});

test("unauthorized event cannot fetch workflows or publish Checks", async () => {
    connectionActive = false;
    const before = fetches;
    const result = await processGithubEvent("push", payload);
    assert.equal(result.status, "UNAUTHORIZED_REPOSITORY");
    assert.equal(fetches, before);
    assert.equal(publicationCount, 1);
});
