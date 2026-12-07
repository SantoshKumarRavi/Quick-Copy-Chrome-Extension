import assert from "node:assert/strict";
import test from "node:test";

import { EntryService } from "../dist/services/EntryService.js";

class MemoryEntryRepository {
  entries = [];

  async load() {
    return [...this.entries];
  }

  async save(entries) {
    this.entries = [...entries];
  }
}

test("adds, updates, imports without duplicates, and deletes entries", async () => {
  const repository = new MemoryEntryRepository();
  const service = new EntryService(repository);
  await service.initialize();
  await service.add("Email", " hello@example.com ");
  const first = service.all[0];
  assert.equal(first.name, "Email");
  assert.equal(first.value, "hello@example.com");

  await service.update(first.id, "Primary email", "hello@example.com");
  assert.equal(service.all[0].name, "Primary email");

  const count = await service.import([
    { name: " primary email ", value: "hello@example.com" },
    { name: "Portfolio", value: "https://example.com" },
    { name: "Portfolio", value: "https://example.com" },
  ]);
  assert.equal(count, 1);
  assert.equal(service.all.length, 2);

  await service.remove(first.id);
  assert.equal(service.all.length, 1);
  assert.equal(repository.entries.length, 1);
});

test("moves an item to a relative position and persists its order", async () => {
  const repository = new MemoryEntryRepository();
  const service = new EntryService(repository);
  await service.initialize();
  await service.add("First", "one");
  await service.add("Second", "two");
  await service.add("Third", "three");
  const first = service.all.find((entry) => entry.name === "First");
  assert.ok(first);

  const third = service.all.find((entry) => entry.name === "Third");
  assert.ok(third);
  await service.moveRelative(first.id, third.id, "after");
  assert.deepEqual(
    service.all.map((entry) => entry.name),
    ["Third", "First", "Second"],
  );

  const reopened = new EntryService(repository);
  await reopened.initialize();
  assert.deepEqual(
    reopened.all.map((entry) => entry.name),
    ["Third", "First", "Second"],
  );
});

test("caps free additions and imports while preserving an oversized vault", async () => {
  const repository = new MemoryEntryRepository();
  const service = new EntryService(repository);
  await service.initialize();
  const initial = Array.from({ length: 49 }, (_, index) => ({
    name: `Entry ${index}`,
    value: `Value ${index}`,
  }));
  await service.import(initial, 50);
  await assert.rejects(service.import([
    { name: "One", value: "one" },
    { name: "Two", value: "two" },
  ], 50), /50 saved items/);
  assert.equal(repository.entries.length, 49);
  assert.equal(await service.import([initial[0], { name: "New", value: "new" }], 50), 1);
  await assert.rejects(service.add("Over the cap", "value", [], 50), /50 saved items/);
  await service.add("Paid entry", "value");
  await service.update(service.all[0].id, "Existing entry", "edited");
  assert.equal(await service.import(initial, 50), 0);
  assert.equal(repository.entries.length, 51);
});
