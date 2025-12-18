
export enum SessionState {
  IDLE = 'IDLE',
  CONNECTING = 'CONNECTING',
  ACTIVE = 'ACTIVE',
  ENDED = 'ENDED',
  ERROR = 'ERROR',
}

export interface TranscriptionTurn {
  speaker: 'user' | 'model';
  text: string;
}
