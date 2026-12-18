import React, { useState } from 'react';
import { ArrowRight, ExternalLink, Play, Search, UserPlus } from 'lucide-react';
import { EqualizerBars, PremiumAvatar } from './shared';
import type {
  PremiumLiveRoom,
  PremiumSocialFriend,
  SocialSubTab,
} from './types';
import './streak-premium.css';
import {MeetJoin} from '../social/MeetJoin';

export interface StreakSocialViewProps {
  onStartRoom?:()=>void;
  onSolo?:()=>void;
  friends: PremiumSocialFriend[];
  requestCount?: number;
  liveRoom?: PremiumLiveRoom | null;
  activeTab?: SocialSubTab;
  onTabChange?: (tab: SocialSubTab) => void;
  onSearchClick: () => void;
  onAddFriendClick: () => void;
  onJoinRoom: (roomId: string) => void;
  onSelectFriend?: (friend: PremiumSocialFriend) => void;
  onStudyWithMeClick?: () => void;
  dock?: React.ReactNode;
}

export function StreakSocialView({
  friends,onStartRoom,onSolo,
  requestCount,
  liveRoom,
  activeTab: controlledTab,
  onTabChange,
  onSearchClick,
  onAddFriendClick,
  onJoinRoom,
  onSelectFriend,
  onStudyWithMeClick,
  dock,
}: StreakSocialViewProps) {
  const [internalTab, setInternalTab] = useState<SocialSubTab>('friends');
  const currentTab = controlledTab ?? internalTab;

  const setTab = (tab: SocialSubTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };


  return (
    <div className="sp-shell sp-shell--amber">
      <header className="sp-header">
        <h1 className="sp-title-xl">Connect</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={onSearchClick}
            className="sp-btn-reset sp-icon-circle"
            aria-label="Search people"
          >
            <Search size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onAddFriendClick}
            className="sp-btn-reset sp-icon-circle"
            aria-label="Invite friends"
          >
            <UserPlus size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      {currentTab==='friends' && onStartRoom && onSolo && <>
        <section className="study-launch">
          <svg viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="copper"><stop stopColor="#a54c24" stopOpacity="0"/><stop offset=".65" stopColor="#ffb277"/><stop offset="1" stopColor="#a45029"/></linearGradient></defs>
            {Array.from({length:38},(_,i)=><path key={i} d={`M 50 120 C 200 ${115-i*3} 264 ${160+i} 375 ${-42+i*3}`} stroke="url(#copper)" strokeWidth=".9" opacity={.85-i*.02} fill="none"/>)}
          </svg>
          <h2>Study together</h2>
          <div><button type="button" onClick={onStartRoom}>Start room <ArrowRight size={16}/></button>
          <button type="button" onClick={onSolo}>Study solo</button></div>
        </section>
        <MeetJoin/>
        {friends.some(f=>f.isOnline||f.isFocusing)&&<div className="people-strip">
          {friends.filter(f=>f.isOnline||f.isFocusing).map(f=><button key={f.id} type="button" className="sp-btn-reset" onClick={()=>onSelectFriend?.(f)}>
            <PremiumAvatar name={f.name} avatarUrl={f.avatarUrl} size={42}/><strong>{f.name}</strong>
          </button>)}
        </div>}
      </>}
      <div className="sp-segmented" role="tablist" aria-label="Social sections">
        {(['friends', 'rooms', 'challenges'] as SocialSubTab[]).map((tab) => {
          const isActive = currentTab === tab;
          const label = tab === 'rooms' ? 'Groups' : tab.charAt(0).toUpperCase() + tab.slice(1);
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(tab)}
              className={`sp-btn-reset sp-segmented-tab ${isActive ? 'sp-segmented-tab--active' : ''}`}
            >
              {label}{tab === 'friends' && !!requestCount && ' · '+requestCount}
            </button>
          );
        })}
      </div>

      {currentTab === 'friends' && (
        <>
          {liveRoom?.id && liveRoom.isLive && (
            <section
              className="sp-amber-card"
              aria-label={`Live room: ${liveRoom.title}`}
              style={{ padding: 16, marginBottom: 14 }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  color: 'rgba(255, 225, 195, 0.85)',
                  marginBottom: 4,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '9999px',
                    background: liveRoom.isLive ? '#ff8a24' : 'rgba(255,255,255,0.4)',
                    boxShadow: liveRoom.isLive ? '0 0 10px #ff8a24' : 'none',
                  }}
                />
                <span>{liveRoom.isLive ? 'Live now' : liveRoom.id ? 'Last room' : 'Study together'}</span>
              </div>

              <h2 className="sp-title-md" style={{ fontSize: '1.2rem', marginBottom: 12 }}>
                {liveRoom.title}
              </h2>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <div className="sp-avatar-stack">
                    {liveRoom.participantAvatars.slice(0, 3).map((p) => (
                      <span key={p.id} className="sp-avatar-stack-item">
                        <PremiumAvatar name={p.name} avatarUrl={p.avatarUrl} size={26} />
                      </span>
                    ))}
                  </div>
                  <span
                    className="sp-tabular"
                    style={{ fontSize: '0.84rem', color: 'rgba(255,255,255,0.78)', }}
                  >
                    {liveRoom.id ? liveRoom.participantCount+' studying' : 'Invite friends'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onJoinRoom(liveRoom.id)}
                  className="sp-btn-reset sp-pill-btn sp-amber-cta"
                  style={{ padding: '0 14px', minHeight: 38, fontSize: '0.84rem' }}
                >
                  <span>{liveRoom.id?'Open room':'Rooms'}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </section>
          )}

          <section className="sp-amber-card" aria-label="Friends list" style={{ padding: '14px 14px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <h2 className="sp-title-md" style={{ fontSize: '1.12rem' }}>
                Friends
              </h2>
              <span
                className="sp-tabular"
                style={{
                  minWidth: 26,
                  height: 26,
                  padding: '0 8px',
                  borderRadius: '9999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: 'rgba(255,255,255,0.86)',
                }}
              >
                {friends.length}
              </span>
            </div>

            {friends.length === 0 ? (
              <div style={{ padding: '18px 4px', textAlign: 'center', color: 'var(--sp-text-muted)', fontSize: '0.88rem' }}>
                <button className="sp-btn-reset sp-pill-btn" onClick={onSearchClick}><Search size={17}/>Find by username</button>
              </div>
            ) : (
              <div>
                {friends.map((friend) => (
                  <button
                    key={friend.id}
                    type="button"
                    onClick={() => onSelectFriend?.(friend)}
                    className="sp-btn-reset sp-friend-row"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <PremiumAvatar name={friend.name} avatarUrl={friend.avatarUrl} size={40} />
                        <span
                          aria-label={friend.isOnline ? 'Online' : 'Offline'}
                          style={{
                            position: 'absolute',
                            right: 0,
                            bottom: 0,
                            width: 10,
                            height: 10,
                            borderRadius: '9999px',
                            background: friend.isOnline ? '#22c55e' : '#71717a',
                            border: '2px solid #1e1007',
                          }}
                        />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '0.95rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {friend.name}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--sp-text-muted)' }}>
                          {friend.statusText}
                        </div>
                      </div>
                    </div>

                    {typeof friend.focusMinutes === 'number' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <EqualizerBars bars={[6, 12, 8, 13]} live={!!friend.isFocusing} />
                        <span className="sp-tabular" style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.86)' }}>
                          {friend.focusMinutes}m in room
                        </span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {onStudyWithMeClick && (
              <button
                type="button"
                onClick={onStudyWithMeClick}
                className="sp-btn-reset"
                style={{
                  marginTop: 8,
                  width: '100%',
                  minHeight: 44,
                  padding: '8px 12px',
                  borderRadius: 14,
                  background: 'rgba(255, 190, 135, 0.06)',
                  border: '1px solid rgba(255, 175, 110, 0.14)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.9rem', fontWeight: 600 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 26,
                      height: 18,
                      borderRadius: 5,
                      background: '#dc2626',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Play size={11} fill="#fff" color="#fff" />
                  </span>
                  <span>Study with me</span>
                </span>
                <ExternalLink size={16} style={{ color: 'var(--sp-text-muted)' }} aria-hidden="true" />
              </button>
            )}
          </section>
        </>
      )}

      {dock}
    </div>
  );
}
