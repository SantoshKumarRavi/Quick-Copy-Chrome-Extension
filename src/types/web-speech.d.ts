interface OnDeviceSpeechAlternative {
  readonly transcript: string;
}

interface OnDeviceSpeechResult {
  readonly 0: OnDeviceSpeechAlternative;
  readonly length: number;
  readonly isFinal: boolean;
}

interface OnDeviceSpeechResultEvent extends Event {
  readonly resultIndex: number;
  readonly results: ArrayLike<OnDeviceSpeechResult>;
}

interface OnDeviceSpeechErrorEvent extends Event {
  readonly error: string;
}

interface OnDeviceSpeechRecognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally: boolean;
  onstart: ((event: Event) => void) | null;
  onresult: ((event: OnDeviceSpeechResultEvent) => void) | null;
  onerror: ((event: OnDeviceSpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface OnDeviceSpeechRecognitionConstructor {
  new (): OnDeviceSpeechRecognizer;
  available(options: {
    readonly langs: readonly string[];
    readonly processLocally: boolean;
  }): Promise<string>;
  install(options: {
    readonly langs: readonly string[];
    readonly processLocally: boolean;
  }): Promise<boolean>;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: OnDeviceSpeechRecognitionConstructor;
  webkitSpeechRecognition?: OnDeviceSpeechRecognitionConstructor;
}
