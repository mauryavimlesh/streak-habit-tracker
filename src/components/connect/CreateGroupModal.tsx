import React, { useState } from 'react';
import { Users, Target, Flame, X, Check, Shield } from 'lucide-react';
import { FriendRelation } from '../../lib/socialService';
import { createGroupConversation } from '../../lib/connect/chatService';
import { Conversation } from '../../lib/connect/connectTypes';
import { triggerHaptic } from '../../lib/haptics';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  friends: FriendRelation[];
  currentUser: { uid: string; username: string; displayName: string; avatarUrl?: string };
  onGroupCreated: (group: Conversation) => void;
}

export function CreateGroupModal({
  isOpen,
  onClose,
  friends,
  currentUser,
  onGroupCreated,
}: CreateGroupModalProps) {
  if (!isOpen) return null;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isAccountability, setIsAccountability] = useState(true);
  const [accountabilityGoal, setAccountabilityGoal] = useState('');
  const [selectedFriendUids, setSelectedFriendUids] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSelectFriend = (uid: string) => {
    triggerHaptic('tap');
    setSelectedFriendUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a group title.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    triggerHaptic('tap');

    try {
      const selectedMembers = friends
        .filter((f) => selectedFriendUids.includes(f.friendUid))
        .map((f) => ({
          uid: f.friendUid,
          username: f.friendUsername,
          displayName: f.friendDisplayName || f.friendUsername,
          avatarUrl: f.friendAvatarUrl,
        }));

      const group = await createGroupConversation({
        creator: currentUser,
        title: title.trim(),
        description: description.trim(),
        members: selectedMembers,
        isAccountabilityGroup: isAccountability,
        accountabilityGoal: accountabilityGoal.trim(),
      });

      triggerHaptic('success');
      onGroupCreated(group);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to create group.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-[32px] bg-[#121622] border border-[#232a3d] p-6 shadow-2xl space-y-5 text-left relative overflow-hidden max-h-[90vh] flex flex-col">
        {/* Glow */}
        <div className="absolute top-0 right-0 w-44 h-44 bg-accent-primary/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">Create Group</h3>
              <p className="text-xs text-[#8c94a8]">Study room & accountability circle</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-text-muted hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
            {error}
          </div>
        )}

        {/* Scrollable Form */}
        <form onSubmit={handleCreate} className="space-y-4 overflow-y-auto flex-1 pr-1">
          {/* Title */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-text-secondary">Group Name *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. JEE Study Circle, 30-Day Workout Challenge"
              className="w-full bg-[#181d2a] border border-white/10 rounded-2xl px-4 py-2.5 text-sm text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50"
            />
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-text-secondary">Description (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Group rules, focus targets, study schedule"
              className="w-full bg-[#181d2a] border border-white/10 rounded-2xl px-4 py-2.5 text-xs text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50"
            />
          </div>

          {/* Accountability Mode Toggle */}
          <div
            onClick={() => setIsAccountability(!isAccountability)}
            className="p-3.5 rounded-2xl bg-white/5 border border-white/10 hover:border-accent-primary/30 transition-all cursor-pointer flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <Flame className="w-5 h-5 text-accent-primary fill-accent-primary" />
              <div>
                <p className="text-xs font-bold text-white">Accountability Group</p>
                <p className="text-[11px] text-text-muted">Allow members to share streaks & habit milestones</p>
              </div>
            </div>
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                isAccountability
                  ? 'bg-accent-primary border-accent-primary text-black'
                  : 'border-white/20'
              }`}
            >
              {isAccountability && <Check className="w-4 h-4 font-bold" />}
            </div>
          </div>

          {isAccountability && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-accent-primary">Specific Group Target (optional)</label>
              <input
                type="text"
                value={accountabilityGoal}
                onChange={(e) => setAccountabilityGoal(e.target.value)}
                placeholder="e.g. 4 study hours daily, 20 pushups daily"
                className="w-full bg-[#181d2a] border border-accent-primary/20 rounded-2xl px-4 py-2 text-xs text-white placeholder:text-text-muted focus:outline-none focus:border-accent-primary/50"
              />
            </div>
          )}

          {/* Add Friends List */}
          <div className="space-y-2 pt-2">
            <label className="text-xs font-semibold text-text-secondary flex items-center justify-between">
              <span>Add Friends ({selectedFriendUids.length} selected)</span>
              <span className="text-[11px] text-text-muted">{friends.length} available</span>
            </label>

            {friends.length === 0 ? (
              <p className="text-xs text-text-muted py-2">
                No friends yet. You can invite friends after creating the group!
              </p>
            ) : (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {friends.map((f) => {
                  const isSelected = selectedFriendUids.includes(f.friendUid);
                  return (
                    <div
                      key={f.friendUid}
                      onClick={() => toggleSelectFriend(f.friendUid)}
                      className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-accent-primary/10 border-accent-primary/40 text-white'
                          : 'bg-white/5 border-white/5 text-text-secondary hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-surface-card border border-white/10 flex items-center justify-center text-xs font-bold text-accent-primary overflow-hidden">
                          {f.friendAvatarUrl ? (
                            <img src={f.friendAvatarUrl} alt={f.friendUsername} className="w-full h-full object-cover" />
                          ) : (
                            f.friendUsername.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white leading-tight">
                            {f.friendDisplayName || f.friendUsername}
                          </p>
                          <p className="text-[10px] text-cyan-400 font-mono leading-tight">
                            @{f.friendUsername}
                          </p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border text-[10px] ${
                          isSelected ? 'bg-accent-primary border-accent-primary text-black' : 'border-white/20'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 font-bold" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3.5 rounded-2xl bg-accent-primary hover:bg-accent-primary/90 text-black font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(163,230,53,0.35)] cursor-pointer mt-4 disabled:opacity-50"
          >
            <Users className="w-4 h-4" />
            <span>Create Group</span>
          </button>
        </form>
      </div>
    </div>
  );
}
