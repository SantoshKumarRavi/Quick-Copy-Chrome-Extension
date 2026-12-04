import assert from "node:assert/strict";
import test from "node:test";

import { BackupService } from "../dist/services/BackupService.js";

test("round-trips a versioned backup and accepts a plain entry array", () => {
  const backups = new BackupService();
  const entries = [
    {
      id: "1",
      name: "Summary",
      value: "First line\nSecond line",
      createdAt: 123,
    },
  ];

  assert.deepEqual(backups.parse(backups.serialize(entries)), {
    entries: [{ name: "Summary", value: "First line\nSecond line" }],
    tags: [],
  });
  assert.deepEqual(backups.parse(JSON.stringify(entries)), {
    entries: [{ name: "Summary", value: "First line\nSecond line" }],
    tags: [],
  });
});

test("rejects malformed and oversized backups", () => {
  const backups = new BackupService();
  assert.throws(() => backups.parse("not JSON"));
  assert.throws(() =>
    backups.parse(JSON.stringify({ entries: [{ name: "", value: "" }] })),
  );
  assert.throws(() =>
    backups.parse(
      JSON.stringify({
        entries: new Array(5_001).fill({ name: "A", value: "B" }),
      }),
    ),
  );
});
