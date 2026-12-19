import { expect, test } from "bun:test";
import { checkSource, signed, verify } from "./store.ts";
import { publisher, release } from "./utils.ts";

const { publicKey, privateKey } = await publisher();
const other = await publisher();
const { source } = await release(privateKey, "text_summarize", "1.0.0");

test.each([
  ["signed by the publisher", publicKey, signed("text_summarize", source), true],
  ["other name", publicKey, signed("other_skill", source), false],
  ["other version", publicKey, signed("text_summarize", { ...source, version: "1.0.1" }), false],
  ["other hash", publicKey, signed("text_summarize", { ...source, sha256: "0".repeat(64) }), false],
  ["other key", other.publicKey, signed("text_summarize", source), false],
])("verify: %s", async (_, key, message, ok) => {
  expect(await verify(key, message, source.sig)).toBe(ok);
});

test.each([
  ["valid", "text_summarize", source, undefined],
  ["path in name", "../evil", source, "bad skill name: ../evil"],
  [
    "path in version",
    "text_summarize",
    { ...source, version: "1.0.0/../../x" },
    "bad version for text_summarize: 1.0.0/../../x",
  ],
  ["http url", "text_summarize", { ...source, url: "http://releases.test/x.tgz" }, "bad url for text_summarize"],
  ["short hash", "text_summarize", { ...source, sha256: "abc" }, "bad sha256 for text_summarize"],
])("checkSource: %s", (_, name, s, error) => {
  expect(checkSource(name, s)).toBe(error);
});
