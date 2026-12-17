import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import {
  MessageSquare,
  Users,
  Phone,
  Flame,
  Shield,
  Search,
  Plus,
  UserPlus,
  PhoneCall,
  Video,
  Clock,
  Check,
  X,
  ChevronRight,
  Sparkles,
  Zap,
  ArrowLeft,
  UserCheck,
  Sliders,
  UserX,
  Target,
  Trophy,
  Ban,
} from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useUserProfileModal } from '../../lib/UserProfileContext';
import { triggerHaptic } from '../../lib/haptics';
import { SEO } from '../../components/seo/SEO';

// Connect Services
import {
  Conversation,
  Message,
  CallSession,
  CallType,
  CallHistoryItem,
  PublicProfile,
  UserPrivacySettings,
  DEFAULT_PRIVACY_SETTINGS,
} from '../../lib/connect/connectTypes';
import {
  subscribeUserConversations,
  subscribeConversationMessages,
  getOrCreateDirectConversation,
  getLocalConversations,
  getLocalMessages,
  sendMessage,
} from '../../lib/connect/chatService';
import {
  initiateCall,
  answerCall,
  terminateCall,
  subscribeIncomingCalls,
  subscribeCallSession,
  getMediaStream,
  getLocalCallHistory,
  logCallHistory,
  WebRTCConnectionHandle,
} from '../../lib/connect/webrtcService';
import {
  getUserPrivacySettings,
  getBlockedUserIds,
  blockUser,
  unblockUser,
} from '../../lib/connect/privacyService';
import { touchUserPresence } from '../../lib/connect/presenceService';

// Existing Services
import {
  getLocalFriends,
  getLocalFriendRequests,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
  syncFriendsFromCloud,
  syncFriendRequestsFromCloud,
  FriendRelation,
  FriendRequest,
} from '../../lib/socialService';
import { searchPeople, PublicUserProfile } from '../../lib/usernameService';
import { getLocalChallenges, Challenge } from '../../lib/challengeService';
import FriendRequestStatusBadge from '../../components/social/FriendRequestStatusBadge';

// Modals & Panels
import { ChatWindow } from '../../components/connect/ChatWindow';
import { ActiveCallOverlay } from '../../components/connect/ActiveCallOverlay';
import { IncomingCallModal } from '../../components/connect/IncomingCallModal';
import { CreateGroupModal } from '../../components/connect/CreateGroupModal';
import { GroupDetailModal } from '../../components/connect/GroupDetailModal';
import { PrivacySettingsModal } from '../../components/connect/PrivacySettingsModal';
import { ReportModal } from '../../components/connect/ReportModal';
import { ShareProgressModal } from '../../components/connect/ShareProgressModal';
import { GoogleMeetPanel } from '../../components/connect/GoogleMeetPanel';
import type { MeetSpace } from '../../lib/googleMeetService';
import GuestAuthGateModal from '../../components/auth/GuestAuthGateModal';

type ConnectTab = 'chats' | 'friends' | 'calls' | 'meet' | 'challenges' | 'privacy';

