import assert from "node:assert/strict";
import { test, mock } from "node:test";

let record = {
    installationId: 22, repositoryId: 222,
    name: "team/project", active: true
};
mock.module("../src/models/ConnectedRepository.js", {
    defaultExport: {
        findOne(query) {
            return {lean: async () => record && query.installationId === record.installationId &&
                query.repositoryId === record.repositoryId ? record : null};
        }
    }
});
process.env.GITHUB_INSTALLATION_ID = "11";
process.env.GITHUB_ALLOWED_REPOSITORIES = "legacy/demo";
const { authorizeRepository, assertRepositoryAccess } = await import("../src/services/repositoryAuthorization.js");
const payload = (installationId, id, full_name) => ({
    installation: {id: installationId}, repository: {id, full_name}
});

test("dynamic connection only authorizes the registered repository and installation", async () => {
    const allowed = await authorizeRepository(payload(22, 222, "team/project"));
    assert.equal(allowed.dynamic, true);
    assert.equal(await authorizeRepository(payload(33, 222, "team/project")), null);
    assert.equal(await authorizeRepository(payload(22, 333, "team/project")), null);
    assert.equal(await authorizeRepository(payload(22, 222, "another/project")), null);
});

test("revoked connection cannot open repository client", async () => {
    const access = await authorizeRepository(payload(22, 222, "team/project"));
    record.active = false;
    await assert.rejects(() => assertRepositoryAccess(access, "team/project"));
    record.active = true;
    await assert.rejects(() => assertRepositoryAccess(access, "another/project"));
});

test("legacy installation and allowlist retained for existing scripts only", async () => {
    const permitted = await authorizeRepository(payload(11, undefined, "legacy/demo"));
    assert.equal(permitted.dynamic, false);
    assert.equal(await authorizeRepository(payload(22, undefined, "legacy/demo")), null);
    assert.equal(await authorizeRepository(payload(11, undefined, "someone/private")), null);
});
