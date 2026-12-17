import React, { useState } from 'react';
import { Lock, Play, Plus, Search, Users } from 'lucide-react';
import { MemberProfileSheet } from './MemberProfileSheet';
import { ReportModal } from './ReportModal';
import {
  canAddMemberToGroup,
  ConnectUserProfile,
  MAX_PRIVATE_GROUP_MEMBERS,
  PrivateStudyGroup,
  redactProfileByPrivacy,
  RejoinTarget,
  ReportSubmission,
} from './types';
import './connect-copper.css';

export interface ConnectHubViewProps {
  currentUserId: string;
  groups: PrivateStudyGroup[];
  friends: ConnectUserProfile[];
  rejoinTarget?: RejoinTarget | null;
  blockedUserIds: string[];
  onOneTapRejoin: (target: RejoinTarget) => void;
  onEnterGroupRoom: (groupId: string) => void;
  onCreateGroup: (name: string) => Promise<void> | void;
  onAddFriendToGroup?: (groupId: string, friendId: string) => Promise<void> | void;
  onSearchClick?: () => void;
  onToggleBlockUser: (userId: string) => void;
  onSubmitReport: (report: ReportSubmission) => Promise<void> | void;
  dock?: React.ReactNode;
}

export function ConnectHubView({
  currentUserId,
  groups,
  friends,
  rejoinTarget,
  blockedUserIds,
  onOneTapRejoin,
  onEnterGroupRoom,
  onCreateGroup,
  onAddFriendToGroup,
  onSearchClick,
  onToggleBlockUser,
  onSubmitReport,
  dock,
}: ConnectHubViewProps) {
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [inviteGroupId, setInviteGroupId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<ConnectUserProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'participant';
    targetId: string;
    targetName?: string;
  } | null>(null);

  const blockedSet = new Set(blockedUserIds);
  const visibleFriends = friends.filter((f) => !blockedSet.has(f.id));

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newGroupName.trim();
    if (!trimmed) return;
    await onCreateGroup(trimmed);
    setNewGroupName('');
    setCreatingGroup(false);
  };

  const handleInviteFriend = async (group: PrivateStudyGroup, friendId: string) => {
    const check = canAddMemberToGroup(group.memberIds, friendId, group.maxMembers ?? MAX_PRIVATE_GROUP_MEMBERS);
    if (!check.allowed) {
      setInviteError(check.reason || 'Cannot add friend.');
      return;
    }
    setInviteError(null);
    await onAddFriendToGroup?.(group.id, friendId);
    setInviteGroupId(null);
  };

  return (
    <div className="co-shell">
      <header className="co-header">
        <h1 className="co-title">Connect</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onSearchClick && (
            <button type="button" onClick={onSearchClick} className="co-btn co-icon-btn" aria-label="Search friends and groups">
              <Search size={18} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreatingGroup((prev) => !prev)}
            className="co-btn co-pill co-copper-cta"
            style={{ minHeight: 40 }}
          >
            <Plus size={15} aria-hidden="true" />
            <span>New Group</span>
          </button>
        </div>
      </header>

      {/* One-Tap Rejoin Banner */}
      {rejoinTarget && (
        <section className="co-card" aria-label="One-tap rejoin" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--co-copper-soft)', marginBottom: 2 }}>
                Resume session · {rejoinTarget.mode}
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {rejoinTarget.groupName}
              </div>
              <div className="co-tabular" style={{ fontSize: '0.78rem', color: 'var(--co-text-muted)' }}>
                {rejoinTarget.activeCount} studying right now
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOneTapRejoin(rejoinTarget)}
              className="co-btn co-pill co-copper-cta"
            >
              <Play size={14} fill="#140d09" aria-hidden="true" />
              <span>Rejoin</span>
            </button>
          </div>
        </section>
      )}

      {/* Create Private Group Inline Form */}
      {creatingGroup && (
        <form onSubmit={handleCreateSubmit} className="co-card" style={{ padding: 14, marginBottom: 14 }}>
          <label htmlFor="co-new-group" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
            New Permanent Private Group (up to {MAX_PRIVATE_GROUP_MEMBERS} friends)
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="co-new-group"
              type="text"
              maxLength={48}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g. Evening Physics Circle"
              className="co-input"
            />
            <button type="submit" className="co-btn co-pill co-copper-cta">
              Create
            </button>
          </div>
        </form>
      )}

      {/* Permanent Private Groups */}
      <section aria-label="Permanent private groups" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Private Groups</h2>
          <span className="co-tabular" style={{ fontSize: '0.76rem', color: 'var(--co-text-muted)' }}>
            Max {MAX_PRIVATE_GROUP_MEMBERS} friends
          </span>
        </div>

        {groups.length === 0 ? (
          <div className="co-card" style={{ padding: 20, textAlign: 'center', color: 'var(--co-text-muted)', fontSize: '0.86rem' }}>
            No private groups yet. Create a space for up to 12 close friends.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {groups.map((group) => {
              const cap = Math.min(MAX_PRIVATE_GROUP_MEMBERS, group.maxMembers ?? MAX_PRIVATE_GROUP_MEMBERS);
              const isManagingInvite = inviteGroupId === group.id;
              return (
                <article key={group.id} className="co-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Lock size={13} style={{ color: 'var(--co-copper)' }} aria-hidden="true" />
                        <span style={{ fontWeight: 700, fontSize: '0.96rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {group.name}
                        </span>
                      </div>
                      <div className="co-tabular" style={{ fontSize: '0.78rem', color: 'var(--co-text-muted)', marginTop: 3 }}>
                        {group.memberIds.length}/{cap} members · {group.activeStudyingCount} studying
                        {group.activeRoomMode ? ` · ${group.activeRoomMode}` : ''}
                      </div>
                      {group.lastMessagePreview && (
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: 'rgba(245, 239, 235, 0.5)',
                            marginTop: 4,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {group.lastMessagePreview}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {onAddFriendToGroup && group.hostId === currentUserId && (
                        <button
                          type="button"
                          onClick={() => {
                            setInviteError(null);
                            setInviteGroupId(isManagingInvite ? null : group.id);
                          }}
                          className="co-btn co-pill"
                          style={{ minHeight: 34, padding: '0 10px', fontSize: '0.78rem' }}
                          aria-label={`Add friend to ${group.name}`}
                        >
                          <Users size={13} aria-hidden="true" />
                          <span>+</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEnterGroupRoom(group.id)}
                        className="co-btn co-pill co-copper-cta"
                        style={{ minHeight: 36, padding: '0 14px', fontSize: '0.82rem' }}
                      >
                        Enter
                      </button>
                    </div>
                  </div>

                  {isManagingInvite && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(197, 139, 103, 0.14)' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: 6 }}>
                        Add friend to group ({group.memberIds.length}/{cap})
                      </div>
                      {inviteError && (
                        <div role="alert" style={{ fontSize: '0.76rem', color: '#fca5a5', marginBottom: 6 }}>
                          {inviteError}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {visibleFriends
                          .filter((f) => !group.memberIds.includes(f.id))
                          .map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => handleInviteFriend(group, f.id)}
                              className="co-btn co-pill"
                              style={{ minHeight: 32, padding: '0 10px', fontSize: '0.76rem' }}
                            >
                              + {f.name}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Study Presence & Privacy-Controlled Profiles */}
      <section className="co-card" aria-label="Friends live study presence" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>Friends Presence</h2>
          <span className="co-tabular" style={{ fontSize: '0.78rem', color: 'var(--co-text-muted)' }}>
            {visibleFriends.length}
          </span>
        </div>

        {visibleFriends.length === 0 ? (
          <div style={{ padding: 14, textAlign: 'center', color: 'var(--co-text-muted)', fontSize: '0.84rem' }}>
            No friends visible right now.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {visibleFriends.map((friend) => {
              const redacted = redactProfileByPrivacy(friend, friend.id === currentUserId);
              return (
                <button
                  key={friend.id}
                  type="button"
                  onClick={() => setSelectedProfile(friend)}
                  className="co-btn"
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 6px',
                    borderRadius: 12,
                    textAlign: 'left',
                    borderTop: '1px solid rgba(197, 139, 103, 0.08)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '9999px',
                        background: redacted.isFocusing ? 'var(--co-copper)' : redacted.isOnline ? '#22c55e' : '#52525b',
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {redacted.name}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--co-text-muted)' }}>
                        {redacted.subjectLabel
                          ? redacted.subjectLabel
                          : redacted.isFocusing
                          ? 'Studying (subject private)'
                          : redacted.isOnline
                          ? 'Online'
                          : 'Offline'}
                      </div>
                    </div>
                  </div>

                  {redacted.studyMinutesToday !== null ? (
                    <span className="co-tabular" style={{ fontSize: '0.8rem', color: 'var(--co-copper-soft)', flexShrink: 0 }}>
                      {redacted.studyMinutesToday}m today
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.74rem', color: 'var(--co-text-muted)', flexShrink: 0 }}>Private</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <MemberProfileSheet
        profile={selectedProfile}
        isSelf={selectedProfile?.id === currentUserId}
        onClose={() => setSelectedProfile(null)}
        onBlock={(uid) => {
          onToggleBlockUser(uid);
          setSelectedProfile(null);
        }}
        onReport={(uid, name) => {
          setSelectedProfile(null);
          setReportTarget({ targetType: 'participant', targetId: uid, targetName: name });
        }}
      />

      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmit={onSubmitReport}
      />

      {dock}
    </div>
  );
}
