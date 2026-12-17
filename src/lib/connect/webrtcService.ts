/**
 * Production WebRTC Voice & Video Calling Engine for STREAKLOOP
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { CallSession, CallType, CallStatus, CallHistoryItem } from './connectTypes';
import { logFirestoreRead, logFirestoreWrite } from '../firestoreLogger';

// Public Google STUN servers
export const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

const LOCAL_CALL_HISTORY_KEY = 'streak_local_call_history';

export function getLocalCallHistory(): CallHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_CALL_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalCallHistory(records: CallHistoryItem[]): void {
  try {
    const trimmed = records.slice(0, 50);
    localStorage.setItem(LOCAL_CALL_HISTORY_KEY, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('LocalStorage call history error:', err);
  }
}

export async function logCallHistory(record: Omit<CallHistoryItem, 'id'>): Promise<void> {
  const historyId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const item: CallHistoryItem = {
    ...record,
    id: historyId,
  };

  // 1. Save locally
  const current = getLocalCallHistory();
  saveLocalCallHistory([item, ...current]);

  // 2. Persist to Firestore
  try {
    const docRef = doc(db, 'call_history', historyId);
    logFirestoreWrite('webrtcService:logCallHistory', `call_history/${historyId}`, 'set');
    await setDoc(docRef, {
      ...item,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Failed to persist call history to cloud:', err);
  }
}

/**
 * Realtime listener for incoming ringing calls directed to current user
 */
export function subscribeIncomingCalls(
  userUid: string,
  onCall: (call: CallSession | null) => void
): Unsubscribe {
  const callsCol = collection(db, 'calls');
  const q = query(
    callsCol,
    where('receiverUid', '==', userUid),
    where('status', '==', 'ringing'),
    limit(1)
  );

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onCall(null);
        return;
      }
      const callDoc = snap.docs[0];
      onCall({ id: callDoc.id, ...callDoc.data() } as CallSession);
    },
    (err) => {
      console.warn('Incoming calls listener error:', err);
      onCall(null);
    }
  );
}

/**
 * Realtime listener for a specific active call session
 */
export function subscribeCallSession(
  callId: string,
  onUpdate: (call: CallSession | null) => void
): Unsubscribe {
  const callRef = doc(db, 'calls', callId);

  return onSnapshot(
    callRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate({ id: snap.id, ...snap.data() } as CallSession);
    },
    (err) => {
      console.warn(`Call session ${callId} listener error:`, err);
      onUpdate(null);
    }
  );
}

export interface WebRTCConnectionHandle {
  peerConnection: RTCPeerConnection;
  localStream: MediaStream | null;
  cleanup: () => void;
}

/**
 * Request Media Permissions & Stream
 */
export async function getMediaStream(
  type: CallType,
  facingMode: 'user' | 'environment' = 'user'
): Promise<{ stream: MediaStream | null; error?: string }> {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return { stream: null, error: 'WebRTC media devices are not supported by this browser.' };
    }

    const constraints: MediaStreamConstraints = {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video:
        type === 'video'
          ? {
              facingMode: { ideal: facingMode },
              width: { ideal: 640 },
              height: { ideal: 480 },
              frameRate: { max: 30 },
            }
          : false,
    };

    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    return { stream };
  } catch (err: any) {
    let msg = 'Failed to access camera/microphone.';
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      msg = `${type === 'video' ? 'Camera and microphone' : 'Microphone'} permission was denied. Please allow permissions in your browser.`;
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      msg = 'No microphone or camera device found.';
    } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      msg = 'Hardware device is currently in use by another application.';
    }
    return { stream: null, error: msg };
  }
}

/**
 * Initiates an Outgoing Call (Caller side)
 */
