import ConnectedRepository from "../models/ConnectedRepository.js";
import { validId, validRepository } from "./accessPolicy.js";

// Preserve the original allowlist for explicitly configured legacy automation.
export function getAllowedRepositories() {
    const configured = process.env.GITHUB_ALLOWED_REPOSITORIES ||
        `${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}`;
    return new Set(configured.split(",").map(v => v.trim().toLowerCase()).filter(Boolean));
}

export function isAllowedRepository(repository) {
    return validRepository(repository) && getAllowedRepositories().has(repository.toLowerCase());
}

export async function authorizeRepository(payload) {
    const repository = payload?.repository?.full_name;
    const installationId = payload?.installation?.id;
    const repositoryId = payload?.repository?.id;
    if (!validRepository(repository) || !validId(installationId)) return null;
    const [owner, repo] = repository.split("/");
    if (validId(repositoryId)) {
        const connection = await ConnectedRepository.findOne({ installationId, repositoryId }).lean();
        if (connection) {
            if (!connection.active || connection.name.toLowerCase() !== repository.toLowerCase()) {
                return null;
            }
            return { owner, repo, repository, installationId, repositoryId, dynamic: true };
        }
    }
    if (String(installationId) !== process.env.GITHUB_INSTALLATION_ID ||
        !isAllowedRepository(repository)) return null;

    return { owner, repo, repository, installationId,
        repositoryId: validId(repositoryId) ? repositoryId : undefined, dynamic: false };
}

// Recheck connection state before using installation credentials, including publication.
export async function assertRepositoryAccess(access, repository) {
    if (!access) {
        if (!isAllowedRepository(repository)) throw new Error("Unauthorized repository");
        return;
    }
    if (access.repository?.toLowerCase() !== repository?.toLowerCase()) {
        throw new Error("Repository mismatch");
    }
    const verified = await authorizeRepository({
        installation: { id: access.installationId },
        repository: { id: access.repositoryId, full_name: repository }
    });
    if (!verified || (access.dynamic && !verified.dynamic)) throw new Error("Repository access revoked");
}
