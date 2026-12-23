import { isAllowedRepository, assertRepositoryAccess } from "./repositoryAuthorization.js";
import { Octokit } from "@octokit/rest";
import { createAppAuth } from "@octokit/auth-app";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";

dotenv.config();

export function createGitHubClient() {
    return new Octokit({
        authStrategy: createAppAuth,
        auth: {
            appId: process.env.GITHUB_APP_ID,
            installationId: process.env.GITHUB_INSTALLATION_ID,
            privateKey: readFileSync(
                process.env.GITHUB_PRIVATE_KEY_PATH,
                "utf8"
            )
        }
    });
}

// Scoped token, limited to one repository whenever a stable ID is available.
export async function createRepositoryClient(access, repository) {
    await assertRepositoryAccess(access, repository);
    if (!access?.repositoryId) return createGitHubClient();
    const auth = createAppAuth({
        appId: process.env.GITHUB_APP_ID,
        privateKey: readFileSync(process.env.GITHUB_PRIVATE_KEY_PATH, "utf8")
    });
    const token = await auth({
        type: "installation",
        installationId: access.installationId,
        repositoryIds: [access.repositoryId]
    });
    const github = new Octokit({ auth: token.token, request: { timeout: 15000 } });
    const [owner, repo] = repository.split("/");
    const { data } = await github.rest.repos.get({ owner, repo });
    if (data.id !== access.repositoryId) throw new Error("Repository identity changed");
    return github;
}

export async function getRepositories() {
    const github = createGitHubClient();

    const repositories = await github.paginate(
        "GET /installation/repositories",
        { per_page: 100 }
    );
    return repositories.filter(r => isAllowedRepository(r.full_name));
}

export async function getWorkflowFiles(owner, repo, commitSha = null, access = null) {
    const github = await createRepositoryClient(access, `${owner}/${repo}`);

    const { data: repository } = await github.rest.repos.get({
        owner,
        repo
    });

    if (access?.repositoryId && repository.id !== access.repositoryId) throw new Error("Repository identity changed");
    const { data: commit } = await github.rest.repos.getCommit({
        owner,
        repo,
        ref: commitSha || repository.default_branch
    });

    const ref = commit.sha;

    let files;

    try {
        const { data } = await github.rest.repos.getContent({
            owner,
            repo,
            path: ".github/workflows",
            ref
        });

        files = data;
    } catch (error) {
        if (error.status === 404) return [];
        throw error;
    }

    if (!Array.isArray(files)) return [];

    const workflowFiles = files.filter(file => file.type === "file" && /\.ya?ml$/i.test(file.name));
    if (workflowFiles.length > 20) throw new Error("Workflow count limit exceeded");
    const workflows = [];

    for (const file of workflowFiles) {
        if (
            file.type !== "file" ||
            !/\.ya?ml$/i.test(file.name)
        ) continue;

        if (file.size > 100000) throw new Error("Workflow size limit exceeded");
        const { data } = await github.rest.repos.getContent({
            owner,
            repo,
            path: file.path,
            ref
        });

        if (data.encoding !== "base64") {
            throw new Error("Unsupported file encoding");
        }

        workflows.push({
            repository: `${owner}/${repo}`,
            name: file.name,
            path: file.path,
            commit: ref,
            content: Buffer.from(
                data.content,
                "base64"
            ).toString("utf8")
        });
    }

    return workflows;
}

