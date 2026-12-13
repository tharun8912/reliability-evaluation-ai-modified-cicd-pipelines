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

export async function getRepositories() {
    const github = createGitHubClient();

    return await github.paginate(
        "GET /installation/repositories",
        { per_page: 100 }
    );
}

export async function getWorkflowFiles(owner, repo, commitSha = null) {
    const github = createGitHubClient();

    const { data: repository } = await github.rest.repos.get({
        owner,
        repo
    });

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

    const workflows = [];

    for (const file of files) {
        if (
            file.type !== "file" ||
            !/\.ya?ml$/i.test(file.name)
        ) continue;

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

