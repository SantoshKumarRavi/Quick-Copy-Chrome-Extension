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
  private shouldListen = false;
  private stopRequested = false;
  private receivedResult = false;
  private receivedError = false;
  private discardResults = false;
  private finalTranscript = "";
  private interimTranscript = "";
  private sessionId = 0;
  private restartTimer: number | undefined;

  constructor(
    private readonly callbacks: VoiceSearchCallbacks,
    private readonly mode: "search" | "transcription" = "search",
  ) {}

  get isListening(): boolean {
    return this.listening || this.shouldListen;
  }

  async start(): Promise<void> {
    if (this.shouldListen || this.preparing) return;

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition)
      throw new Error(
        `${this.activityName} is not supported in this Chrome version.`,
      );

    const recognizer = new Recognition();
    if (
      !("processLocally" in recognizer) ||
      typeof Recognition.available !== "function" ||
      typeof Recognition.install !== "function"
    ) {
      throw new Error(
        `On-device ${this.activityName} needs a newer Chrome version.`,
      );
    }

    const language = navigator.language || "en-US";
    const sessionId = ++this.sessionId;
    this.recognizer = recognizer;
    this.preparing = true;
    this.stopRequested = false;
    this.receivedResult = false;
    this.receivedError = false;
    this.discardResults = false;
    this.finalTranscript = "";
    this.interimTranscript = "";
    this.callbacks.onPreparingChange(true);
    this.callbacks.onStatus(`Preparing on-device ${this.activityName}…`);

    try {
      let availability = await Recognition.available({
        langs: [language],
        processLocally: true,
      });
      if (availability === "downloadable" || availability === "downloading") {
        this.callbacks.onStatus(
          `Downloading the on-device language pack for ${this.activityName}…`,
        );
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
          `On-device ${this.activityName} is unavailable for ${language}.`,
        );
      }

      if (this.stopRequested) {
        this.callbacks.onStatus("");
        return;
      }

      recognizer.lang = language;
      // Continuous mode plus restart-on-end keeps capture active until Stop is clicked.
      recognizer.continuous = true;
      recognizer.interimResults = true;
      recognizer.maxAlternatives = 1;
      // Never fall back to a remote speech service for voice queries.
      recognizer.processLocally = true;
      this.attachEvents(recognizer, language, sessionId);
      this.shouldListen = true;
      recognizer.start();
    } catch (error) {
      this.shouldListen = false;
      this.setListening(false);
      this.callbacks.onStatus("");
      throw error;
    } finally {
      this.preparing = false;
      this.callbacks.onPreparingChange(false);
    }
  }

  stop(discardPendingResults = false): void {
    if (!this.shouldListen && !this.preparing) return;
    this.shouldListen = false;
    this.stopRequested = true;
    if (discardPendingResults) {
      this.discardResults = true;
      this.finalTranscript = "";
      this.interimTranscript = "";
      this.setListening(false);
      this.callbacks.onStatus("");
    }
    if (this.preparing) {
      if (!discardPendingResults)
        this.callbacks.onStatus(`Stopping ${this.activityName}.`);
      return;
    }
    window.clearTimeout(this.restartTimer);
    this.recognizer?.stop();
    if (!discardPendingResults)
      this.callbacks.onStatus(`Stopping ${this.activityName}.`);
  }

  private attachEvents(
    recognizer: OnDeviceSpeechRecognizer,
    language: string,
    sessionId: number,
  ): void {
    recognizer.onstart = () => {
      if (sessionId !== this.sessionId) return;
      this.setListening(true);
      this.callbacks.onStatus(`Listening. Speak to ${this.verb}.`);
    };

    recognizer.onresult = (event) => {
      if (sessionId !== this.sessionId || this.discardResults) return;
      this.receivedResult = true;
      this.interimTranscript = "";

      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        const result = event.results[index];
        const words = result?.[0]?.transcript.trim();
        if (!words) continue;

        if (result.isFinal)
          this.finalTranscript = appendWords(this.finalTranscript, words);
        else
          this.interimTranscript = appendWords(this.interimTranscript, words);
      }

      const transcript = appendWords(
        this.finalTranscript,
        this.interimTranscript,
      );
      if (transcript) {
        this.callbacks.onTranscript(transcript);
        this.callbacks.onStatus(
          this.mode === "search"
            ? `Searching for ${transcript}`
            : "Transcribing speech…",
        );
      }
    };

    recognizer.onerror = (event) => {
      if (sessionId !== this.sessionId) return;
      // A no-speech event is a normal pause. The end handler restarts capture.
      if (event.error === "no-speech") return;
      if (event.error === "aborted" && this.stopRequested) return;

      this.receivedError = true;
      this.shouldListen = false;
      this.setListening(false);
      this.callbacks.onStatus("");
      this.callbacks.onError(this.messageFor(event.error, language));
    };

    recognizer.onend = () => {
      if (sessionId !== this.sessionId) return;
      if (this.interimTranscript && !this.discardResults) {
        this.finalTranscript = appendWords(
          this.finalTranscript,
          this.interimTranscript,
        );
        this.interimTranscript = "";
        this.emitFinalTranscript();
      }

      if (this.shouldListen && !this.receivedError) {
        this.callbacks.onStatus(`Listening. Speak to ${this.verb}.`);
        this.restartTimer = window.setTimeout(() => {
          if (sessionId !== this.sessionId || !this.shouldListen) return;
          try {
            recognizer.start();
          } catch {
            this.shouldListen = false;
            this.setListening(false);
            this.callbacks.onStatus("");
            this.callbacks.onError(
              `${this.activityName} could not resume. Click the microphone to try again.`,
            );
          }
        }, 250);
        return;
      }

      this.setListening(false);
      this.callbacks.onStatus("");
      if (!this.receivedResult && !this.receivedError && !this.stopRequested) {
        this.callbacks.onError("No speech detected. Try again.");
      }
    };
  }

  private emitFinalTranscript(): void {
    if (this.finalTranscript) this.callbacks.onTranscript(this.finalTranscript);
  }

  private setListening(isListening: boolean): void {
    this.listening = isListening;
    this.callbacks.onListeningChange(isListening);
  }

  private messageFor(error: string, language: string): string {
    const activity = this.activityName;
    const messages: Record<string, string> = {
      "not-allowed": "Allow microphone access in Chrome to use voice search.",
      "audio-capture": "No microphone is available.",
      "language-not-supported": `On-device ${activity} does not support ${language}.`,
      "service-not-allowed": "On-device voice recognition is unavailable.",
      network: "On-device voice recognition could not start.",
    };
    if (error === "not-allowed" && this.mode === "transcription")
      return "Allow microphone access in Chrome to use voice transcription.";
    return messages[error] ?? `${activity} stopped unexpectedly.`;
  }

  private get activityName(): string {
    return this.mode === "search" ? "voice search" : "voice transcription";
  }

  private get verb(): string {
    return this.mode === "search" ? "search" : "transcribe";
  }
}

function appendWords(existing: string, addition: string): string {
  return [existing.trim(), addition.trim()].filter(Boolean).join(" ");
}