export async function initiateCall(params: {
  caller: { uid: string; username: string; displayName: string; avatarUrl?: string };
  receiver: { uid: string; username: string; displayName: string; avatarUrl?: string };
  type: CallType;
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
}): Promise<{ callId: string; handle: WebRTCConnectionHandle }> {
  const callId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const callRef = doc(db, 'calls', callId);

  const pc = new RTCPeerConnection(ICE_SERVERS);

  // Add local tracks to peer connection
  params.localStream.getTracks().forEach((track) => {
    pc.addTrack(track, params.localStream);
  });

  // Handle incoming remote tracks
  const remoteStream = new MediaStream();
  pc.ontrack = (event) => {
    event.streams[0].getTracks().forEach((track) => {
      remoteStream.addTrack(track);
    });
    params.onRemoteStream(remoteStream);
  };

  pc.onconnectionstatechange = () => {
    params.onConnectionStateChange(pc.connectionState);
  };

  // Collect ICE candidates and buffer
  const callerCandidates: RTCIceCandidateInit[] = [];
  pc.onicecandidate = async (event) => {
    if (event.candidate) {
      const cand = event.candidate.toJSON();
      callerCandidates.push(cand);
      try {
        await updateDoc(callRef, { callerCandidates });
      } catch (e) {
        // Document may not be created yet; will be written on initial setDoc
      }
    }
  };

  // Create WebRTC Offer
  const offer = await pc.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: params.type === 'video',
  });
  await pc.setLocalDescription(offer);

  const sessionData: CallSession = {
    id: callId,
    callerUid: params.caller.uid,
    callerUsername: params.caller.username,
    callerDisplayName: params.caller.displayName,
    callerAvatarUrl: params.caller.avatarUrl || '',
    receiverUid: params.receiver.uid,
    receiverUsername: params.receiver.username,
    receiverDisplayName: params.receiver.displayName,
    receiverAvatarUrl: params.receiver.avatarUrl || '',
    type: params.type,
    status: 'ringing',
    offer: { type: offer.type, sdp: offer.sdp },
    callerCandidates: [],
    receiverCandidates: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  logFirestoreWrite('webrtcService:initiateCall', `calls/${callId}`, 'set');
  await setDoc(callRef, sessionData);

  // Listen for Callee's Answer and Candidates
  let hasSetRemoteAnswer = false;
  const unsub = onSnapshot(callRef, async (snap) => {
    if (!snap.exists()) return;
    const data = snap.data() as CallSession;

    // Set Answer
    if (data.answer && !hasSetRemoteAnswer && pc.signalingState !== 'stable') {
      try {
        const remoteDesc = new RTCSessionDescription(data.answer);
        await pc.setRemoteDescription(remoteDesc);
        hasSetRemoteAnswer = true;
      } catch (err) {
        console.warn('Set remote description error:', err);
      }
    }

    // Add Callee ICE candidates
    if (data.receiverCandidates && data.receiverCandidates.length > 0) {
      for (const cand of data.receiverCandidates) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // Ignore candidate duplicate/race
        }
      }
    }
  });

  const cleanup = () => {
    unsub();
    pc.close();
    params.localStream.getTracks().forEach((t) => t.stop());
    remoteStream.getTracks().forEach((t) => t.stop());
  };

  return {
    callId,
    handle: {
      peerConnection: pc,
      localStream: params.localStream,
      cleanup,
    },
  };
}

/**
 * Answers an Incoming Call (Callee side)
 */
export async function answerCall(params: {
  callId: string;
  localStream: MediaStream;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
}): Promise<WebRTCConnectionHandle> {
  const callRef = doc(db, 'calls', params.callId);
  const snap = await getDoc(callRef);
  if (!snap.exists()) {
    throw new Error('Call session not found.');
  }

  const callData = snap.data() as CallSession;
  if (!callData.offer) {
    throw new Error('Call session has no SDP offer.');
  }

  const pc = new RTCPeerConnection(ICE_SERVERS);

  // Add callee's local tracks
  params.localStream.getTracks().forEach((track) => {
    pc.addTrack(track, params.localStream);
  });

  const remoteStream = new MediaStream();
  pc.ontrack = (event) => {
    event.streams[0].getTracks().forEach((track) => {
      remoteStream.addTrack(track);
    });
    params.onRemoteStream(remoteStream);
  };

  pc.onconnectionstatechange = () => {
    params.onConnectionStateChange(pc.connectionState);
  };

  // Collect Callee candidates
  const receiverCandidates: RTCIceCandidateInit[] = [];
  pc.onicecandidate = async (event) => {
    if (event.candidate) {
      receiverCandidates.push(event.candidate.toJSON());
      try {
        await updateDoc(callRef, { receiverCandidates });
      } catch (err) {
        console.warn('Receiver candidate save error:', err);
      }
    }
  };

  // Set Remote Offer
  await pc.setRemoteDescription(new RTCSessionDescription(callData.offer));

  // Add Caller candidates that arrived before answer
  if (callData.callerCandidates && callData.callerCandidates.length > 0) {
    for (const cand of callData.callerCandidates) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {}
    }
  }

  // Create Callee Answer
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  // Update Call doc with Answer and connected status
  logFirestoreWrite('webrtcService:answerCall', `calls/${params.callId}`, 'update');
  await updateDoc(callRef, {
    answer: { type: answer.type, sdp: answer.sdp },
    status: 'connected',
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Listen for late caller candidates
  const unsub = onSnapshot(callRef, async (s) => {
    if (!s.exists()) return;
    const latest = s.data() as CallSession;
    if (latest.callerCandidates && latest.callerCandidates.length > 0) {
      for (const cand of latest.callerCandidates) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {}
      }
    }
  });

  const cleanup = () => {
    unsub();
    pc.close();
    params.localStream.getTracks().forEach((t) => t.stop());
    remoteStream.getTracks().forEach((t) => t.stop());
  };

  return {
    peerConnection: pc,
    localStream: params.localStream,
    cleanup,
  };
}

/**
 * End or reject a call session
 */
export async function terminateCall(
  callId: string,
  newStatus: 'ended' | 'rejected' | 'missed',
  durationSeconds: number = 0
): Promise<void> {
  const callRef = doc(db, 'calls', callId);
  try {
    logFirestoreWrite('webrtcService:terminateCall', `calls/${callId}`, 'update');
    await updateDoc(callRef, {
      status: newStatus,
      durationSeconds,
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Terminate call note:', err);
  }
}
