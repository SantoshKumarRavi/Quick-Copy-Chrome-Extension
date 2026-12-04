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
  private finalTranscript = "";
  private interimTranscript = "";
  private restartTimer: number | undefined;

  constructor(private readonly callbacks: VoiceSearchCallbacks) {}

  get isListening(): boolean {
    return this.listening || this.shouldListen;
  }

  async start(): Promise<void> {
    if (this.shouldListen || this.preparing) return;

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
    this.finalTranscript = "";
    this.interimTranscript = "";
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
      // Continuous mode plus restart-on-end keeps capture active until Stop is clicked.
      recognizer.continuous = true;
      recognizer.interimResults = true;
      recognizer.maxAlternatives = 1;
      // Never fall back to a remote speech service for voice queries.
      recognizer.processLocally = true;
      this.attachEvents(recognizer, language);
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

  stop(): void {
    if (!this.shouldListen) return;
    this.shouldListen = false;
    this.stopRequested = true;
    window.clearTimeout(this.restartTimer);
    this.recognizer?.stop();
    this.callbacks.onStatus("Stopping voice search.");
  }

  private attachEvents(
    recognizer: OnDeviceSpeechRecognizer,
    language: string,
  ): void {
    recognizer.onstart = () => {
      this.setListening(true);
      this.callbacks.onStatus("Listening. Speak to search.");
    };

    recognizer.onresult = (event) => {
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
        this.callbacks.onStatus(`Searching for ${transcript}`);
      }
    };

    recognizer.onerror = (event) => {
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
      if (this.interimTranscript) {
        this.finalTranscript = appendWords(
          this.finalTranscript,
          this.interimTranscript,
        );
        this.interimTranscript = "";
        this.emitFinalTranscript();
      }

      if (this.shouldListen && !this.receivedError) {
        this.callbacks.onStatus("Listening. Speak to search.");
        this.restartTimer = window.setTimeout(() => {
          if (!this.shouldListen) return;
          try {
            recognizer.start();
          } catch {
            this.shouldListen = false;
            this.setListening(false);
            this.callbacks.onStatus("");
            this.callbacks.onError(
              "Voice search could not resume. Click the microphone to try again.",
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
    const messages: Record<string, string> = {
      "not-allowed": "Allow microphone access in Chrome to use voice search.",
      "audio-capture": "No microphone is available.",
      "language-not-supported": `On-device voice search does not support ${language}.`,
      "service-not-allowed": "On-device voice recognition is unavailable.",
      network: "On-device voice recognition could not start.",
    };
    return messages[error] ?? "Voice search stopped unexpectedly.";
  }
}

function appendWords(existing: string, addition: string): string {
  return [existing.trim(), addition.trim()].filter(Boolean).join(" ");
}
