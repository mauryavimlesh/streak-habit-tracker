import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Image as ImageIcon,
  Mic,
  MicOff,
  Smile,
  Reply,
  Pin,
  Trash2,
  Edit2,
  Copy,
  Check,
  CheckCheck,
  Phone,
  Video,
  MoreVertical,
  Flame,
  Zap,
  Target,
  Clock,
  X,
  Share2,
  Info,
  ShieldAlert,
  UserX,
  Play,
  Square,
} from 'lucide-react';
import { Conversation, Message, MessageType, ProgressShareData } from '../../lib/connect/connectTypes';
import {
  sendMessage,
  toggleMessageReaction,
  editMessage,
  deleteMessage,
  togglePinMessage,
  markConversationAsRead,
} from '../../lib/connect/chatService';
import { triggerHaptic } from '../../lib/haptics';

interface ChatWindowProps {
  conversation: Conversation;
  messages: Message[];
  currentUser: { uid: string; username: string; displayName: string; avatarUrl?: string };
  onStartCall: (type: 'voice' | 'video', peer: { uid: string; username: string; displayName: string; avatarUrl?: string }) => void;
  onOpenPeerProfile: (uid: string) => void;
  onOpenGroupDetails: (conv: Conversation) => void;
  onOpenShareProgress: () => void;
  onBlockUser: (uid: string, username: string) => void;
  onReport: (type: 'user' | 'message' | 'group', targetId?: string) => void;
  onBack?: () => void;
}

const QUICK_EMOJIS = ['🔥', '❤️', '👏', '⚡', '💪', '🎯'];

