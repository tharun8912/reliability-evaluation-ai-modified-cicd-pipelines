// All identifiers come from authenticated GitHub responses, not request-supplied names.
export const validId = value => Number.isSafeInteger(value) && value > 0;
export const validRepository = value => typeof value === "string" &&
    /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(value);

export function userCanSignIn(userId, env = process.env) {
    return validId(userId) && (
        env.GITHUB_MULTI_USER_ENABLED === "true" ||
        String(userId) === env.GITHUB_AUTH_OWNER_ID
    );
}

export function manualReportScope(userId) {
    if (!validId(userId)) throw new Error("Invalid user identity");
    return { ownerId: userId };
}

export function repositoryScope(repositories) {
    // No empty-filter fallback; an empty list matches nothing.
    const entries = repositories.filter(r =>
        validId(r.installationId) && validId(r.id)
    ).map(r => ({
        installationId: r.installationId,
        repositoryId: r.id
    }));
    return entries.length ? { $or: entries } : { _id: { $in: [] } };
}

export function findAuthorizedRepository(repositories, installationId, repositoryId) {
    if (!validId(installationId) || !validId(repositoryId)) return undefined;
    return repositories.find(r =>
        r.installationId === installationId && r.id === repositoryId
    );
}