export default function ConnectPage() {
  const { user, profile, isGuest } = useAuth();
  const { openProfile } = useUserProfileModal();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Active Navigation Tab
  const [activeTab, setActiveTab] = useState<ConnectTab>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'friends' || tabParam === 'calls' || tabParam === 'meet' || tabParam === 'challenges' || tabParam === 'privacy') {
      return tabParam;
    }
    return 'chats';
  });

  // User details
  const currentUid = user?.uid || 'guest_local';
  const currentUsername = (profile?.userName || profile?.name || (user?.email ? user.email.split('@')[0] : 'user')).replace(/\s+/g, '_').toLowerCase();
  const currentDisplayName = profile?.displayName || profile?.name || user?.displayName || (user?.email ? user.email.split('@')[0] : 'User');
  const currentAvatarUrl = profile?.avatarUrl;

  const currentUserObj = {
    uid: currentUid,
    username: currentUsername,
    displayName: currentDisplayName,
    avatarUrl: currentAvatarUrl,
  };

  // State: Data
  const [conversations, setConversations] = useState<Conversation[]>(() => getLocalConversations());
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [lastConversationForShare, setLastConversationForShare] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [friends, setFriends] = useState<FriendRelation[]>(() => getLocalFriends());
  const [requests, setRequests] = useState<FriendRequest[]>(() => getLocalFriendRequests());
  const [callHistory, setCallHistory] = useState<CallHistoryItem[]>(() => getLocalCallHistory());
  const [challenges, setChallenges] = useState<Challenge[]>(() => getLocalChallenges());
  const [privacySettings, setPrivacySettings] = useState<UserPrivacySettings>(DEFAULT_PRIVACY_SETTINGS);
  const [blockedUserIds, setBlockedUserIds] = useState<Set<string>>(new Set());

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicUserProfile[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // WebRTC Call state
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [activeCallSession, setActiveCallSession] = useState<CallSession | null>(null);
  const [activeCallHandle, setActiveCallHandle] = useState<WebRTCConnectionHandle | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>('new');
  const [callFacingMode, setCallFacingMode] = useState<'user' | 'environment'>('user');

  // Modals state
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isGroupDetailOpen, setIsGroupDetailOpen] = useState(false);
  const [selectedProfileForModal, setSelectedProfileForModal] = useState<PublicProfile | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isPrivacyModalOpen, setIsPrivacyModalOpen] = useState(false);
  const [isShareProgressOpen, setIsShareProgressOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: 'user' | 'message' | 'group' | 'call'; targetId?: string; reportedUid?: string; reportedUsername?: string }>({
    type: 'user',
  });
  const [isAuthGateOpen, setIsAuthGateOpen] = useState(false);
  const [authGateFeature, setAuthGateFeature] = useState('Connect & Chat');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Touch presence on mount & sync data
  useEffect(() => {
    if (!isGuest && user?.uid) {
      touchUserPresence(user.uid);
      syncFriendsFromCloud(user.uid).then(setFriends);
      syncFriendRequestsFromCloud(user.uid).then(setRequests);
      getBlockedUserIds(user.uid).then(setBlockedUserIds);
      getUserPrivacySettings(user.uid).then(setPrivacySettings);
    }
  }, [user?.uid, isGuest]);

  // 2. Realtime listener for conversations
  useEffect(() => {
    if (isGuest || !user?.uid) return;
    const unsub = subscribeUserConversations(user.uid, (list) => {
      setConversations(list);
      // Update selected conversation reference if currently open
      if (selectedConversation) {
        const found = list.find((c) => c.id === selectedConversation.id);
        if (found) setSelectedConversation(found);
      }
    });
    return () => unsub();
  }, [user?.uid, isGuest, selectedConversation?.id]);

  // 3. Realtime listener for messages in selected conversation
  useEffect(() => {
    if (!selectedConversation) {
      setMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(selectedConversation.id, (msgs) => {
      setMessages(msgs);
    });
    return () => unsub();
  }, [selectedConversation?.id]);

  // 4. Realtime listener for incoming WebRTC ringing calls
  useEffect(() => {
    if (isGuest || !user?.uid) return;
    const unsub = subscribeIncomingCalls(user.uid, (ringingCall) => {
      setIncomingCall(ringingCall);
    });
    return () => unsub();
  }, [user?.uid, isGuest]);

  // 5. Debounced global search
  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(() => {
      searchPeople(searchQuery, currentUid)
        .then((results) => {
          setSearchResults(results);
          setIsSearching(false);
        })
        .catch(() => setIsSearching(false));
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery, currentUid]);

  // --- ACTIONS ---

  // Check guest gate
  const guardAction = (feature: string): boolean => {
    if (isGuest) {
      setAuthGateFeature(feature);
      setIsAuthGateOpen(true);
      return false;
    }
    return true;
  };

  // Open 1:1 chat with a peer
  const handleOpenDirectChat = async (peer: { uid: string; username: string; displayName: string; avatarUrl?: string }) => {
    if (!guardAction('Direct Messages')) return;
    triggerHaptic('tap');
    try {
      const conv = await getOrCreateDirectConversation(currentUserObj, peer);
      setSelectedConversation(conv);
      setSearchQuery('');
    } catch (err) {
      console.error('Failed to open chat:', err);
    }
  };

  // Initiate WebRTC Call
  const handleStartCall = async (
    type: CallType,
    peer: { uid: string; username: string; displayName: string; avatarUrl?: string }
  ) => {
    if (!guardAction('Voice & Video Calling')) return;
    triggerHaptic('tap');

    const { stream, error } = await getMediaStream(type, callFacingMode);
    if (error || !stream) {
      alert(error || 'Could not acquire microphone/camera stream.');
      return;
    }

    try {
      const { callId, handle } = await initiateCall({
        caller: currentUserObj,
        receiver: peer,
        type,
        localStream: stream,
        onRemoteStream: (rStream) => setRemoteStream(rStream),
        onConnectionStateChange: (state) => setConnectionState(state),
      });

      setActiveCallSession({
        id: callId,
        callerUid: currentUserObj.uid,
        callerUsername: currentUserObj.username,
        callerDisplayName: currentUserObj.displayName,
        callerAvatarUrl: currentUserObj.avatarUrl,
        receiverUid: peer.uid,
        receiverUsername: peer.username,
        receiverDisplayName: peer.displayName,
        receiverAvatarUrl: peer.avatarUrl,
        type,
        status: 'ringing',
        createdAt: new Date().toISOString(),
      });
      setActiveCallHandle(handle);

      // Log outgoing call history
      logCallHistory({
        userId: currentUserObj.uid,
        peerUid: peer.uid,
        peerUsername: peer.username,
        peerDisplayName: peer.displayName,
        peerAvatarUrl: peer.avatarUrl,
        direction: 'outgoing',
        type,
        status: 'completed',
        durationSeconds: 0,
        timestamp: new Date().toISOString(),
      }).then(() => setCallHistory(getLocalCallHistory()));
    } catch (err) {
      console.error('Initiate call error:', err);
      stream.getTracks().forEach((t) => t.stop());
    }
  };

  // Answer Incoming Call
  const handleAcceptIncomingCall = async () => {
    if (!incomingCall) return;
    triggerHaptic('success');

    const { stream, error } = await getMediaStream(incomingCall.type, callFacingMode);
    if (error || !stream) {
      alert(error || 'Could not acquire media devices to answer call.');
      handleDeclineIncomingCall();
      return;
    }

    try {
      const handle = await answerCall({
        callId: incomingCall.id,
        localStream: stream,
        onRemoteStream: (rStream) => setRemoteStream(rStream),
        onConnectionStateChange: (state) => setConnectionState(state),
      });

      setActiveCallSession(incomingCall);
      setActiveCallHandle(handle);
      setIncomingCall(null);

      // Log incoming call history
      logCallHistory({
        userId: currentUserObj.uid,
        peerUid: incomingCall.callerUid,
        peerUsername: incomingCall.callerUsername,
        peerDisplayName: incomingCall.callerDisplayName,
        peerAvatarUrl: incomingCall.callerAvatarUrl,
        direction: 'incoming',
        type: incomingCall.type,
        status: 'completed',
        durationSeconds: 0,
        timestamp: new Date().toISOString(),
      }).then(() => setCallHistory(getLocalCallHistory()));
    } catch (err) {
      console.error('Answer call error:', err);
      stream.getTracks().forEach((t) => t.stop());
      handleDeclineIncomingCall();
    }
  };

  // Decline Incoming Call
  const handleDeclineIncomingCall = () => {
    if (!incomingCall) return;
    triggerHaptic('warning');
    terminateCall(incomingCall.id, 'rejected');

    // Log missed call
    logCallHistory({
      userId: currentUserObj.uid,
      peerUid: incomingCall.callerUid,
      peerUsername: incomingCall.callerUsername,
      peerDisplayName: incomingCall.callerDisplayName,
      peerAvatarUrl: incomingCall.callerAvatarUrl,
      direction: 'incoming',
      type: incomingCall.type,
      status: 'missed',
      durationSeconds: 0,
      timestamp: new Date().toISOString(),
    }).then(() => setCallHistory(getLocalCallHistory()));

    setIncomingCall(null);
  };

  // End Active Call
  const handleEndActiveCall = () => {
    if (activeCallSession) {
      terminateCall(activeCallSession.id, 'ended');
    }
    if (activeCallHandle) {
      activeCallHandle.cleanup();
      setActiveCallHandle(null);
    }
    setActiveCallSession(null);
    setRemoteStream(null);
    setConnectionState('closed');
    triggerHaptic('warning');
  };

  // Toggle audio track
  const handleToggleAudio = (muted: boolean) => {
    if (activeCallHandle?.localStream) {
      activeCallHandle.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  };

  // Toggle video track
  const handleToggleVideo = (videoOff: boolean) => {
    if (activeCallHandle?.localStream) {
      activeCallHandle.localStream.getVideoTracks().forEach((t) => {
        t.enabled = !videoOff;
      });
    }
  };

  // Switch camera front/back
  const handleSwitchCamera = async () => {
    const nextMode = callFacingMode === 'user' ? 'environment' : 'user';
    setCallFacingMode(nextMode);
    if (activeCallHandle && activeCallSession?.type === 'video') {
      const { stream } = await getMediaStream('video', nextMode);
      if (stream) {
        const newVideoTrack = stream.getVideoTracks()[0];
        const sender = activeCallHandle.peerConnection
          .getSenders()
          .find((s) => s.track && s.track.kind === 'video');
        if (sender && newVideoTrack) {
          sender.replaceTrack(newVideoTrack);
        }
      }
    }
  };

  // Send Friend Request
  const handleSendFriendRequest = async (targetUser: PublicUserProfile | PublicProfile) => {
    if (!guardAction('Friend Requests')) return;
    triggerHaptic('tap');
    const res = await sendFriendRequest(
      currentUserObj.uid,
      currentUserObj.username,
      targetUser.username,
      currentUserObj.displayName
    );

    if (res.success) {
      showToast(`Friend request sent to @${targetUser.username}!`);
      setRequests(getLocalFriendRequests());
    } else {
      showToast(res.error || 'Failed to send friend request.');
    }
  };

  // Accept Friend Request
  const handleAcceptRequest = async (req: FriendRequest) => {
    if (!guardAction('Friend Requests')) return;
    triggerHaptic('success');
    const res = await acceptFriendRequest(req.id, currentUserObj.uid, currentUserObj.username);
    if (res.success) {
      showToast(`You and @${req.senderUsername} are now accountability friends!`);
      setFriends(getLocalFriends());
      setRequests(getLocalFriendRequests());
    }
  };

  // Decline Friend Request
  const handleDeclineRequest = async (req: FriendRequest) => {
    if (!guardAction('Friend Requests')) return;
    triggerHaptic('tap');
    await declineFriendRequest(req.id, currentUserObj.uid);
    setRequests(getLocalFriendRequests());
    showToast('Friend request declined.');
  };

  // Remove Friend
  const handleRemoveFriend = async (friendUid: string) => {
    triggerHaptic('warning');
    await removeFriend(currentUserObj.uid, friendUid);
    setFriends(getLocalFriends());
    showToast('Friend removed.');
  };

  // Block User
  const handleBlockUserAction = async (uid: string, username: string) => {
    triggerHaptic('warning');
    await blockUser(currentUserObj.uid, uid, username);
    await removeFriend(currentUserObj.uid, uid);
    const updated = await getBlockedUserIds(currentUserObj.uid);
    setBlockedUserIds(new Set(updated));
    setFriends(getLocalFriends());
    showToast(`@${username} has been blocked.`);
  };

  // Unblock User
  const handleUnblockUser = async (uid: string) => {
    triggerHaptic('tap');
    await unblockUser(currentUserObj.uid, uid);
    const updated = await getBlockedUserIds(currentUserObj.uid);
    setBlockedUserIds(new Set(updated));
    showToast('User unblocked.');
  };

  // Progress Share submit
  const handleShareProgressSubmit = async (data: any, customNote?: string) => {
    if (!selectedConversation) return;
    try {
      await sendMessage({
        conversationId: selectedConversation.id,
        sender: currentUserObj,
        text: customNote ? `${customNote} — ${data.title}` : data.title,
        type: 'progress_share',
        progressData: data,
      });
      showToast("Today's progress posted to conversation!");
    } catch (err) {
      console.error('Failed to share:', err);
      showToast('Failed to post progress. Please try again.');
    }
  };

  const pendingRequestsCount = requests.filter(
    (r) => r.receiverUid === currentUserObj.uid && r.status === 'pending'
  ).length;

  return (
    <div className="flex flex-col h-screen bg-[#07090e] text-white selection:bg-accent-primary selection:text-black overflow-hidden">
      <SEO title="Connect & Community — STREAKLOOP" path="/connect" noindex={true} />

      {/* ACTIVE CALL OVERLAY */}
      {activeCallSession && (
        <ActiveCallOverlay
          call={activeCallSession}
          localStream={activeCallHandle?.localStream || null}
          remoteStream={remoteStream}
          connectionState={connectionState}
          onEndCall={handleEndActiveCall}
          onToggleAudio={handleToggleAudio}
          onToggleVideo={handleToggleVideo}
          onSwitchCamera={handleSwitchCamera}
        />
      )}

      {/* INCOMING CALL MODAL */}
      {incomingCall && (
        <IncomingCallModal
          call={incomingCall}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {/* TOAST NOTIFICATION */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-2xl bg-[#121622] border border-accent-primary/40 text-xs font-bold text-accent-primary shadow-2xl animate-in fade-in slide-in-from-top-4 duration-200">
          {toastMessage}
        </div>
      )}

      {/* MAIN LAYOUT: DESKTOP TWO-COLUMN / MOBILE SWITCHABLE */}
      <div className="flex-1 flex overflow-hidden">
        {/* LEFT / SIDEBAR NAVIGATION & LISTS */}
        <aside
          className={`w-full lg:w-96 xl:w-[420px] bg-[#090b11] border-r border-white/10 flex flex-col shrink-0 ${
            selectedConversation || activeTab === 'meet' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Top Brand Header */}
          <div className="p-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center text-accent-primary shadow-sm">
                <Flame className="w-5 h-5 fill-accent-primary" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-white tracking-tight leading-none">
                  CONNECT
                </h1>
                <p className="text-[11px] text-[#8c94a8] mt-0.5">Accountability & Chat</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (guardAction('Create Group')) {
                    setIsCreateGroupOpen(true);
                  }
                }}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-accent-primary transition-colors cursor-pointer"
                title="New Accountability Group"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsPrivacyModalOpen(true)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-text-secondary hover:text-white transition-colors cursor-pointer"
                title="Privacy Settings"
              >
                <Sliders className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-white/5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search username @handle or name..."
                className="w-full bg-[#121622] border border-white/10 rounded-2xl pl-10 pr-8 py-2 text-xs text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-white text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* SEARCH RESULTS VIEW (when typing query) */}
          {searchQuery.trim().length >= 2 ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider px-1">
                Search Results {isSearching && '...'}
              </div>
              {searchResults.length === 0 && !isSearching ? (
                <div className="text-center py-8 text-xs text-text-muted">
                  No users found matching "{searchQuery}"
                </div>
              ) : (
                searchResults.map((sr) => (
                  <div
                    key={sr.uid}
                    className="p-3 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-between hover:bg-white/[0.08] transition-colors"
                  >
                    <div
                      onClick={() => {
                        openProfile(sr.uid);
                      }}
                      className="flex items-center gap-3 cursor-pointer flex-1"
                    >
                      <div className="w-10 h-10 rounded-full bg-surface-card border border-white/10 flex items-center justify-center text-sm font-bold text-accent-primary overflow-hidden">
                        {sr.avatarUrl ? (
                          <img src={sr.avatarUrl} alt={sr.username} className="w-full h-full object-cover" />
                        ) : (
                          sr.username.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">{sr.displayName || sr.username}</p>
                        <p className="text-[11px] text-cyan-400 font-mono">@{sr.username}</p>
                        <div className="flex items-center gap-2 text-[10px] text-text-muted mt-0.5">
                          <span>🔥 {sr.streak || 0}d streak</span>
                          <span>⚡ {(sr.lifetimeXP || 0).toLocaleString()} XP</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {blockedUserIds.has(sr.uid) ? (
                        <div className="flex items-center gap-1.5">
                          <FriendRequestStatusBadge status="blocked" size="xs" />
                          <button
                            onClick={() => handleUnblockUser(sr.uid)}
                            className="px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-[10px] font-medium transition-colors cursor-pointer"
                          >
                            Unblock
                          </button>
                        </div>
                      ) : friends.some((f) => f.friendUid === sr.uid) ? (
                        <FriendRequestStatusBadge status="accepted" size="xs" customLabel="Accepted" />
                      ) : requests.some(
                          (r) => (r.receiverUid === sr.uid || r.senderUid === sr.uid) && r.status === 'pending'
                        ) ? (
                        <FriendRequestStatusBadge status="pending" size="xs" customLabel="Pending" />
                      ) : (
                        <button
                          onClick={() => handleSendFriendRequest(sr)}
                          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/10 cursor-pointer"
                          title="Add Friend"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() =>
                          handleOpenDirectChat({
                            uid: sr.uid,
                            username: sr.username,
                            displayName: sr.displayName || sr.username,
                            avatarUrl: sr.avatarUrl,
                          })
                        }
                        className="p-2 rounded-xl bg-accent-primary/10 hover:bg-accent-primary/20 text-accent-primary border border-accent-primary/30 cursor-pointer"
                        title="Direct Message"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* STANDARD TAB NAVIGATION */
            <>
              {/* Tab Pills */}
              <div className="px-3 pt-2 pb-1 border-b border-white/5 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('chats');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    activeTab === 'chats'
                      ? 'bg-accent-primary text-black shadow-sm'
                      : 'text-text-secondary hover:text-white'
                  }`}
                >
                  Chats
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('friends');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    activeTab === 'friends'
                      ? 'bg-accent-primary text-black shadow-sm'
                      : 'text-text-secondary hover:text-white'
                  }`}
                >
                  <span>Friends</span>
                  {pendingRequestsCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center">
                      {pendingRequestsCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('calls');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    activeTab === 'calls'
                      ? 'bg-accent-primary text-black shadow-sm'
                      : 'text-text-secondary hover:text-white'
                  }`}
                >
                  Calls
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    if (selectedConversation) {
                      setLastConversationForShare(selectedConversation);
                      setSelectedConversation(null);
                    }
                    setActiveTab('meet');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 ${
                    activeTab === 'meet'
                      ? 'bg-accent-primary text-black shadow-sm'
                      : 'text-text-secondary hover:text-white'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Meet</span>
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    setActiveTab('challenges');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                    activeTab === 'challenges'
                      ? 'bg-accent-primary text-black shadow-sm'
                      : 'text-text-secondary hover:text-white'
                  }`}
                >
                  Challenges
                </button>
              </div>

              {/* TAB 1: CHATS LIST */}
              {activeTab === 'chats' && (
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {conversations.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-text-muted space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-accent-primary">
                        <MessageSquare className="w-6 h-6" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-white">No active conversations</p>
                        <p className="text-xs text-[#8c94a8] max-w-xs mt-1">
                          Search for friends or create an accountability circle to start daily progress check-ins.
                        </p>
                      </div>
                      <button
                        onClick={() => setIsCreateGroupOpen(true)}
                        className="px-4 py-2 rounded-full bg-accent-primary/10 border border-accent-primary/25 text-xs font-bold text-accent-primary hover:bg-accent-primary/20 cursor-pointer"
                      >
                        Create Group
                      </button>
                    </div>
                  ) : (
                    conversations.map((conv) => {
                      const peerUid = conv.type === 'direct'
                        ? conv.participants.find((p) => p !== currentUid) || ''
                        : '';
                      const peer = peerUid ? conv.participantDetails[peerUid] : null;

                      const title = conv.type === 'group'
                        ? conv.title || 'Group Circle'
                        : peer?.displayName || peer?.username || 'Chat';

                      const isSelected = selectedConversation?.id === conv.id;

                      return (
                        <div
                          key={conv.id}
                          onClick={() => {
                            triggerHaptic('tap');
                            setSelectedConversation(conv);
                          }}
                          className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center gap-3 ${
                            isSelected
                              ? 'bg-accent-primary/15 border-accent-primary/40 shadow-sm'
                              : 'bg-transparent border-transparent hover:bg-white/5'
                          }`}
                        >
                          <div className="w-11 h-11 rounded-2xl bg-[#141824] border border-white/10 flex items-center justify-center font-bold text-accent-primary overflow-hidden shrink-0">
                            {conv.type === 'group' ? (
                              conv.avatarUrl ? (
                                <img src={conv.avatarUrl} alt={title} className="w-full h-full object-cover" />
                              ) : (
                                <Users className="w-5 h-5 text-accent-primary" />
                              )
                            ) : peer?.avatarUrl ? (
                              <img src={peer.avatarUrl} alt={title} className="w-full h-full object-cover" />
                            ) : (
                              title.slice(0, 2).toUpperCase()
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <h3 className="font-bold text-xs text-white truncate">{title}</h3>
                              {conv.isAccountabilityGroup && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
                                  Circle
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-text-muted truncate mt-0.5">
                              {conv.lastMessage?.text || 'No messages yet'}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 2: FRIENDS & REQUESTS */}
              {activeTab === 'friends' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-4">
                  {/* Pending Requests Section */}
                  {pendingRequestsCount > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold text-accent-primary uppercase tracking-wider flex items-center justify-between">
                        <span>Friend Requests</span>
                        <FriendRequestStatusBadge
                          status="pending"
                          size="xs"
                          customLabel={`${pendingRequestsCount} Pending`}
                        />
                      </div>

                      <div className="space-y-1.5">
                        {requests
                          .filter((r) => r.receiverUid === currentUid && r.status === 'pending')
                          .map((req) => (
                            <div
                              key={req.id}
                              className="p-3 rounded-2xl bg-amber-500/[0.06] border border-amber-500/20 flex items-center justify-between"
                            >
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-white">
                                    {req.senderDisplayName || req.senderUsername}
                                  </p>
                                  <FriendRequestStatusBadge status="pending" size="xs" customLabel="Pending" />
                                </div>
                                <p className="text-[10px] text-cyan-400 font-mono">@{req.senderUsername}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  onClick={() => handleAcceptRequest(req)}
                                  className="px-3 py-1.5 rounded-xl bg-accent-primary text-black font-bold text-xs hover:bg-accent-primary/90 cursor-pointer"
                                >
                                  Accept
                                </button>
                                <button
                                  onClick={() => handleDeclineRequest(req)}
                                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-rose-400 font-bold text-xs cursor-pointer transition-colors"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* Friends List */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center justify-between">
                      <span>Friends ({friends.length})</span>
                    </div>

                    {friends.length === 0 ? (
                      <div className="text-center py-8 text-xs text-text-muted space-y-2">
                        <Users className="w-8 h-8 mx-auto text-text-muted opacity-50" />
                        <p>No friends added yet.</p>
                        <p className="text-[11px] text-[#8c94a8]">
                          Search by @username above to connect with study partners!
                        </p>
                      </div>
                    ) : (
                      friends.map((f) => (
                        <div
                          key={f.friendUid}
                          className="p-3 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-between hover:bg-white/[0.08] transition-colors"
                        >
                          <div
                            onClick={() => {
                              openProfile(f.friendUid);
                            }}
                            className="flex items-center gap-3 cursor-pointer flex-1"
                          >
                            <div className="relative">
                              <div className="w-10 h-10 rounded-full bg-surface-card border border-white/10 flex items-center justify-center font-bold text-accent-primary overflow-hidden">
                                {f.friendAvatarUrl ? (
                                  <img src={f.friendAvatarUrl} alt={f.friendUsername} className="w-full h-full object-cover" />
                                ) : (
                                  f.friendUsername.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <span className="w-2.5 h-2.5 rounded-full bg-accent-primary absolute bottom-0 right-0 border-2 border-[#090b11]" />
                            </div>

                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-bold text-white">
                                  {f.friendDisplayName || f.friendUsername}
                                </p>
                                <FriendRequestStatusBadge status="accepted" size="xs" customLabel="Accepted" />
                              </div>
                              <p className="text-[10px] text-cyan-400 font-mono">@{f.friendUsername}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() =>
                                handleOpenDirectChat({
                                  uid: f.friendUid,
                                  username: f.friendUsername,
                                  displayName: f.friendDisplayName || f.friendUsername,
                                  avatarUrl: f.friendAvatarUrl,
                                })
                              }
                              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white"
                              title="Message"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                handleStartCall('voice', {
                                  uid: f.friendUid,
                                  username: f.friendUsername,
                                  displayName: f.friendDisplayName || f.friendUsername,
                                  avatarUrl: f.friendAvatarUrl,
                                })
                              }
                              className="p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400"
                              title="Voice Call"
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                handleStartCall('video', {
                                  uid: f.friendUid,
                                  username: f.friendUsername,
                                  displayName: f.friendDisplayName || f.friendUsername,
                                  avatarUrl: f.friendAvatarUrl,
                                })
                              }
                              className="p-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400"
                              title="Video Call"
                            >
                              <Video className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Blocked Users Section */}
                  {blockedUserIds.size > 0 && (
                    <div className="space-y-2 pt-3 border-t border-white/5">
                      <div className="text-[11px] font-bold text-rose-400 uppercase tracking-wider flex items-center justify-between">
                        <span>Blocked Users ({blockedUserIds.size})</span>
                        <FriendRequestStatusBadge status="blocked" size="xs" customLabel="Blocked" />
                      </div>

                      <div className="space-y-1.5">
                        {(Array.from(blockedUserIds) as string[]).map((bUid: string) => (
                          <div
                            key={bUid}
                            className="p-3 rounded-2xl bg-rose-500/[0.04] border border-rose-500/15 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-300 font-bold text-xs">
                                <Ban className="w-3.5 h-3.5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-bold text-white font-mono">
                                    {bUid.length > 12 ? `${bUid.substring(0, 10)}...` : bUid}
                                  </p>
                                  <FriendRequestStatusBadge status="blocked" size="xs" customLabel="Blocked" />
                                </div>
                                <p className="text-[10px] text-rose-300/70">Interaction and requests blocked</p>
                              </div>
                            </div>

                            <button
                              onClick={() => handleUnblockUser(bUid)}
                              className="px-2.5 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-bold text-xs cursor-pointer transition-colors"
                            >
                              Unblock
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: CALL HISTORY */}
              {activeTab === 'calls' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  <div className="p-3 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 flex items-center justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">Google Meet Study Rooms</p>
                      <p className="text-[11px] text-[#8c94a8] truncate">Create & manage Google Meet links</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedConversation) {
                          setLastConversationForShare(selectedConversation);
                          setSelectedConversation(null);
                        }
                        setActiveTab('meet');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-accent-primary text-black font-bold text-xs shrink-0 cursor-pointer"
                    >
                      Open Meet
                    </button>
                  </div>

                  <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider px-1">
                    Call History
                  </div>

                  {callHistory.length === 0 ? (
                    <div className="text-center py-8 text-xs text-text-muted space-y-2">
                      <PhoneCall className="w-8 h-8 mx-auto text-text-muted opacity-50" />
                      <p>No recent calls</p>
                      <p className="text-[11px] text-[#8c94a8]">
                        High-definition voice and video calls with friends are logged here.
                      </p>
                    </div>
                  ) : (
                    callHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                              item.status === 'missed'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-emerald-500/15 text-emerald-400'
                            }`}
                          >
                            {item.type === 'video' ? (
                              <Video className="w-4 h-4" />
                            ) : (
                              <Phone className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white">{item.peerDisplayName}</p>
                            <p className="text-[10px] text-text-muted">
                              {item.direction === 'incoming' ? 'Incoming' : 'Outgoing'} ·{' '}
                              {item.status === 'missed' ? 'Missed' : `${item.durationSeconds || 0}s`}
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            handleStartCall(item.type, {
                              uid: item.peerUid,
                              username: item.peerUsername,
                              displayName: item.peerDisplayName,
                              avatarUrl: item.peerAvatarUrl,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-accent-primary"
                        >
                          Call back
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3B: GOOGLE MEET DESKTOP SIDEBAR NOTE */}
              {activeTab === 'meet' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  <div className="p-4 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 space-y-2">
                    <div className="flex items-center gap-2 text-accent-primary">
                      <Video className="w-4 h-4" />
                      <h3 className="text-xs font-extrabold uppercase tracking-wider">Google Meet Workspace</h3>
                    </div>
                    <p className="text-xs text-[#a1a9bd] leading-relaxed">
                      Create Google Meet links, adjust room access settings, inspect conference history, and end active sessions in the Meet panel.
                    </p>
                  </div>
                </div>
              )}

              {/* TAB 4: CHALLENGES */}
              {activeTab === 'challenges' && (
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  <div className="text-[11px] font-bold text-text-muted uppercase tracking-wider px-1 flex items-center justify-between">
                    <span>Accountability Circles</span>
                    <button
                      onClick={() => setIsCreateGroupOpen(true)}
                      className="text-accent-primary hover:underline text-xs lowercase"
                    >
                      + new circle
                    </button>
                  </div>

                  <div className="p-4 rounded-2xl bg-gradient-to-br from-accent-primary/10 via-surface-card to-surface-card border border-accent-primary/30 space-y-3">
                    <div className="flex items-center gap-2.5">
                      <Trophy className="w-5 h-5 text-accent-primary" />
                      <div>
                        <h4 className="font-bold text-sm text-white">Daily Streak Accountability</h4>
                        <p className="text-[11px] text-text-muted">30-Day Group Habit Consistency</p>
                      </div>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      Invite your study partners and track consistency together with mutual heatmaps and automatic progress shares.
                    </p>
                    <button
                      onClick={() => setIsCreateGroupOpen(true)}
                      className="w-full py-2.5 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-black font-bold text-xs"
                    >
                      Create Circle
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </aside>

        {/* RIGHT / MAIN CONTENT: ACTIVE CONVERSATION, GOOGLE MEET, OR EMPTY PLACEHOLDER */}
        <main
          className={`flex-1 flex flex-col h-full bg-[#07090e] ${
            !selectedConversation && activeTab !== 'meet' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {selectedConversation ? (
            <ChatWindow
              conversation={selectedConversation}
              messages={messages}
              currentUser={currentUserObj}
              onStartCall={handleStartCall}
              onOpenPeerProfile={(peerId) => {
                const detail = selectedConversation.participantDetails[peerId];
                if (detail) {
                  openProfile(detail.uid);
                }
              }}
              onOpenGroupDetails={(conv) => {
                setIsGroupDetailOpen(true);
              }}
              onOpenShareProgress={() => setIsShareProgressOpen(true)}
              onBlockUser={(uid, username) => handleBlockUserAction(uid, username)}
              onReport={(type, targetId) => {
                setReportTarget({ type, targetId });
                setIsReportOpen(true);
              }}
              onBack={() => setSelectedConversation(null)}
            />
          ) : activeTab === 'meet' ? (
            <GoogleMeetPanel
              onBack={() => setActiveTab('chats')}
              activeChatTitle={
                lastConversationForShare
                  ? lastConversationForShare.title || 'Chat'
                  : undefined
              }
              onShareMeetToChat={
                lastConversationForShare && !isGuest
                  ? async (space: MeetSpace) => {
                      await sendMessage({
                        conversationId: lastConversationForShare.id,
                        sender: currentUserObj,
                        text: `Join my Google Meet study room: ${space.meetingUri}`,
                        type: 'text',
                      });
                      setSelectedConversation(lastConversationForShare);
                    }
                  : undefined
              }
            />
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
              <div className="w-20 h-20 rounded-3xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary shadow-[0_0_30px_rgba(163,230,53,0.15)]">
                <Flame className="w-10 h-10 fill-accent-primary" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-white tracking-tight">
                  STREAKLOOP Connect Hub
                </h2>
                <p className="text-xs text-[#8c94a8] max-w-sm">
                  Select a chat on the left or search for study partners to share daily consistency streaks, start WebRTC calls, and host Google Meet study rooms.
                </p>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODALS */}
      <CreateGroupModal
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        friends={friends}
        currentUser={currentUserObj}
        onGroupCreated={(g) => {
          setConversations([g, ...conversations]);
          setSelectedConversation(g);
          showToast(`Group "${g.title}" created!`);
        }}
      />

      {selectedConversation && isGroupDetailOpen && (
        <GroupDetailModal
          isOpen={isGroupDetailOpen}
          onClose={() => setIsGroupDetailOpen(false)}
          conversation={selectedConversation}
          currentUserUid={currentUserObj.uid}
          onMemberClick={(uid) => {
            const detail = selectedConversation.participantDetails[uid];
            if (detail) {
              openProfile(detail.uid);
            }
          }}
        />
      )}

      <PrivacySettingsModal
        isOpen={isPrivacyModalOpen}
        onClose={() => setIsPrivacyModalOpen(false)}
        currentUserUid={currentUserObj.uid}
        initialSettings={privacySettings}
        onSaved={(s) => {
          setPrivacySettings(s);
          showToast('Privacy settings saved.');
        }}
      />

      <ReportModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        reporterUid={currentUserObj.uid}
        targetType={reportTarget.type}
        targetId={reportTarget.targetId}
        reportedUid={reportTarget.reportedUid}
        reportedUsername={reportTarget.reportedUsername}
        onReportSubmitted={(msg) => showToast(msg)}
      />

      <ShareProgressModal
        isOpen={isShareProgressOpen}
        onClose={() => setIsShareProgressOpen(false)}
        onShare={handleShareProgressSubmit}
      />

      <GuestAuthGateModal
        isOpen={isAuthGateOpen}
        onClose={() => setIsAuthGateOpen(false)}
        featureName={authGateFeature}
      />
    </div>
  );
}
