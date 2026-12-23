import {
    parseDocument,
    isMap,
    isSeq,
    isScalar
} from "yaml";
const allowedActions = new Set([
    "actions/checkout",
    "actions/setup-python",
    "actions/setup-node",
    "actions/setup-java",
    "actions/cache",
    "actions/upload-artifact",
    "actions/download-artifact"
]);
const isSha = value =>
    typeof value === "string" &&
    /^[a-f0-9]{40}$/i.test(value);
async function githubGet(path, signal) {
    const response = await fetch(
        `https://api.github.com/repos/${path}`,
        {
            headers: {
                Accept: "application/vnd.github+json",
                "User-Agent": "PipeTrust-AI"
            },
            redirect: "error",
            signal: AbortSignal.any([
                signal,
                AbortSignal.timeout(10000)
            ])
        }
    );
    if (!response.ok) {
        throw new Error(
            `GitHub returned ${response.status}`
        );
    }
    return response.json();
}
async function resolveTag(action, tag, signal) {
    if (!allowedActions.has(action) ||
        !/^v\d+(\.\d+){0,2}$/.test(tag)) {
        return null;
    }
    const ref = await githubGet(
        `${action}/git/ref/tags/${tag}`,
        signal
    );
    if (ref.ref !== `refs/tags/${tag}`) {
        return null;
    }
    let object = ref.object;
    for (let i = 0; i < 3; i++) {
        if (!isSha(object?.sha)) return null;
        if (object.type === "commit") {
            return object.sha;
        }
        if (object.type !== "tag") {
            return null;
        }
        const tagged = await githubGet(
            `${action}/git/tags/${object.sha}`,
            signal
        );
        if (tagged.sha !== object.sha) {
            return null;
        }
        object = tagged.object;
    }
    return null;
}
function getActionNodes(workflow) {
    const doc = parseDocument(workflow);
    if (doc.errors.length) return null;
    const jobs = doc.get("jobs", true);
    if (!isMap(jobs)) return null;
    const nodes = [];
    for (const pair of jobs.items) {
        const job = pair.value;
        if (!isMap(job)) return null;
        const reusable = job.get("uses", true);
        if (reusable) {
            if (!isScalar(reusable)) return null;
            nodes.push(reusable);
        }
        const steps = job.get("steps", true);
        if (!steps) continue;
        if (!isSeq(steps)) return null;
        for (const step of steps.items) {
            if (!isMap(step)) return null;
            const uses = step.get("uses", true);
            if (!uses) continue;
            if (!isScalar(uses)) return null;
            nodes.push(uses);
        }
    }
    return nodes;
}
export function sameActionReferences(before, after) {
    const a = getActionNodes(before);
    const b = getActionNodes(after);
    if (!a || !b) return false;
    return JSON.stringify(a.map(n => n.value)) ===
        JSON.stringify(b.map(n => n.value));
}
export async function pinOfficialActions(
    workflow,
    signal,
    lookup = resolveTag
) {
    const nodes = getActionNodes(workflow);
    if (!nodes) {
        return { workflow, changes: [] };
    }
    const replacements = [];
    const cache = new Map();
    for (const node of nodes) {
        if (typeof node.value !== "string" ||
            node.anchor || !node.range) {
            continue;
        }
        const match = node.value.match(
            /^(actions\/[a-z-]+)@(v\d+(?:\.\d+){0,2})$/
        );
        if (!match) continue;
        const [, action, tag] = match;
        if (!allowedActions.has(action)) {
            continue;
        }
        const [start, end] = node.range;
        const raw = workflow.slice(start, end);
        if (
            raw !== node.value &&
            raw !== `'${node.value}'` &&
            raw !== `"${node.value}"`
        ) {
            continue;
        }
        if (!cache.has(node.value)) {
            if (cache.size >= 8) continue;
            try {
                cache.set(
                    node.value,
                    await lookup(action, tag, signal)
                );
            } catch (error) {
        if (error?.code === "ACTION_SHA_RESOLUTION_FAILED") throw error;
        cache.set(node.value, null);
    }
        }
        const sha = cache.get(node.value);
        if (!isSha(sha)) continue;
        const pinned = `${action}@${sha}`;
        replacements.push({
            start,
            end,
            text: raw.replace(node.value, pinned),
            original: node.value,
            pinned
        });
    }
    let corrected = workflow;
    for (const item of replacements.sort(
        (a, b) => b.start - a.start
    )) {
        corrected =
            corrected.slice(0, item.start) +
            item.text +
            corrected.slice(item.end);
    }
    return {
        workflow: corrected,
        changes: replacements.map(item => ({
            original: item.original,
            pinned: item.pinned
        }))
    };
}

const verifiedTagCache = new Map();
const TAG_CACHE_TTL = 5 * 60 * 1000;
export function authenticatedActionLookup(github, fresh = false) {
    return async function lookup(action, tag, signal) {
        if (!allowedActions.has(action) ||
            !/^v\d+(\.\d+){0,2}$/.test(tag)) {
            return null;
        }
        const key = `${action}@${tag}`;
        const cached = verifiedTagCache.get(key);
        if (!fresh && cached && cached.expiresAt > Date.now()) {
            return cached.sha;
        }
        const [owner, repo] = action.split("/");
        const request = {
            signal: AbortSignal.any([
                signal,
                AbortSignal.timeout(15000)
            ])
        };
        try {
            const { data: ref } = await github.rest.git.getRef({
                owner,
                repo,
                ref: `tags/${tag}`,
                request
            });
            if (ref.ref !== `refs/tags/${tag}`) {
                return null;
            }
            let object = ref.object;
            for (let i = 0; i < 4; i++) {
                if (!isSha(object?.sha)) return null;
                if (object.type === "commit") {
                    const { data: commit } =
                        await github.rest.git.getCommit({
                            owner,
                            repo,
                            commit_sha: object.sha,
                            request
                        });
                    if (commit.sha !== object.sha) {
                        return null;
                    }
                    if (verifiedTagCache.size >= 128) {
                        verifiedTagCache.delete(
                            verifiedTagCache.keys().next().value
                        );
                    }
                    verifiedTagCache.set(key, {
                        sha: commit.sha,
                        expiresAt: Date.now() + TAG_CACHE_TTL
                    });
                    return commit.sha;
                }
                if (object.type !== "tag") {
                    return null;
                }
                const { data: tagged } =
                    await github.rest.git.getTag({
                        owner,
                        repo,
                        tag_sha: object.sha,
                        request
                    });
                if (tagged.sha !== object.sha) {
                    return null;
                }
                object = tagged.object;
            }
            return null;
        } catch (error) {
            const failure = new Error(
                "Authenticated GitHub action resolution failed. Sign in again or retry later."
            );
            failure.code = "ACTION_SHA_RESOLUTION_FAILED";
            throw failure;
        }
    };
}