export function ChatWindow({
  conversation,
  messages,
  currentUser,
  onStartCall,
  onOpenPeerProfile,
  onOpenGroupDetails,
  onOpenShareProgress,
  onBlockUser,
  onReport,
  onBack,
}: ChatWindowProps) {
  const [inputText, setInputText] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [selectedMessageForAction, setSelectedMessageForAction] = useState<Message | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<any>(null);

  // Auto scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
    // Mark as read
    markConversationAsRead(conversation.id, currentUser.uid);
  }, [messages.length, conversation.id, currentUser.uid]);

  // Determine peer user for 1-to-1 conversation
  const peerUid = conversation.type === 'direct'
    ? conversation.participants.find((p) => p !== currentUser.uid) || ''
    : '';
  const peerDetail = peerUid ? conversation.participantDetails[peerUid] : null;

  const headerTitle = conversation.type === 'group'
    ? conversation.title || 'Accountability Group'
    : peerDetail?.displayName || peerDetail?.username || 'Chat';

  const headerSubtitle = conversation.type === 'group'
    ? `${conversation.participants.length} members ${conversation.isAccountabilityGroup ? '· 🎯 Accountability Circle' : ''}`
    : peerDetail ? `@${peerDetail.username}` : '';

  const headerAvatar = conversation.type === 'group'
    ? conversation.avatarUrl
    : peerDetail?.avatarUrl;

  const pinnedMessage = messages.find((m) => m.isPinned);

  // Send message
  const handleSend = async () => {
    if (!inputText.trim() || isSubmitting) return;
    const text = inputText.trim();
    setInputText('');
    setReplyingTo(null);
    triggerHaptic('tap');

    if (editingMessage) {
      const editId = editingMessage.id;
      setEditingMessage(null);
      try {
        await editMessage(conversation.id, editId, currentUser.uid, text);
      } catch (err) {
        console.error('Failed to edit:', err);
      }
      return;
    }

    try {
      setIsSubmitting(true);
      await sendMessage({
        conversationId: conversation.id,
        sender: currentUser,
        text,
        type: 'text',
        replyTo: replyingTo
          ? {
              id: replyingTo.id,
              text: replyingTo.text,
              senderUsername: replyingTo.senderUsername,
            }
          : undefined,
      });
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Image Upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    triggerHaptic('tap');
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      try {
        await sendMessage({
          conversationId: conversation.id,
          sender: currentUser,
          text: 'Photo',
          type: 'image',
          mediaUrl: base64,
          mediaMeta: {
            size: file.size,
            mimeType: file.type,
            name: file.name,
          },
        });
      } catch (err) {
        console.error('Image send error:', err);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Voice Note Recording
  const startVoiceRecording = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        alert('Voice recording is not supported in this browser.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = reader.result as string;
          try {
            await sendMessage({
              conversationId: conversation.id,
              sender: currentUser,
              text: `Voice note (${voiceSeconds}s)`,
              type: 'voice',
              mediaUrl: base64,
              mediaMeta: { duration: voiceSeconds },
            });
          } catch (err) {
            console.error('Voice send error:', err);
          }
        };
        reader.readAsDataURL(blob);
      };

      mr.start();
      setIsRecordingVoice(true);
      setVoiceSeconds(0);
      triggerHaptic('tap');
      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.warn('Microphone access denied:', err);
      alert('Microphone permission is required to record voice notes.');
    }
  };

  const stopVoiceRecording = (cancel: boolean = false) => {
    if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      if (cancel) {
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } else {
        mediaRecorderRef.current.stop();
      }
    }
    setIsRecordingVoice(false);
    triggerHaptic('tap');
  };

  return (
    <div className="flex flex-col h-full bg-[#090b11] text-white relative overflow-hidden">
      {/* 1. TOP CHAT HEADER */}
      <header className="px-4 py-3 bg-[#0d101a]/95 border-b border-white/10 backdrop-blur-xl flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="lg:hidden w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-text-secondary hover:text-white"
            >
              ←
            </button>
          )}

          <div
            onClick={() => {
              if (conversation.type === 'group') {
                onOpenGroupDetails(conversation);
              } else if (peerUid) {
                onOpenPeerProfile(peerUid);
              }
            }}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-full bg-[#181d2a] border border-white/10 flex items-center justify-center text-accent-primary font-bold overflow-hidden shadow group-hover:border-accent-primary/40 transition-colors">
              {headerAvatar ? (
                <img src={headerAvatar} alt={headerTitle} className="w-full h-full object-cover" />
              ) : (
                headerTitle.slice(0, 2).toUpperCase()
              )}
            </div>

            <div>
              <h2 className="font-bold text-sm text-white tracking-tight group-hover:text-accent-primary transition-colors flex items-center gap-1.5">
                <span>{headerTitle}</span>
                {conversation.isAccountabilityGroup && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-primary/20 text-accent-primary font-semibold">
                    Target
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-[#8c94a8]">{headerSubtitle}</p>
            </div>
          </div>
        </div>

        {/* Action icons: Call, Video, More */}
        <div className="flex items-center gap-1 sm:gap-2">
          {conversation.type === 'direct' && peerDetail && (
            <>
              <button
                onClick={() => {
                  triggerHaptic('tap');
                  onStartCall('voice', peerDetail);
                }}
                className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Voice Call"
              >
                <Phone className="w-4 h-4 text-emerald-400" />
              </button>
              <button
                onClick={() => {
                  triggerHaptic('tap');
                  onStartCall('video', peerDetail);
                }}
                className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition-colors cursor-pointer"
                title="Video Call"
              >
                <Video className="w-4 h-4 text-cyan-400" />
              </button>
            </>
          )}

          {/* More Menu Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsOptionsOpen(!isOptionsOpen)}
              className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-text-secondary hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isOptionsOpen && (
              <div className="absolute right-0 top-11 w-52 rounded-2xl bg-[#141824] border border-[#262d42] p-1.5 shadow-2xl z-30 space-y-1 animate-in fade-in zoom-in-95 duration-150">
                <button
                  onClick={() => {
                    setIsOptionsOpen(false);
                    onOpenShareProgress();
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-accent-primary hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <Flame className="w-4 h-4" />
                  <span>Share Today's Progress</span>
                </button>

                {conversation.type === 'group' ? (
                  <button
                    onClick={() => {
                      setIsOptionsOpen(false);
                      onOpenGroupDetails(conversation);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-white hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    <Info className="w-4 h-4" />
                    <span>Group Details & Goals</span>
                  </button>
                ) : (
                  peerDetail && (
                    <button
                      onClick={() => {
                        setIsOptionsOpen(false);
                        onOpenPeerProfile(peerDetail.uid);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-white hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                      <span>View Profile</span>
                    </button>
                  )
                )}

                {conversation.type === 'direct' && peerDetail && (
                  <button
                    onClick={() => {
                      setIsOptionsOpen(false);
                      onBlockUser(peerDetail.uid, peerDetail.username);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-amber-400 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    <UserX className="w-4 h-4" />
                    <span>Block @{peerDetail.username}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsOptionsOpen(false);
                    onReport(conversation.type === 'group' ? 'group' : 'user', conversation.id);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-red-400 hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Report Abuse</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. PINNED MESSAGE BANNER */}
      {pinnedMessage && (
        <div className="px-4 py-2 bg-accent-primary/10 border-b border-accent-primary/20 flex items-center justify-between text-xs text-accent-primary shrink-0">
          <div className="flex items-center gap-2 truncate">
            <Pin className="w-3.5 h-3.5 shrink-0" />
            <span className="font-bold">Pinned:</span>
            <span className="truncate text-white">{pinnedMessage.text}</span>
          </div>
          <button
            onClick={() => togglePinMessage(conversation.id, pinnedMessage.id, false)}
            className="text-text-muted hover:text-white ml-2 text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {/* 3. MESSAGES SCROLL AREA */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-text-muted space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-white/5 flex items-center justify-center text-accent-primary">
              <Flame className="w-7 h-7" />
            </div>
            <div>
              <p className="font-bold text-sm text-white">Start your accountability conversation</p>
              <p className="text-xs text-[#8c94a8] max-w-xs mt-1">
                Share daily progress, celebrate unbroken streaks, and keep each other focused on high-priority goals.
              </p>
            </div>
            <button
              onClick={onOpenShareProgress}
              className="px-4 py-2 rounded-full bg-accent-primary/10 border border-accent-primary/25 text-xs font-bold text-accent-primary hover:bg-accent-primary/20 transition-all cursor-pointer"
            >
              Share today's streak
            </button>
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderUid === currentUser.uid;

            return (
              <div
                key={msg.id}
                className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}
              >
                {/* Sender name for group chats */}
                {!isMe && conversation.type === 'group' && (
                  <span className="text-[10px] text-cyan-400 font-semibold px-2 mb-0.5">
                    @{msg.senderUsername}
                  </span>
                )}

                {/* Reply To Preview */}
                {msg.replyTo && (
                  <div
                    className={`max-w-[75%] px-3 py-1 mb-1 rounded-t-xl text-[11px] border-l-2 border-accent-primary bg-white/5 text-text-secondary truncate ${
                      isMe ? 'self-end' : 'self-start'
                    }`}
                  >
                    <span className="font-bold text-accent-primary mr-1">@{msg.replyTo.senderUsername}:</span>
                    <span>{msg.replyTo.text}</span>
                  </div>
                )}

                {/* Bubble Container */}
                <div className="relative max-w-[85%] sm:max-w-[70%]">
                  {/* Progress Share Card */}
                  {msg.type === 'progress_share' && msg.progressData ? (
                    <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#151c28] to-[#10141f] border border-accent-primary/30 shadow-lg space-y-2 text-left">
                      <div className="flex items-center justify-between text-xs font-bold text-accent-primary">
                        <span className="flex items-center gap-1.5">
                          <Flame className="w-4 h-4 fill-accent-primary" />
                          <span>STREAK UPDATE</span>
                        </span>
                        <span className="text-[10px] text-text-muted">{msg.progressData.date}</span>
                      </div>
                      <p className="text-sm font-extrabold text-white">{msg.progressData.title}</p>
                      <p className="text-xs text-text-secondary">{msg.progressData.detail}</p>
                      {msg.progressData.streak !== undefined && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs font-bold text-amber-400">
                          🔥 {msg.progressData.streak} Day Consistency Streak
                        </div>
                      )}
                    </div>
                  ) : msg.type === 'image' && msg.mediaUrl ? (
                    /* Image Message */
                    <div className="rounded-2xl overflow-hidden border border-white/10 shadow-lg bg-black">
                      <img src={msg.mediaUrl} alt="Photo" className="max-h-72 object-contain" />
                    </div>
                  ) : msg.type === 'voice' && msg.mediaUrl ? (
                    /* Voice Message */
                    <div
                      className={`p-3 rounded-2xl flex items-center gap-3 shadow ${
                        isMe
                          ? 'bg-accent-primary text-black font-semibold'
                          : 'bg-[#181d2a] border border-white/10 text-white'
                      }`}
                    >
                      <audio controls src={msg.mediaUrl} className="h-8 max-w-[220px]" />
                    </div>
                  ) : (
                    /* Normal Text Message */
                    <div
                      className={`px-4 py-2.5 rounded-2xl text-[13.5px] leading-relaxed shadow-sm break-words ${
                        isMe
                          ? 'bg-accent-primary text-black font-medium rounded-br-xs'
                          : 'bg-[#181d2a] text-white border border-white/10 rounded-bl-xs'
                      }`}
                    >
                      {msg.text}
                      {msg.isEdited && (
                        <span className={`text-[10px] ml-1.5 opacity-60`}>edited</span>
                      )}
                    </div>
                  )}

                  {/* Quick Action Button On Hover / Press */}
                  <div
                    className={`absolute top-0 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-[#121622] border border-white/10 rounded-full px-2 py-1 shadow-md z-10 ${
                      isMe ? '-left-24' : '-right-24'
                    }`}
                  >
                    <button
                      onClick={() => setReplyingTo(msg)}
                      className="text-text-muted hover:text-white p-0.5"
                      title="Reply"
                    >
                      <Reply className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => toggleMessageReaction(conversation.id, msg.id, '🔥', currentUser.uid)}
                      className="text-xs p-0.5 hover:scale-125 transition-transform"
                      title="React fire"
                    >
                      🔥
                    </button>
                    {isMe && (
                      <button
                        onClick={() => {
                          setEditingMessage(msg);
                          setInputText(msg.text);
                        }}
                        className="text-text-muted hover:text-white p-0.5"
                        title="Edit"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                    )}
                    {isMe && (
                      <button
                        onClick={() => deleteMessage(conversation.id, msg.id)}
                        className="text-red-400 hover:text-red-300 p-0.5"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Emoji Reactions Bar */}
                {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                  <div className="flex items-center gap-1 mt-1 px-1 flex-wrap">
                    {Object.entries(msg.reactions).map(([emoji, uids]) => (
                      <button
                        key={emoji}
                        onClick={() => toggleMessageReaction(conversation.id, msg.id, emoji, currentUser.uid)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-all ${
                          uids.includes(currentUser.uid)
                            ? 'bg-accent-primary/20 border-accent-primary/40 text-accent-primary'
                            : 'bg-white/5 border-white/10 text-white'
                        }`}
                      >
                        <span>{emoji}</span>
                        <span className="text-[10px] font-bold">{uids.length}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Message Status & Timestamp */}
                <div className="flex items-center gap-1 text-[10px] text-text-muted px-2 mt-0.5">
                  {isMe && (
                    <span>
                      {msg.status === 'read' ? (
                        <CheckCheck className="w-3 h-3 text-accent-primary inline" />
                      ) : msg.status === 'delivered' ? (
                        <CheckCheck className="w-3 h-3 text-text-muted inline" />
                      ) : (
                        <Check className="w-3 h-3 text-text-muted inline" />
                      )}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* 4. REPLYING / EDITING ACTIVE BANNER */}
      {(replyingTo || editingMessage) && (
        <div className="px-4 py-2 bg-[#121622] border-t border-white/10 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2 truncate">
            {editingMessage ? (
              <span className="font-bold text-accent-primary">Editing message:</span>
            ) : (
              <span className="font-bold text-cyan-400">Replying to @{replyingTo?.senderUsername}:</span>
            )}
            <span className="text-text-muted truncate">
              {editingMessage ? editingMessage.text : replyingTo?.text}
            </span>
          </div>
          <button
            onClick={() => {
              setReplyingTo(null);
              setEditingMessage(null);
              setInputText('');
            }}
            className="text-text-muted hover:text-white p-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* 5. VOICE RECORDING ACTIVE OVERLAY */}
      {isRecordingVoice && (
        <div className="px-4 py-3 bg-red-950/40 border-t border-red-500/30 flex items-center justify-between shrink-0 animate-pulse">
          <div className="flex items-center gap-2 text-red-400 text-xs font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
            <span>Recording voice note... {voiceSeconds}s</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => stopVoiceRecording(true)}
              className="px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-white hover:bg-white/20"
            >
              Cancel
            </button>
            <button
              onClick={() => stopVoiceRecording(false)}
              className="px-3 py-1 rounded-full bg-red-600 text-xs font-bold text-white hover:bg-red-500 flex items-center gap-1 shadow"
            >
              <Send className="w-3 h-3" />
              <span>Send</span>
            </button>
          </div>
        </div>
      )}

      {/* 6. MESSAGE COMPOSER */}
      <footer className="p-3 sm:p-4 bg-[#0d101a] border-t border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          {/* Progress Share Button */}
          <button
            onClick={onOpenShareProgress}
            className="w-9 h-9 rounded-xl bg-accent-primary/10 hover:bg-accent-primary/20 text-accent-primary border border-accent-primary/25 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Share Today's Streak"
          >
            <Flame className="w-4 h-4 fill-accent-primary" />
          </button>

          {/* Photo attachment */}
          <label className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-text-secondary hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0">
            <ImageIcon className="w-4 h-4" />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
            />
          </label>

          {/* Text Input */}
          <div className="flex-1 relative">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={editingMessage ? 'Edit your message...' : 'Message @' + (peerDetail?.username || 'circle') + '...'}
              className="w-full bg-[#141824] border border-white/10 rounded-2xl px-4 py-2.5 text-sm text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50 transition-colors"
            />
          </div>

          {/* Mic for Voice Note */}
          {!inputText.trim() ? (
            <button
              onClick={startVoiceRecording}
              className="w-10 h-10 rounded-2xl bg-white/5 hover:bg-white/10 text-text-secondary hover:text-white border border-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Record Voice Note"
            >
              <Mic className="w-4 h-4" />
            </button>
          ) : (
            /* Send Button */
            <button
              onClick={handleSend}
              disabled={isSubmitting}
              className="w-10 h-10 rounded-2xl bg-accent-primary text-black font-bold flex items-center justify-center transition-all hover:bg-accent-primary/90 shadow-[0_0_15px_rgba(163,230,53,0.35)] cursor-pointer shrink-0 active:scale-95 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
