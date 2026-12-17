import React from 'react';
import { Clock, CheckCircle2, Ban, ShieldAlert, UserCheck, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export type FriendRequestStatusType =
  | 'pending'
  | 'accepted'
  | 'blocked'
  | 'rejected'
  | 'cancelled'
  | 'REQUEST_SENT'
  | 'REQUEST_RECEIVED'
  | 'FRIENDS'
  | 'BLOCKED'
  | 'NOT_CONNECTED'
  | string;

interface FriendRequestStatusBadgeProps {
  status: FriendRequestStatusType;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  showDot?: boolean;
  customLabel?: string;
  className?: string;
  subtle?: boolean;
}

/**
 * Normalizes input status string into canonical categories:
 * 'pending' | 'accepted' | 'blocked' | 'rejected' | 'unknown'
 */
export function normalizeFriendRequestStatus(
  status: FriendRequestStatusType
): 'pending' | 'accepted' | 'blocked' | 'rejected' | 'unknown' {
  const s = (status || '').toLowerCase().trim();
  if (s === 'pending' || s === 'request_sent' || s === 'request_received') {
    return 'pending';
  }
  if (s === 'accepted' || s === 'friends' || s === 'friend') {
    return 'accepted';
  }
  if (s === 'blocked') {
    return 'blocked';
  }
  if (s === 'rejected' || s === 'cancelled' || s === 'declined') {
    return 'rejected';
  }
  return 'unknown';
}

/**
 * Highly distinct, accessible visual state indicator for Friend Request & Social relationship states:
 * - 'Pending' (Warm Amber with pulsing radar dot & Clock icon)
 * - 'Accepted' (Emerald with checkmark icon)
 * - 'Blocked' (Crimson Rose with shield/ban icon)
 */
export const FriendRequestStatusBadge: React.FC<FriendRequestStatusBadgeProps> = ({
  status,
  size = 'sm',
  showIcon = true,
  showDot = true,
  customLabel,
  className,
  subtle = false,
}) => {
  const normalized = normalizeFriendRequestStatus(status);

  if (normalized === 'unknown' && !customLabel) {
    return null;
  }

  const sizeClasses = {
    xs: 'text-[9px] px-1.5 py-0.5 gap-1 font-semibold tracking-tight',
    sm: 'text-[10px] px-2 py-0.5 gap-1.5 font-bold tracking-tight',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-bold',
    lg: 'text-sm px-3.5 py-1.5 gap-2 font-black',
  }[size];

  const iconSizes = {
    xs: 'w-2.5 h-2.5',
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size];

  // Specific state themes
  if (normalized === 'pending') {
    const label = customLabel || (status === 'REQUEST_SENT' ? 'Request Sent' : status === 'REQUEST_RECEIVED' ? 'Request Received' : 'Pending');
    return (
      <span
        title={`Friend request status: ${label}`}
        className={cn(
          'inline-flex items-center rounded-full select-none transition-all duration-200 border',
          subtle
            ? 'bg-amber-500/10 border-amber-500/20 text-amber-300'
            : 'bg-gradient-to-r from-amber-500/15 to-amber-600/10 border-amber-500/35 text-amber-300 shadow-xs shadow-amber-500/10',
          sizeClasses,
          className
        )}
      >
        {showDot && (
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
          </span>
        )}
        {showIcon && <Clock className={cn(iconSizes, 'text-amber-400 shrink-0')} />}
        <span className="truncate">{label}</span>
      </span>
    );
  }

  if (normalized === 'accepted') {
    const label = customLabel || 'Accepted';
    return (
      <span
        title={`Friend request status: ${label}`}
        className={cn(
          'inline-flex items-center rounded-full select-none transition-all duration-200 border',
          subtle
            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
            : 'bg-gradient-to-r from-emerald-500/15 to-emerald-600/10 border-emerald-500/35 text-emerald-300 shadow-xs shadow-emerald-500/10',
          sizeClasses,
          className
        )}
      >
        {showDot && (
          <span className="inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400"></span>
        )}
        {showIcon && <CheckCircle2 className={cn(iconSizes, 'text-emerald-400 shrink-0')} />}
        <span className="truncate">{label}</span>
      </span>
    );
  }

  if (normalized === 'blocked') {
    const label = customLabel || 'Blocked';
    return (
      <span
        title={`Friend request status: ${label}`}
        className={cn(
          'inline-flex items-center rounded-full select-none transition-all duration-200 border',
          subtle
            ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
            : 'bg-gradient-to-r from-rose-500/20 to-red-600/15 border-rose-500/40 text-rose-300 shadow-xs shadow-rose-500/10',
          sizeClasses,
          className
        )}
      >
        {showDot && (
          <span className="inline-flex rounded-full h-1.5 w-1.5 bg-rose-500"></span>
        )}
        {showIcon && <Ban className={cn(iconSizes, 'text-rose-400 shrink-0')} />}
        <span className="truncate">{label}</span>
      </span>
    );
  }

  if (normalized === 'rejected') {
    const label = customLabel || 'Declined';
    return (
      <span
        title={`Friend request status: ${label}`}
        className={cn(
          'inline-flex items-center rounded-full select-none transition-all duration-200 border border-white/10 bg-white/5 text-[#8c94a8]',
          sizeClasses,
          className
        )}
      >
        {showIcon && <XCircle className={cn(iconSizes, 'text-[#8c94a8] shrink-0')} />}
        <span className="truncate">{label}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full select-none border border-white/10 bg-white/5 text-white/70',
        sizeClasses,
        className
      )}
    >
      <span className="truncate">{customLabel || status}</span>
    </span>
  );
};

export default FriendRequestStatusBadge;
