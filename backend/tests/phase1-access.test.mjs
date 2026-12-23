import assert from "node:assert/strict";
import test from "node:test";
import {
    validId, validRepository, userCanSignIn, manualReportScope, repositoryScope,
    findAuthorizedRepository
} from "../src/services/accessPolicy.js";
import { encryptUserToken, decryptUserToken } from "../src/services/tokenCrypto.js";

const userA = [{id: 101, installationId: 11}, {id: 202, installationId: 22}];
const userB = [{id: 303, installationId: 33}];

test("owner only remains default; multi-user mode explicitly enabled", () => {
    assert.equal(userCanSignIn(1, {GITHUB_AUTH_OWNER_ID:"1"}), true);
    assert.equal(userCanSignIn(2, {GITHUB_AUTH_OWNER_ID:"1"}), false);
    assert.equal(userCanSignIn(2, {GITHUB_MULTI_USER_ENABLED:"true"}), true);
    assert.equal(userCanSignIn("2", {GITHUB_MULTI_USER_ENABLED:"true"}), false);
});

test("manual report list/read/delete scope is tied to authenticated identity", () => {
    assert.deepEqual(manualReportScope(1), {ownerId:1});
    assert.deepEqual(manualReportScope(2), {ownerId:2});
    assert.throws(() => manualReportScope(undefined));
    assert.throws(() => manualReportScope({$ne:0}));
});

test("repository access requires the exact installation/repository pair", () => {
    assert.equal(findAuthorizedRepository(userA, 11, 101), userA[0]);
    assert.equal(findAuthorizedRepository(userB, 11, 101), undefined);
    assert.equal(findAuthorizedRepository(userA, 22, 101), undefined);
    assert.equal(findAuthorizedRepository(userA, { $ne: 0 }, 101), undefined);
});

test("repository query fails closed on no access or invalid identities", () => {
    assert.deepEqual(repositoryScope([]), {_id:{$in:[]}});
    assert.deepEqual(repositoryScope([{installationId:1,id:"101"}]), {_id:{$in:[]}});
    assert.deepEqual(repositoryScope(userA), {$or:[
        {installationId:11,repositoryId:101},
        {installationId:22,repositoryId:202}
    ]});
    assert.notDeepEqual(repositoryScope(userA), repositoryScope(userB));
});

test("malformed identifiers are rejected", () => {
    assert.equal(validId(0), false);
    assert.equal(validId(1.1), false);
    assert.equal(validId(Number.MAX_SAFE_INTEGER+1), false);
    assert.equal(validRepository("owner/repo"), true);
    assert.equal(validRepository("owner/repo/extra"), false);
    assert.equal(validRepository("owner/repo?x=1"), false);
});

test("session tokens are encrypted, randomized and authenticated", () => {
    process.env.GITHUB_CLIENT_SECRET = "test-only-generated-secret-0000000000000000";
    const plain = "test-token-not-a-real-credential";
    const first = encryptUserToken(plain);
    assert.notEqual(first, encryptUserToken(plain));
    assert.equal(first.includes(plain), false);
    assert.equal(decryptUserToken(first), plain);
    const [iv, tag, ciphertext] = first.split(".");
    const bytes = Buffer.from(ciphertext, "base64url");
    bytes[0] ^= 1;
    assert.throws(() => decryptUserToken([iv, tag, bytes.toString("base64url")].join(".")));
});
