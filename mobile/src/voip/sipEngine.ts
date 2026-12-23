import { Linking } from 'react-native';
import {
  Invitation,
  Inviter,
  Registerer,
  Session,
  SessionState,
  UserAgent,
} from 'sip.js';
import { clinicApi } from '@/api/client';
import { SipConfigResponse } from '@/types';

type SipCallbacks = {
  onRegistrationChange: (
    state: 'idle' | 'registering' | 'registered' | 'unavailable' | 'error',
    error?: string | null
  ) => void;
  onIncomingCall: (info: { remoteNumber: string; remoteName?: string }) => void;
  onCallStateChange: (state: 'ringing' | 'connecting' | 'connected' | 'held' | 'ended') => void;
};

// Optional native WebRTC / audio bridge (present in EAS Development Build)
function optionalRequire(moduleName: string): any | null {
  try {
    const dynamicRequire =
      (globalThis as any).__non_webpack_require__ || (globalThis as any).require;
    return typeof dynamicRequire === 'function' ? dynamicRequire(moduleName) : null;
  } catch {
    return null;
  }
}

function tryLoadNativeWebRTC(): boolean {
  const webrtc = optionalRequire('react-native-webrtc');
  if (webrtc?.registerGlobals) {
    webrtc.registerGlobals();
    return true;
  }
  return false;
}

function tryGetInCallManager(): any | null {
  const mod = optionalRequire('react-native-incall-manager');
  return mod?.default || mod || null;
}

class OklivaSipEngine {
  private ua: UserAgent | null = null;
  private registerer: Registerer | null = null;
  private currentSession: Session | null = null;
  private config: SipConfigResponse | null = null;
  private callbacks: SipCallbacks | null = null;
  private hasWebRtcGlobals = false;
  private activeMode: 'sip' | 'ami' | 'tel' | null = null;

  get hasNativeSipSupport() {
    return Boolean(this.hasWebRtcGlobals && this.ua && this.config?.configured);
  }

  async init(callbacks: SipCallbacks): Promise<SipConfigResponse | null> {
    this.callbacks = callbacks;
    let cfg: SipConfigResponse | null = null;
    try {
      const res = await clinicApi.get('/telephony/sip-config');
      cfg = (res.data?.data || null) as SipConfigResponse | null;
      this.config = cfg;
    } catch {
      callbacks.onRegistrationChange('unavailable');
      return null;
    }

    if (!cfg?.configured || !cfg.wssUrl || !cfg.sipDomain || !cfg.sipExtension) {
      callbacks.onRegistrationChange('unavailable');
      return cfg;
    }

    this.hasWebRtcGlobals =
      typeof (globalThis as any).RTCPeerConnection !== 'undefined' || tryLoadNativeWebRTC();

    if (!this.hasWebRtcGlobals) {
      callbacks.onRegistrationChange('unavailable', 'WebRTC native modülü bu buildde aktif değil');
      return cfg;
    }

    try {
      callbacks.onRegistrationChange('registering');
      const uri = UserAgent.makeURI(`sip:${cfg.sipUsername || cfg.sipExtension}@${cfg.sipDomain}`);
      if (!uri) throw new Error('Geçersiz SIP URI');

      const ua = new UserAgent({
        uri,
        authorizationUsername: cfg.sipUsername || cfg.sipExtension,
        authorizationPassword: cfg.sipPassword || undefined,
        displayName: cfg.displayName || cfg.sipExtension,
        transportOptions: {
          server: cfg.wssUrl,
        },
        sessionDescriptionHandlerFactoryOptions: {
          peerConnectionConfiguration: {
            iceServers: cfg.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }],
          },
        },
        delegate: {
          onInvite: (invitation: Invitation) => {
            this.currentSession = invitation;
            this.activeMode = 'sip';
            this.bindSession(invitation);
            const fromUser = invitation.remoteIdentity?.uri?.user || 'Bilinmiyor';
            const displayName = invitation.remoteIdentity?.displayName || undefined;
            this.callbacks?.onIncomingCall({ remoteNumber: fromUser, remoteName: displayName });
            this.callbacks?.onCallStateChange('ringing');
          },
        },
      });

