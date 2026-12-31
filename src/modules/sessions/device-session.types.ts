import type { ContentItem } from '../content/content-catalog.service.js';

/** One per visit (SMART launch). The ONLY record holding the patient + encounter IDs. */
export interface EncounterSession {
  id: string;
  bffSessionId: string;
  patient: string;
  encounter?: string;
  provider?: string;
  createdAt: number;
}

/** One per screen used in a visit; opened by the first push to that screen. */
export interface DeviceSession {
  id: string;
  encounterSessionId: string;
  deviceSerial: string;
  room: string;
  state: 'active' | 'ended';
  /** Goes up on every change. Per screen and never reused, so (sessionId, version) is always unique. */
  version: number;
  contentItemId?: string;
  ackedVersion?: number; // last version the screen confirmed it applied
  startedAt: number;
  endedAt?: number;
  endReason?: 'end-button' | 'timeout' | 'chart-closed';
}

/** What a screen fetches. Content refs only: no patient, no encounter, no provider. */
export interface DeviceState {
  state: 'session' | 'passive';
  version: number;
  sessionId?: string;
  content?: Pick<ContentItem, 'id' | 'type' | 'title' | 'url' | 'body'>;
}

/** The doorbell: tiny, no data. The screen fetches DeviceState itself. */
export interface Doorbell {
  sessionId?: string;
  version: number;
  state: 'session' | 'passive';
}
