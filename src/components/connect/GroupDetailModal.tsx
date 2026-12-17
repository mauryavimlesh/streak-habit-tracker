import React, { useState } from 'react';
import {
  Users,
  Target,
  Flame,
  Shield,
  Crown,
  UserMinus,
  ArrowRight,
  X,
  LogOut,
  UserPlus,
} from 'lucide-react';
import { Conversation } from '../../lib/connect/connectTypes';
import { triggerHaptic } from '../../lib/haptics';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { logFirestoreWrite } from '../../lib/firestoreLogger';

interface GroupDetailModalProps {
  conversation: Conversation;
  currentUserUid: string;
  isOpen: boolean;
  onClose: () => void;
  onMemberClick: (uid: string) => void;
}

export function GroupDetailModal({
  conversation,
  currentUserUid,
  isOpen,
  onClose,
  onMemberClick,
}: GroupDetailModalProps) {
  if (!isOpen) return null;

  const isOwner = conversation.ownerUid === currentUserUid;
  const isAdmin = isOwner || (conversation.adminUids || []).includes(currentUserUid);

  const [isUpdating, setIsUpdating] = useState(false);

  // Promote to admin
  const handlePromote = async (memberUid: string) => {
    if (!isOwner) return;
    triggerHaptic('tap');
    setIsUpdating(true);
    try {
      const currentAdmins = conversation.adminUids || [];
      const updatedAdmins = Array.from(new Set([...currentAdmins, memberUid]));
      const convRef = doc(db, 'conversations', conversation.id);
      logFirestoreWrite('GroupDetailModal:promote', `conversations/${conversation.id}`, 'update');
      await updateDoc(convRef, { adminUids: updatedAdmins, updatedAt: serverTimestamp() });
      conversation.adminUids = updatedAdmins;
    } catch (err) {
      console.error('Failed to promote:', err);
    } finally {
      setIsUpdating(false);
    }
  };

  // Remove member
  const handleRemoveMember = async (memberUid: string) => {
    if (!isAdmin) return;
    triggerHaptic('warning');
    setIsUpdating(true);
    try {
      const updatedParticipants = conversation.participants.filter((id) => id !== memberUid);
      const updatedAdmins = (conversation.adminUids || []).filter((id) => id !== memberUid);
      const convRef = doc(db, 'conversations', conversation.id);
      logFirestoreWrite('GroupDetailModal:removeMember', `conversations/${conversation.id}`, 'update');
      await updateDoc(convRef, {
        participants: updatedParticipants,
        adminUids: updatedAdmins,
        updatedAt: serverTimestamp(),
      });
      conversation.participants = updatedParticipants;
    } catch (err) {
      console.error('Failed to remove member:', err);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-[32px] bg-[#121622] border border-[#232a3d] p-6 shadow-2xl space-y-5 text-left relative overflow-hidden max-h-[85vh] flex flex-col">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-accent-primary/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 flex items-center justify-center text-accent-primary font-black text-lg overflow-hidden shadow">
              {conversation.avatarUrl ? (
                <img src={conversation.avatarUrl} alt={conversation.title} className="w-full h-full object-cover" />
              ) : (
                (conversation.title || 'GR').slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight leading-snug">
                {conversation.title}
              </h3>
              <p className="text-xs text-[#8c94a8]">
                {conversation.participants.length} members · Created circle
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-text-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Group Description */}
        {conversation.description && (
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs text-text-secondary leading-relaxed">
            {conversation.description}
          </div>
        )}

        {/* Accountability Goal Banner */}
        {conversation.isAccountabilityGroup && (
          <div className="p-3.5 rounded-2xl bg-accent-primary/10 border border-accent-primary/25 space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-accent-primary">
              <Flame className="w-4 h-4 fill-accent-primary" />
              <span>Accountability Target</span>
            </div>
            <p className="text-xs text-white">
              {conversation.accountabilityGoal || 'Daily habit completion & streak consistency'}
            </p>
          </div>
        )}

        {/* Members List */}
        <div className="space-y-2 flex-1 overflow-y-auto pr-1">
          <h4 className="text-xs font-bold text-text-secondary uppercase tracking-wider">
            Group Members ({conversation.participants.length})
          </h4>

          <div className="space-y-1.5">
            {conversation.participants.map((uid) => {
              const detail = conversation.participantDetails[uid];
              const memberIsOwner = uid === conversation.ownerUid;
              const memberIsAdmin = memberIsOwner || (conversation.adminUids || []).includes(uid);
              const isSelf = uid === currentUserUid;

              return (
                <div
                  key={uid}
                  className="p-2.5 rounded-2xl bg-white/5 border border-white/5 flex items-center justify-between hover:bg-white/[0.08] transition-colors"
                >
                  <div
                    onClick={() => onMemberClick(uid)}
                    className="flex items-center gap-2.5 cursor-pointer flex-1"
                  >
                    <div className="w-8 h-8 rounded-full bg-surface-card border border-white/10 flex items-center justify-center text-xs font-bold text-accent-primary overflow-hidden">
                      {detail?.avatarUrl ? (
                        <img src={detail.avatarUrl} alt={detail.username} className="w-full h-full object-cover" />
                      ) : (
                        (detail?.username || 'U').slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white">
                          {detail?.displayName || detail?.username || 'Member'}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] text-accent-primary font-semibold">(You)</span>
                        )}
                      </div>
                      <span className="text-[10px] text-cyan-400 font-mono">
                        @{detail?.username || 'user'}
                      </span>
                    </div>
                  </div>

                  {/* Badges and Actions */}
                  <div className="flex items-center gap-1.5">
                    {memberIsOwner ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-bold">
                        <Crown className="w-3 h-3" />
                        <span>Owner</span>
                      </span>
                    ) : memberIsAdmin ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-primary/10 text-accent-primary border border-accent-primary/20 text-[10px] font-bold">
                        <Shield className="w-3 h-3" />
                        <span>Admin</span>
                      </span>
                    ) : null}

                    {/* Admin management buttons */}
                    {isOwner && !memberIsOwner && !memberIsAdmin && (
                      <button
                        onClick={() => handlePromote(uid)}
                        disabled={isUpdating}
                        className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-[10px] text-accent-primary font-semibold cursor-pointer"
                        title="Promote to admin"
                      >
                        Make Admin
                      </button>
                    )}

                    {isAdmin && !memberIsOwner && !isSelf && (
                      <button
                        onClick={() => handleRemoveMember(uid)}
                        disabled={isUpdating}
                        className="p-1 rounded-md text-red-400 hover:bg-red-500/10 cursor-pointer"
                        title="Remove member"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Leave Group */}
        <div className="pt-2 border-t border-white/5 shrink-0">
          <button
            onClick={() => handleRemoveMember(currentUserUid)}
            disabled={isUpdating}
            className="w-full py-2.5 rounded-2xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-400 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Leave Group</span>
          </button>
        </div>
      </div>
    </div>
  );
}
