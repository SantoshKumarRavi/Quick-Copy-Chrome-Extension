interface VoiceSearchCallbacks {
  readonly onTranscript: (transcript: string) => void;
  readonly onStatus: (status: string) => void;
  readonly onListeningChange: (isListening: boolean) => void;
  readonly onPreparingChange: (isPreparing: boolean) => void;
  readonly onError: (message: string) => void;
}

export class VoiceSearchService {
  private recognizer: OnDeviceSpeechRecognizer | null = null;
  private listening = false;
  private preparing = false;
  private stopRequested = false;
  private receivedResult = false;
  private receivedError = false;

  constructor(private readonly callbacks: VoiceSearchCallbacks) {}

  get isListening(): boolean {
    return this.listening;
  }

  async start(): Promise<void> {
    if (this.listening || this.preparing) return;

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition)
      throw new Error("Voice search is not supported in this Chrome version.");

    const recognizer = new Recognition();
    if (
      !("processLocally" in recognizer) ||
      typeof Recognition.available !== "function" ||
      typeof Recognition.install !== "function"
    ) {
      throw new Error("On-device voice search needs a newer Chrome version.");
    }

    const language = navigator.language || "en-US";
    this.recognizer = recognizer;
    this.preparing = true;
    this.stopRequested = false;
    this.receivedResult = false;
    this.receivedError = false;
    this.callbacks.onPreparingChange(true);
    this.callbacks.onStatus("Preparing on-device voice search…");

    try {
      let availability = await Recognition.available({
        langs: [language],
        processLocally: true,
      });
      if (availability === "downloadable" || availability === "downloading") {
        this.callbacks.onStatus("Downloading the on-device language pack…");
        const installed = await Recognition.install({
          langs: [language],
          processLocally: true,
        });
        if (!installed)
          throw new Error(
            "Chrome could not install the on-device language pack.",
          );
        availability = await Recognition.available({
          langs: [language],
          processLocally: true,
        });
      }

      if (availability !== "available") {
        throw new Error(
          `On-device voice search is unavailable for ${language}.`,
        );
      }

      recognizer.lang = language;
      recognizer.continuous = false;
      recognizer.interimResults = true;
      recognizer.maxAlternatives = 1;
      // Never fall back to a remote speech service for voice queries.
      recognizer.processLocally = true;
      this.attachEvents(recognizer, language);
      recognizer.start();
    } finally {
      this.preparing = false;
      this.callbacks.onPreparingChange(false);
    }
  }

  stop(): void {
    if (!this.listening) return;
    this.stopRequested = true;
    this.recognizer?.stop();
    this.callbacks.onStatus("Stopping voice search.");
  }

  private attachEvents(
    recognizer: OnDeviceSpeechRecognizer,
    language: string,
  ): void {
    recognizer.onstart = () => {
      this.listening = true;
      this.callbacks.onListeningChange(true);
      this.callbacks.onStatus("Listening. Speak to search.");
    };

    recognizer.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (!transcript) return;

      this.receivedResult = true;
      this.callbacks.onTranscript(transcript);
      this.callbacks.onStatus(`Searching for ${transcript}`);
    };

    recognizer.onerror = (event) => {
      this.receivedError = true;
      this.listening = false;
      this.callbacks.onListeningChange(false);
      if (event.error !== "aborted")
        this.callbacks.onError(this.messageFor(event.error, language));
    };

    recognizer.onend = () => {
      const noSpeech =
        !this.receivedResult && !this.receivedError && !this.stopRequested;
      this.listening = false;
      this.callbacks.onListeningChange(false);
      this.callbacks.onStatus("");
      if (noSpeech) this.callbacks.onError("No speech detected. Try again.");
    };
  }

  private messageFor(error: string, language: string): string {
    const messages: Record<string, string> = {
      "not-allowed": "Allow microphone access in Chrome to use voice search.",
      "audio-capture": "No microphone is available.",
      "language-not-supported": `On-device voice search does not support ${language}.`,
      "service-not-allowed": "On-device voice recognition is unavailable.",
      "no-speech": "No speech detected. Try again.",
    };
    return messages[error] ?? "Voice search stopped unexpectedly.";
  }
}
