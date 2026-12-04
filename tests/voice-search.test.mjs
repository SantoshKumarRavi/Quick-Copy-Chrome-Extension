import assert from "node:assert/strict";
import test from "node:test";

import { VoiceSearchService } from "../dist/services/VoiceSearchService.js";

class MockSpeechRecognition {
  static instances = [];
  static async available() {
    return "available";
  }
  static async install() {
    return true;
  }

  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  processLocally = false;
  onstart = null;
  onresult = null;
  onerror = null;
  onend = null;
  startCount = 0;
  results = [];

  constructor() {
    MockSpeechRecognition.instances.push(this);
  }

  start() {
    this.startCount += 1;
    this.onstart?.(new Event("start"));
  }

  stop() {
    this.onend?.();
  }

  emitFinal(transcript) {
    const result = Object.assign([{ transcript }], { isFinal: true });
    this.results.push(result);
    this.onresult?.({
      resultIndex: this.results.length - 1,
      results: this.results,
    });
  }

  endUnexpectedly() {
    this.onend?.();
  }
}

globalThis.window = {
  SpeechRecognition: MockSpeechRecognition,
  setTimeout,
  clearTimeout,
};
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { language: "en-IN" },
});

test("keeps local continuous recognition alive and accumulates phrases until stopped", async () => {
  const transcripts = [];
  let latestListeningState = false;
  const service = new VoiceSearchService({
    onTranscript: (value) => transcripts.push(value),
    onStatus: () => {},
    onListeningChange: (value) => (latestListeningState = value),
    onPreparingChange: () => {},
    onError: (message) => assert.fail(message),
  });

  await service.start();
  const recognizer = MockSpeechRecognition.instances.at(-1);
  assert.equal(recognizer.continuous, true);
  assert.equal(recognizer.processLocally, true);
  recognizer.emitFinal("first phrase");
  recognizer.emitFinal("second phrase");
  assert.deepEqual(transcripts, ["first phrase", "first phrase second phrase"]);

  recognizer.endUnexpectedly();
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(recognizer.startCount, 2);
  assert.equal(service.isListening, true);
  assert.equal(latestListeningState, true);

  service.stop();
  assert.equal(service.isListening, false);
  assert.equal(latestListeningState, false);
});
