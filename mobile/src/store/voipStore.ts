import { create } from 'zustand';
import { sipEngine } from '@/voip/sipEngine';
import { SipConfigResponse } from '@/types';

export type ActiveCallState = {
  id: string;
  direction: 'in' | 'out';
  state: 'ringing' | 'connecting' | 'connected' | 'held';
  mode: 'sip' | 'ami' | 'tel';
  remoteNumber: string;
  remoteName?: string;
  patientId?: string;
  leadId?: string;
  startedAt: number;
  connectedAt?: number;
  muted: boolean;
  speaker: boolean;
  onHold: boolean;
  minimized: boolean;
};

type VoipStore = {
  sipConfig: SipConfigResponse | null;
  registrationState: 'idle' | 'registering' | 'registered' | 'unavailable' | 'error';
  registrationError: string | null;
  activeCall: ActiveCallState | null;
  dialerOpen: boolean;
  dialerPreset: string;

  initVoip: () => Promise<void>;
  shutdownVoip: () => Promise<void>;
  openDialer: (preset?: string) => void;
  closeDialer: () => void;
  startCall: (params: {
    number: string;
    name?: string;
    patientId?: string;
    leadId?: string;
    preferMode?: 'sip' | 'ami' | 'tel';
  }) => Promise<void>;
  answerCall: () => Promise<void>;
  hangupCall: () => Promise<void>;
  toggleMute: () => void;
  toggleSpeaker: () => void;
  toggleHold: () => Promise<void>;
  sendDtmf: (digit: string) => void;
  setMinimized: (minimized: boolean) => void;
};

export const useVoipStore = create<VoipStore>((set, get) => ({
  sipConfig: null,
  registrationState: 'idle',
  registrationError: null,
  activeCall: null,
  dialerOpen: false,
  dialerPreset: '',

  initVoip: async () => {
    const cfg = await sipEngine.init({
      onRegistrationChange: (registrationState, error) => {
        set({ registrationState, registrationError: error || null });
      },
      onIncomingCall: ({ remoteNumber, remoteName }) => {
        set({
          activeCall: {
            id: `in-${Date.now()}`,
            direction: 'in',
            state: 'ringing',
            mode: 'sip',
            remoteNumber,
            remoteName,
            startedAt: Date.now(),
            muted: false,
            speaker: false,
            onHold: false,
            minimized: false,
          },
        });
      },
      onCallStateChange: (nextState) => {
        if (nextState === 'ended') {
          set({ activeCall: null });
          return;
        }
        set((prev) => {
          if (!prev.activeCall) return prev;
          return {
            activeCall: {
              ...prev.activeCall,
              state: nextState,
              connectedAt:
                nextState === 'connected' && !prev.activeCall.connectedAt
                  ? Date.now()
                  : prev.activeCall.connectedAt,
            },
          };
        });
      },
    });
    set({ sipConfig: cfg });
  },

  shutdownVoip: async () => {
    await sipEngine.shutdown();
    set({ registrationState: 'idle', activeCall: null, sipConfig: null });
  },

  openDialer: (preset = '') => set({ dialerOpen: true, dialerPreset: preset }),
  closeDialer: () => set({ dialerOpen: false }),

  startCall: async ({ number, name, patientId, leadId, preferMode }) => {
    const mode = await sipEngine.dial(number, preferMode);
    if (mode === 'tel') {
      // OS phone app takes over
      return;
    }
    set({
      dialerOpen: false,
      activeCall: {
        id: `out-${Date.now()}`,
        direction: 'out',
        state: mode === 'ami' ? 'ringing' : 'connecting',
        mode,
        remoteNumber: number,
        remoteName: name,
        patientId,
        leadId,
        startedAt: Date.now(),
        muted: false,
        speaker: false,
        onHold: false,
        minimized: false,
      },
    });
    if (mode === 'ami') {
      // AMI bridges on the user's deskphone/extension, auto-dismiss overlay banner after a short period
      setTimeout(() => {
        set((prev) => (prev.activeCall?.mode === 'ami' ? { activeCall: null } : prev));
      }, 10_000);
    }
  },

  answerCall: async () => {
    await sipEngine.answer();
    set((prev) =>
      prev.activeCall
        ? { activeCall: { ...prev.activeCall, state: 'connected', connectedAt: Date.now() } }
        : prev
    );
  },

  hangupCall: async () => {
    await sipEngine.hangup();
    set({ activeCall: null });
  },

  toggleMute: () => {
    const call = get().activeCall;
    if (!call) return;
    const next = !call.muted;
    sipEngine.setMuted(next);
    set({ activeCall: { ...call, muted: next } });
  },

  toggleSpeaker: () => {
    const call = get().activeCall;
    if (!call) return;
    const next = !call.speaker;
    sipEngine.setSpeaker(next);
    set({ activeCall: { ...call, speaker: next } });
  },

  toggleHold: async () => {
    const call = get().activeCall;
    if (!call) return;
    const next = !call.onHold;
    await sipEngine.setHold(next);
    set({ activeCall: { ...call, onHold: next, state: next ? 'held' : 'connected' } });
  },

  sendDtmf: (digit) => {
    sipEngine.sendDtmf(digit);
  },

  setMinimized: (minimized) => {
    set((prev) => (prev.activeCall ? { activeCall: { ...prev.activeCall, minimized } } : prev));
  },
}));
