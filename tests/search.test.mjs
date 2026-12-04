import assert from "node:assert/strict";
import test from "node:test";

import { SearchService } from "../dist/services/SearchService.js";

const search = new SearchService();
const entries = [
  { id: "1", name: "Email", value: "hello@example.com" },
  { id: "2", name: "Availability", value: "Immediate\nCan start this week" },
  { id: "3", name: "Salary", value: "1300000" },
];

test("filters entry names and multiline values without case sensitivity", () => {
  assert.deepEqual(
    search.filter(entries, "  AVAILABILITY ").map((entry) => entry.id),
    ["2"],
  );
  assert.deepEqual(
    search.filter(entries, "start this").map((entry) => entry.id),
    ["2"],
  );
  assert.deepEqual(
    search.filter(entries, "1300000").map((entry) => entry.id),
    ["3"],
  );
  assert.equal(search.filter(entries, "missing").length, 0);
});

test("appends voice transcripts without duplicating the existing query", () => {
  assert.equal(
    search.appendVoiceTranscript("senior developer", "remote role"),
    "senior developer remote role",
  );
  assert.equal(search.appendVoiceTranscript("", "remote role"), "remote role");
});
