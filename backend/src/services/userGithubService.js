import { decryptUserToken } from "./tokenCrypto.js";
import { Octokit } from "@octokit/rest";
import { validId, validRepository } from "./accessPolicy.js";

export function userGitHubClient(session) {
    if (!session.encryptedToken) throw new Error("Reauthentication required");
    return new Octokit({
        auth: decryptUserToken(session.encryptedToken),
        request: { timeout: 15000 }
    });
}

export async function getUserRepositories(session) {
    const github = userGitHubClient(session);
    // Do not reuse a repository list in an old session as authorization.
    const installations = await github.paginate("GET /user/installations", { per_page: 100 });
    const repositories = [];
    for (const installation of installations) {
        if (installation.suspended_at || !validId(installation.id)) continue;
        const entries = await github.paginate(
            "GET /user/installations/{installation_id}/repositories",
            { installation_id: installation.id, per_page: 100 }
        );
        for (const repo of entries) {
            if (!validId(repo.id) || !validRepository(repo.full_name)) continue;
            repositories.push({
                id: repo.id,
                installationId: installation.id,
                name: repo.full_name,
                url: repo.html_url,
                private: repo.private,
                defaultBranch: repo.default_branch,
                canConnect: repo.permissions?.admin === true
            });
        }
    }
    return repositories;
}
