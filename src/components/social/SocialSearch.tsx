import React from 'react';
import { Search, X, UserPlus, Ban } from 'lucide-react';
import { cn } from '../../lib/utils';
import { PublicUserProfile } from '../../lib/usernameService';
import { useUserSearch } from '../../lib/searchService';
import { FriendRelation, FriendRequest } from '../../lib/socialService';
import FriendRequestStatusBadge from './FriendRequestStatusBadge';

interface SocialSearchProps {
  friends: FriendRelation[];
  requests: FriendRequest[];
  onSendRequest: (targetUsername: string) => Promise<void>;
  currentUid?: string;
  blockedUserIds?: Set<string>;
  onUnblock?: (targetUid: string) => Promise<void>;
}

export default function SocialSearch({
  friends,
  requests,
  onSendRequest,
  currentUid,
  blockedUserIds,
  onUnblock,
}: SocialSearchProps) {
  const {
    searchQuery,
    setSearchQuery,
    results: searchResults,
    isLoading: isSearching,
    error: searchError,
  } = useUserSearch(currentUid, 350);

  return (
    <div className="p-4 rounded-[24px] bg-surface-card border border-[#1f232c] space-y-3 text-left">
      <h3 className="text-xs font-bold text-white uppercase tracking-wider">
        Search People
      </h3>
      
      <div className="relative">
        <Search className="w-4 h-4 text-[#7d8495] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search by name or @username..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-10 h-11 rounded-xl bg-background border border-[#222838] text-xs text-white placeholder:text-[#656d82] focus:outline-none focus:border-accent-primary transition-colors font-mono"
        />
        {searchQuery && (
          <button
            onClick={() => {
              setSearchQuery('');
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7d8495] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Live Search Status & Results */}
      <div className="space-y-2">
        {searchQuery.trim().length === 0 && (
          <p className="text-[11px] text-[#7d8495] italic">Search by username or name</p>
        )}
        
        {isSearching && (
          <div className="flex items-center gap-2 text-[11px] text-white/60">
            <span className="w-3.5 h-3.5 border-2 border-white/60 border-t-transparent rounded-full animate-spin" />
            <span>Searching...</span>
          </div>
        )}

        {searchError && (
          <p className="text-[11px] text-red-400 font-medium">✗ {searchError}</p>
        )}

        {!isSearching && searchQuery.trim().length >= 2 && searchResults.length === 0 && (
          <p className="text-[11px] text-[#7d8495] font-medium">No users found</p>
        )}

        {!isSearching && searchResults.length > 0 && (
          <div className="p-1 rounded-xl bg-[#0e111a] border border-[#242c40] divide-y divide-white/5 max-h-56 overflow-y-auto">
            {searchResults.map((u) => {
              const isBlocked = blockedUserIds?.has(u.uid);
              const isAlreadyFriend = friends.some((f) => f.friendUid === u.uid);
              const outgoingRequest = requests.find((r) => r.receiverUid === u.uid && r.status === 'pending');
              const incomingRequest = requests.find((r) => r.senderUid === u.uid && r.status === 'pending');
              const isRequestPending = Boolean(outgoingRequest || incomingRequest);
              
              return (
                <div
                  key={u.uid}
                  className="flex items-center justify-between p-2.5 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt={u.displayName}
                        className="w-8 h-8 rounded-full object-cover border border-accent-primary/25"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-accent-primary/15 border border-accent-primary/20 flex items-center justify-center text-accent-primary font-bold text-xs select-none">
                        {u.username.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h5 className="text-xs font-bold text-white">{u.displayName || u.username}</h5>
                        <span className="text-[10px] font-mono text-cyan-400">@{u.username}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] text-[#7d8495]">
                        <span className="text-amber-400 font-semibold">🔥 {u.streak || 0}d streak</span>
                        <span>·</span>
                        <span>{u.lifetimeXP || 0} XP</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isBlocked ? (
                      <div className="flex items-center gap-1.5">
                        <FriendRequestStatusBadge status="blocked" size="sm" />
                        {onUnblock && (
                          <button
                            onClick={() => onUnblock(u.uid)}
                            className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-[10px] font-medium transition-colors cursor-pointer"
                          >
                            Unblock
                          </button>
                        )}
                      </div>
                    ) : isAlreadyFriend ? (
                      <FriendRequestStatusBadge status="accepted" size="sm" customLabel="Accepted" />
                    ) : isRequestPending ? (
                      <FriendRequestStatusBadge
                        status="pending"
                        size="sm"
                        customLabel={incomingRequest ? "Incoming" : "Pending"}
                      />
                    ) : (
                      <button
                        onClick={() => onSendRequest(u.username)}
                        className="px-3 py-1.5 rounded-lg bg-accent-primary hover:bg-[#9eff38] text-black font-bold text-[10px] tracking-tight active:scale-95 transition-all cursor-pointer flex items-center gap-1 shadow-xs"
                      >
                        <UserPlus className="w-3 h-3 stroke-[2.5]" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