      this.ua = ua;
      await ua.start();
      const registerer = new Registerer(ua);
      this.registerer = registerer;
      await registerer.register();
      callbacks.onRegistrationChange('registered');
    } catch (err) {
      callbacks.onRegistrationChange(
        'error',
        err instanceof Error ? err.message : 'SIP kaydı başarısız'
      );
    }

    return cfg;
  }

  private bindSession(session: Session) {
    const inCall = tryGetInCallManager();
    session.stateChange.addListener((state) => {
      if (state === SessionState.Establishing) {
        this.callbacks?.onCallStateChange('connecting');
      } else if (state === SessionState.Established) {
        inCall?.start?.({ media: 'audio' });
        this.callbacks?.onCallStateChange('connected');
      } else if (state === SessionState.Terminated) {
        inCall?.stop?.();
        this.currentSession = null;
        this.activeMode = null;
        this.callbacks?.onCallStateChange('ended');
      }
    });
  }

  async dial(
    rawNumber: string,
    preferMode?: 'sip' | 'ami' | 'tel'
  ): Promise<'sip' | 'ami' | 'tel'> {
    const clean = rawNumber.replace(/[^\d+*#]/g, '');
    if (!clean) throw new Error('Geçerli bir numara girin.');

    const wantSip = preferMode ? preferMode === 'sip' : true;
    if (wantSip && this.hasNativeSipSupport && this.ua && this.config?.sipDomain) {
      const target = UserAgent.makeURI(`sip:${clean}@${this.config.sipDomain}`);
      if (!target) throw new Error('Hedef SIP adresi oluşturulamadı');
      const inviter = new Inviter(this.ua, target, {
        sessionDescriptionHandlerOptions: {
          constraints: { audio: true, video: false },
        },
      });
      this.currentSession = inviter;
      this.activeMode = 'sip';
      this.bindSession(inviter);
      await inviter.invite();
      return 'sip';
    }

    const wantAmi = preferMode === 'ami' || (!preferMode && this.config?.fallbackClickToCall);
    if (wantAmi && this.config?.sipExtension) {
      await clinicApi.post('/telephony/calls/outbound', {
        toNumber: clean,
        extension: this.config.sipExtension,
      });
      this.activeMode = 'ami';
      return 'ami';
    }

    await Linking.openURL(`tel:${clean}`);
    this.activeMode = 'tel';
    return 'tel';
  }

  async answer() {
    if (this.currentSession instanceof Invitation) {
      await this.currentSession.accept({
        sessionDescriptionHandlerOptions: {
          constraints: { audio: true, video: false },
        },
      });
    }
  }

  async hangup() {
    const session = this.currentSession;
    this.currentSession = null;
    this.activeMode = null;
    tryGetInCallManager()?.stop?.();
    if (!session) return;
    try {
      if (session.state === SessionState.Established) {
        await session.bye();
      } else if (session instanceof Invitation && session.state === SessionState.Initial) {
        await session.reject();
      } else if (session instanceof Inviter) {
        await session.cancel();
      }
    } catch {
      // ignore teardown errors
    }
  }

  setMuted(muted: boolean) {
    try {
      const sdh: any = this.currentSession?.sessionDescriptionHandler;
      const pc: RTCPeerConnection | undefined = sdh?.peerConnection;
      pc?.getSenders?.().forEach((sender: any) => {
        if (sender.track && sender.track.kind === 'audio') {
          sender.track.enabled = !muted;
        }
      });
    } catch {
      // ignore
    }
  }

  setSpeaker(speaker: boolean) {
    tryGetInCallManager()?.setForceSpeakerphoneOn?.(speaker);
  }

  async setHold(onHold: boolean) {
    try {
      const sdh: any = this.currentSession?.sessionDescriptionHandler;
      if (sdh?.holdModifier) {
        await this.currentSession?.invite?.({
          sessionDescriptionHandlerModifiers: onHold ? [sdh.holdModifier] : [],
        } as any);
      }
    } catch {
      // ignore
    }
  }

  sendDtmf(digit: string) {
    try {
      const sdh: any = this.currentSession?.sessionDescriptionHandler;
      sdh?.sendDtmf?.(digit);
    } catch {
      // ignore
    }
  }

  async shutdown() {
    await this.hangup();
    try {
      await this.registerer?.unregister();
      await this.ua?.stop();
    } catch {
      // ignore
    }
    this.registerer = null;
    this.ua = null;
  }
}

export const sipEngine = new OklivaSipEngine();
