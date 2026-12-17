import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Flame,
  Zap,
  Phone,
  Video,
  MessageSquare,
  UserCheck,
  UserPlus,
  UserMinus,
  UserX,
  ShieldAlert,
  Calendar,
  Sparkles,
  Award,
  ChevronRight,
  Share2,
  Copy,
  Lock,
  Globe,
  Users,
  Edit3,
  Check,
  Camera,
  Trash2,
  ArrowLeft,
  Activity,
  Award as BadgeIcon,
  ShieldCheck,
  MoreVertical,
} from 'lucide-react';
import { useAuth, UserProfile } from '../../lib/AuthContext';
import { triggerHaptic } from '../../lib/haptics';
import {
  FriendRelation,
  FriendRequest,
  getLocalFriends,
  getLocalFriendRequests,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriend,
  syncFriendsFromCloud,
  compareMutualHabits,
  getRelationshipState,
} from '../../lib/socialService';
import FriendRequestStatusBadge from '../social/FriendRequestStatusBadge';
import {
  checkUsernameAvailability,
  claimUsername,
  validateUsernameSyntax,
  getPublicProfileByUsername,
  PublicUserProfile,
} from '../../lib/usernameService';
import {
  getUserPrivacySettings,
  updateUserPrivacySettings,
  blockUser,
  unblockUser,
  submitReport,
  getBlockedUserIds,
} from '../../lib/connect/privacyService';
import { getLocalUnlockedAchievements, UserAchievement } from '../../lib/achievementService';
import { getDirectConversationId, getOrCreateDirectConversation } from '../../lib/connect/chatService';
import { doc, getDoc, getDocs, collection, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { logFirestoreRead } from '../../lib/firestoreLogger';
import { readFileAsDataUrl } from '../../lib/imageUtils';

interface UniversalUserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string | null;       // Pass either userId OR username
  username: string | null;     // Pass either userId OR username
  onNavigateToChat?: (conversationId: string) => void;
}

export function UniversalUserProfileModal({
  isOpen,
  onClose,
  userId,
  username,
  onNavigateToChat,
}: UniversalUserProfileModalProps) {
  const { user: currentUser, profile: myProfile, updateProfile, removeProfilePhoto, isGuest } = useAuth();

  // Loading states
  const [loading, setLoading] = useState(true);
  const [profileData, setProfileData] = useState<any | null>(null);
  const [relationship, setRelationship] = useState<'self' | 'friend' | 'request_sent' | 'request_received' | 'blocked' | 'none'>('none');
  const [pendingReqId, setPendingReqId] = useState<string | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<'overview' | 'comparison' | 'privacy' | 'achievements'>('overview');

  // Edit fields (for self)
  const [isEditing, setIsSavingEdit] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [usernameCheck, setUsernameCheck] = useState<{
    checking: boolean;
    available: boolean | null;
    error?: string;
  }>({ checking: false, available: true });

  // Privacy controls
  const [privacySettings, setPrivacySettings] = useState<any>({
    allowDiscovery: 'everyone',
    showOnlineStatus: true,
    showStreak: true,
    showXP: true,
    showAchievements: true,
    whoCanSeeStreak: 'everyone',
    whoCanSeeXP: 'everyone',
    whoCanSeeAchievements: 'everyone',
  });

  // Dialogs within profile
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [reportCategory, setReportCategory] = useState<string>('spam');
  const [reportDescription, setReportDescription] = useState('');
  const [isReporting, setIsReporting] = useState(false);

  const [showSecondaryMenu, setShowSecondaryMenu] = useState(false);
  const [showToast, setShowToast] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto-close menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowSecondaryMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Show visual toast notification
  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => {
      setShowToast(null);
    }, 3000);
  };

  // Fetch or resolve target profile
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setEditMode(false);
    setActiveTab('overview');

    async function loadProfile() {
      try {
        let targetUid = userId;
        let finalData: any = null;

        // 1. Resolve by username if userId is not given
        if (!targetUid && username) {
          const normUser = username.trim().toLowerCase();
          const pubProfile = await getPublicProfileByUsername(normUser);
          if (pubProfile) {
            targetUid = pubProfile.uid;
          }
        }

        const currentUid = currentUser?.uid;

        // 2. If it is ourselves (or guest viewing self)
        if (targetUid === currentUid || (!targetUid && isGuest)) {
          setRelationship('self');
          finalData = {
            uid: currentUid || 'guest',
            username: myProfile?.userName || '',
            displayName: myProfile?.displayName || myProfile?.name || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'User'),
            avatarUrl: myProfile?.avatarUrl || '',
            bio: myProfile?.bio || '',
            streak: (myProfile as any).streak || 0,
            bestStreak: (myProfile as any).bestStreak || 0,
            lifetimeXP: (myProfile as any).lifetimeXP || 0,
            level: (myProfile as any).level || 1,
            momentum: (myProfile as any).momentum || 0,
          };
          setProfileData(finalData);

          // Get privacy
          if (currentUid) {
            const priv = await getUserPrivacySettings(currentUid);
            setPrivacySettings(priv);
          }
          setLoading(false);
          return;
        }

        // 3. Resolve actual user from Firestore
        if (targetUid) {
          const userDocRef = doc(db, 'users', targetUid);
          logFirestoreRead('UniversalUserProfile:load', `users/${targetUid}`);
          const snap = await getDoc(userDocRef);

          if (snap.exists()) {
            const userData = snap.data();
            finalData = {
              uid: targetUid,
              username: userData.userName || '',
              displayName: userData.displayName || userData.name || 'STREAK User',
              avatarUrl: userData.avatarUrl || '',
              bio: userData.bio || '',
              streak: userData.streak || 0,
              bestStreak: userData.bestStreak || 0,
              lifetimeXP: userData.lifetimeXP || 0,
              level: userData.level || 1,
              momentum: userData.momentum || 0,
              privacy: userData.privacy || {},
            };
          } else {
            // Fallback to minimal public username record
            const pub = await getPublicProfileByUsername(username || '');
            if (pub) {
              finalData = {
                uid: pub.uid,
                username: pub.username,
                displayName: pub.displayName,
                avatarUrl: pub.avatarUrl || '',
                streak: pub.streak || 0,
                lifetimeXP: pub.lifetimeXP || 0,
                level: pub.level || 1,
                momentum: pub.momentum || 0,
                bio: '',
              };
            }
          }
        }

        if (!finalData) {
          setProfileData(null);
          setLoading(false);
          return;
        }

        setProfileData(finalData);

        // Determine friendship state
        if (currentUid && finalData.uid !== 'guest') {
          const status = await getRelationshipState(currentUid, finalData.uid);
          
          if (status === 'BLOCKED') {
            setRelationship('blocked');
          } else if (status === 'FRIENDS') {
            setRelationship('friend');
          } else if (status === 'REQUEST_SENT') {
            setRelationship('request_sent');
            setPendingReqId(`freq_${currentUid}_${finalData.uid}`);
          } else if (status === 'REQUEST_RECEIVED') {
            setRelationship('request_received');
            setPendingReqId(`freq_${finalData.uid}_${currentUid}`);
          } else {
            setRelationship('none');
          }
        }
      } catch (err) {
        console.error('Failed to load profile details:', err);
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [isOpen, userId, username, myProfile, currentUser]);

  // Debounced username checking for inline edits
  useEffect(() => {
    if (!editMode) return;
    const clean = editUsername.trim().toLowerCase();
    if (!clean) {
      setUsernameCheck({ checking: false, available: false, error: 'Username cannot be empty.' });
      return;
    }

    const syntax = validateUsernameSyntax(clean);
    if (!syntax.isValid) {
      setUsernameCheck({ checking: false, available: false, error: syntax.error });
      return;
    }

    const currentOwned = (myProfile?.userName || '').trim().toLowerCase();
    if (clean === currentOwned) {
      setUsernameCheck({ checking: false, available: true });
      return;
    }

    setUsernameCheck({ checking: true, available: null });
    const timer = setTimeout(async () => {
      const result = await checkUsernameAvailability(clean, currentUser?.uid);
      setUsernameCheck({
        checking: false,
        available: result.available,
        error: result.error,
      });
    }, 500);

    return () => clearTimeout(timer);
  }, [editUsername, editMode, myProfile, currentUser]);

  if (!isOpen) return null;

  // Handle Friendship Actions
  const handleAddFriend = async () => {
    if (isGuest) {
      triggerToast('Guests cannot add friends. Please sign up!');
      triggerHaptic('warning');
      return;
    }
    if (!profileData || !currentUser) return;
    triggerHaptic('tap');
    
    // Optimistic UI
    setRelationship('request_sent');

    const res = await sendFriendRequest(
      currentUser.uid,
      myProfile?.userName || 'streak_user',
      profileData.username,
      myProfile?.displayName || myProfile?.name
    );

    if (res.success && res.request) {
      setPendingReqId(res.request.id);
      triggerToast('Friend request sent!');
    } else {
      setRelationship('none');
      triggerToast(res.error || 'Failed to send request.');
    }
  };

  const handleAcceptRequest = async () => {
    if (!pendingReqId || !currentUser) return;
    triggerHaptic('completion');
    setRelationship('friend');

    const res = await acceptFriendRequest(
      pendingReqId,
      currentUser.uid,
      myProfile?.userName || 'streak_user'
    );

    if (res.success) {
      triggerToast('You are now friends!');
    } else {
      setRelationship('request_received');
      triggerToast(res.error || 'Failed to accept friend request.');
    }
  };

  const handleRemoveFriendAction = async () => {
    if (!profileData || !currentUser) return;
    if (!confirm(`Are you sure you want to remove ${profileData.displayName} from your friends?`)) return;

    triggerHaptic('warning');
    setRelationship('none');
    await removeFriend(currentUser.uid, profileData.uid);
    triggerToast('Friend removed.');
  };

  // Block/Unblock Actions
  const handleBlockUserAction = async () => {
    if (!profileData || !currentUser) return;
    triggerHaptic('warning');
    setShowSecondaryMenu(false);

    if (relationship === 'blocked') {
      const ok = await unblockUser(currentUser.uid, profileData.uid);
      if (ok) {
        setRelationship('none');
        triggerToast('User unblocked.');
      }
    } else {
      const ok = await blockUser(currentUser.uid, profileData.uid, profileData.username);
      if (ok) {
        // Also remove friend relation just in case
        await removeFriend(currentUser.uid, profileData.uid);
        setRelationship('blocked');
        triggerToast('User blocked.');
      }
    }
  };

  // Direct Message action
  const handleDirectMessage = async () => {
    if (isGuest) {
      triggerToast('Guests cannot message users. Please sign up!');
      triggerHaptic('warning');
      return;
    }
    if (!profileData || !currentUser) return;
    triggerHaptic('tap');

    try {
      const currUserObj = {
        uid: currentUser.uid,
        username: myProfile?.userName || 'streak_user',
        displayName: myProfile?.displayName || myProfile?.name || currentUser?.displayName || (currentUser?.email ? currentUser.email.split('@')[0] : 'User'),
        avatarUrl: myProfile?.avatarUrl || '',
      };

      const peerUserObj = {
        uid: profileData.uid,
        username: profileData.username,
        displayName: profileData.displayName,
        avatarUrl: profileData.avatarUrl || '',
      };

      const conv = await getOrCreateDirectConversation(currUserObj, peerUserObj);
      if (onNavigateToChat) {
        onNavigateToChat(conv.id);
        onClose();
      } else {
        triggerToast('Messaging feature requires routing context.');
      }
    } catch (err) {
      triggerToast('Failed to start chat.');
    }
  };

  // Save Inline Edits (Self Profile)
  const handleSaveSelfProfile = async () => {
    const trimmedDisplay = editDisplayName.trim();
    if (!trimmedDisplay) {
      triggerToast('Name cannot be empty.');
      triggerHaptic('warning');
      return;
    }

    const cleanUser = editUsername.trim().toLowerCase();
    const syntax = validateUsernameSyntax(cleanUser);
    if (!syntax.isValid) {
      triggerToast(syntax.error || 'Invalid username format.');
      triggerHaptic('warning');
      return;
    }

    if (usernameCheck.available === false) {
      triggerToast(usernameCheck.error || 'Username is not available.');
      triggerHaptic('warning');
      return;
    }

    setIsSavingEdit(true);
    triggerHaptic('completion');

    try {
      // Claim username if changed
      const currentUsername = (myProfile?.userName || '').trim().toLowerCase();
      if (cleanUser !== currentUsername && !isGuest) {
        const claimResult = await claimUsername(currentUser?.uid || 'guest', cleanUser, currentUsername);
        if (!claimResult.success) {
          triggerToast(claimResult.error || 'Failed to claim username.');
          setIsSavingEdit(false);
          return;
        }
      }

      await updateProfile({
        name: trimmedDisplay,
        displayName: trimmedDisplay,
        userName: cleanUser,
        bio: editBio,
      });

      setProfileData((prev: any) => ({
        ...prev,
        displayName: trimmedDisplay,
        username: cleanUser,
        bio: editBio,
      }));

      setEditMode(false);
      triggerToast('Identity updated!');
    } catch (err) {
      triggerToast('Failed to save changes.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Profile Photo Upload (Self)
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    triggerHaptic('tap');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      await updateProfile({ avatarUrl: dataUrl });
      setProfileData((prev: any) => ({ ...prev, avatarUrl: dataUrl }));
      triggerToast('Profile photo updated!');
    } catch (err) {
      triggerToast('Failed to upload photo.');
    }
  };

  // Delete Profile Photo (Self)
  const handleDeletePhoto = async () => {
    if (!confirm('Are you sure you want to remove your profile photo?')) return;
    triggerHaptic('warning');
    try {
      await removeProfilePhoto();
      setProfileData((prev: any) => ({ ...prev, avatarUrl: '' }));
      triggerToast('Profile photo removed.');
    } catch {
      triggerToast('Failed to remove photo.');
    }
  };

  // Handle Privacy Visibility toggles
  const handleTogglePrivacy = async (field: string) => {
    if (isGuest) {
      triggerToast('Guest privacy cannot be customized.');
      return;
    }
    const currentVal = privacySettings[field];
    const updated = { ...privacySettings, [field]: !currentVal };
    setPrivacySettings(updated);

    const ok = await updateUserPrivacySettings(currentUser!.uid, updated);
    if (!ok) {
      setPrivacySettings(privacySettings); // revert
      triggerToast('Failed to sync privacy setting.');
    } else {
      triggerHaptic('selection');
    }
  };

  // Handle submission of Report
  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileData || !currentUser) return;
    setIsReporting(true);
    triggerHaptic('warning');

    const ok = await submitReport({
      reporterUid: currentUser.uid,
      reportedUid: profileData.uid,
      reportedUsername: profileData.username,
      targetType: 'user',
      category: reportCategory as any,
      description: reportDescription,
    });

    setIsReporting(false);
    if (ok) {
      setShowReportDialog(false);
      setReportDescription('');
      triggerToast('Report submitted for review.');
    } else {
      triggerToast('Failed to submit report.');
    }
  };

  // Clipboard Helpers
  const handleCopyUsername = () => {
    if (!profileData) return;
    triggerHaptic('tap');
    navigator.clipboard.writeText(`@${profileData.username}`);
    triggerToast('Copied handle to clipboard!');
    setShowSecondaryMenu(false);
  };

  const handleShareLink = () => {
    if (!profileData) return;
    triggerHaptic('tap');
    const link = `${window.location.origin}/u/${profileData.username}`;
    navigator.clipboard.writeText(link);
    triggerToast('Copied profile link!');
    setShowSecondaryMenu(false);
  };

  const targetPrivacy = {
    whoCanSeeStreak: 'everyone',
    whoCanSeeXP: 'everyone',
    whoCanSeeAchievements: 'everyone',
    ...profileData?.privacy,
  };

  const canSeeStreak = relationship === 'self' || 
    targetPrivacy.whoCanSeeStreak === 'everyone' || 
    (targetPrivacy.whoCanSeeStreak === 'friends_only' && relationship === 'friend');

  const canSeeXP = relationship === 'self' || 
    targetPrivacy.whoCanSeeXP === 'everyone' || 
    (targetPrivacy.whoCanSeeXP === 'friends_only' && relationship === 'friend');

  const canSeeAchievements = relationship === 'self' || 
    targetPrivacy.whoCanSeeAchievements === 'everyone' || 
    (targetPrivacy.whoCanSeeAchievements === 'friends_only' && relationship === 'friend');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      
      {/* Toast Overlay */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2.5 rounded-full bg-accent-primary text-black text-xs font-black shadow-lg"
          >
            {showToast}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="w-full h-full md:h-[90vh] md:max-w-xl md:rounded-[36px] bg-[#07090e] border md:border-[#1b2233] shadow-2xl flex flex-col overflow-hidden relative">
        
        {/* Top Header Controls */}
        <div className="absolute top-0 inset-x-0 h-16 flex items-center justify-between px-6 z-30 bg-gradient-to-b from-black/80 to-transparent">
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-all cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <div className="flex items-center gap-2">
            {relationship === 'self' && !editMode && (
              <button
                onClick={() => {
                  triggerHaptic('tap');
                  setEditMode(true);
                  setEditDisplayName(profileData?.displayName || '');
                  setEditBio(profileData?.bio || '');
                  setEditUsername(profileData?.username || '');
                }}
                className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-all cursor-pointer"
                title="Edit Identity"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}

            {/* Triple dot options menu */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => {
                  triggerHaptic('tap');
                  setShowSecondaryMenu(!showSecondaryMenu);
                }}
                className="w-10 h-10 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-all cursor-pointer"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              
              <AnimatePresence>
                {showSecondaryMenu && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: -10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: -10 }}
                    className="absolute right-0 mt-2 w-48 rounded-2xl bg-[#121622] border border-[#232a3d] p-1.5 shadow-xl z-[40]"
                  >
                    <button
                      onClick={handleCopyUsername}
                      className="w-full px-4 py-2.5 rounded-xl hover:bg-white/5 text-left text-xs font-semibold text-white flex items-center gap-2"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Handle
                    </button>
                    <button
                      onClick={handleShareLink}
                      className="w-full px-4 py-2.5 rounded-xl hover:bg-white/5 text-left text-xs font-semibold text-white flex items-center gap-2"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      Share Profile Link
                    </button>
                    {relationship !== 'self' && (
                      <>
                        <button
                          onClick={handleBlockUserAction}
                          className="w-full px-4 py-2.5 rounded-xl hover:bg-red-500/10 text-left text-xs font-semibold text-red-400 flex items-center gap-2"
                        >
                          <UserX className="w-3.5 h-3.5" />
                          {relationship === 'blocked' ? 'Unblock User' : 'Block User'}
                        </button>
                        <button
                          onClick={() => {
                            triggerHaptic('tap');
                            setShowReportDialog(true);
                            setShowSecondaryMenu(false);
                          }}
                          className="w-full px-4 py-2.5 rounded-xl hover:bg-amber-500/10 text-left text-xs font-semibold text-amber-400 flex items-center gap-2"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Report User
                        </button>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 rounded-full border-4 border-accent-primary/20 border-t-accent-primary animate-spin" />
            <p className="text-xs text-text-muted">Resolving Identity...</p>
          </div>
        ) : !profileData ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
            <UserX className="w-14 h-14 text-text-muted" />
            <h3 className="text-lg font-bold text-white">Profile Not Found</h3>
            <p className="text-xs text-text-muted max-w-xs">
              The user you are trying to view does not exist or has set their account to strict privacy.
            </p>
            <button
              onClick={onClose}
              className="py-2 px-6 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs"
            >
              Go Back
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-y-auto">
            
            {/* 1. HERO GRADIENT BACKGROUND & AVATAR (TELEGRAM PATTERN) */}
            <div className="relative w-full aspect-video min-h-[220px] bg-gradient-to-t from-[#07090e] via-[#0c101c] to-[#121624] flex flex-col justify-end p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-80 h-80 bg-accent-primary/5 rounded-full blur-3xl" />
              
              {/* Profile Image with Upload Trigger */}
              <div className="flex items-end gap-5 relative z-10">
                <div className="relative group">
                  <div className="w-24 h-24 md:w-28 md:h-28 rounded-full bg-[#181f2f] border-4 border-accent-primary/20 flex items-center justify-center text-3xl font-black text-accent-primary overflow-hidden shadow-lg">
                    {profileData.avatarUrl ? (
                      <img src={profileData.avatarUrl} alt={profileData.displayName} className="w-full h-full object-cover" />
                    ) : (
                      profileData.displayName.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  
                  {relationship === 'self' && (
                    <div className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-all duration-150">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        title="Upload Photo"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                      {profileData.avatarUrl && (
                        <button
                          onClick={handleDeletePhoto}
                          className="p-2 rounded-full bg-red-500/20 hover:bg-red-500/40 text-red-400 cursor-pointer"
                          title="Remove Photo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>

                {/* Profile Identity Details (Display name / Handle / Bio) */}
                <div className="flex-1 space-y-1 mb-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-2xl font-black text-white leading-none tracking-tight">
                      {profileData.displayName}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-accent-primary/10 border border-accent-primary/20 text-[10px] font-bold text-accent-primary uppercase">
                      Lv.{canSeeXP ? profileData.level : '?'}
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-xs text-cyan-400 font-mono font-semibold">
                      @{profileData.username || 'guest'}
                    </p>
                    {relationship !== 'self' && relationship !== 'none' && (
                      <FriendRequestStatusBadge
                        status={
                          relationship === 'friend'
                            ? 'accepted'
                            : relationship === 'request_sent' || relationship === 'request_received'
                            ? 'pending'
                            : relationship === 'blocked'
                            ? 'blocked'
                            : 'none'
                        }
                        size="xs"
                        customLabel={
                          relationship === 'friend'
                            ? 'Friends'
                            : relationship === 'request_sent'
                            ? 'Request Pending'
                            : relationship === 'request_received'
                            ? 'Request Received'
                            : relationship === 'blocked'
                            ? 'Blocked'
                            : undefined
                        }
                      />
                    )}
                  </div>

                  {!editMode && profileData.bio && (
                    <p className="text-xs text-[#8c94a8] line-clamp-2 max-w-sm mt-1 leading-relaxed">
                      {profileData.bio}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 2. GUEST ACTION GATE BANNER */}
            {isGuest && relationship === 'self' && (
              <div className="mx-6 p-4 rounded-3xl bg-accent-primary/10 border border-accent-primary/20 flex flex-col xs:flex-row items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-black text-accent-primary uppercase tracking-wider">Guest Profile</h4>
                  <p className="text-[11px] text-[#8c94a8] leading-tight mt-0.5">
                    Save your username, friend list, and data forever.
                  </p>
                </div>
                <button
                  onClick={() => {
                    triggerHaptic('tap');
                    onClose();
                    window.location.href = '/login?tab=signup';
                  }}
                  className="py-2 px-4 rounded-xl bg-accent-primary hover:bg-[#9eff38] text-black font-black text-xs transition-all cursor-pointer shadow"
                >
                  Claim Profile
                </button>
              </div>
            )}

            {/* 3. PRIMARY ACTION SHEETS DEPENDING ON RELATIONSHIP */}
            {!editMode && relationship !== 'self' && (
              <div className="px-6 py-4 border-b border-[#121622] flex items-center gap-3">
                {relationship === 'friend' ? (
                  <>
                    <button
                      onClick={handleDirectMessage}
                      className="flex-1 py-3 px-4 rounded-2xl bg-accent-primary hover:bg-accent-primary/90 text-black font-black text-xs flex items-center justify-center gap-1.5 transition-all shadow cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Send Message</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('comparison')}
                      className="py-3 px-4 rounded-2xl bg-[#161b2c] hover:bg-[#1e253b] border border-[#262f48] text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Activity className="w-4 h-4" />
                      <span>Compare Progress</span>
                    </button>
                    <button
                      onClick={handleRemoveFriendAction}
                      className="p-3 rounded-2xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 flex items-center justify-center transition-all cursor-pointer"
                      title="Remove Friend"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </>
                ) : relationship === 'request_sent' ? (
                  <div className="w-full py-3 px-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center gap-2">
                    <FriendRequestStatusBadge status="pending" size="sm" customLabel="Friend Request Pending" />
                  </div>
                ) : relationship === 'request_received' ? (
                  <div className="w-full flex items-center gap-3">
                    <button
                      onClick={handleAcceptRequest}
                      className="flex-1 py-3 px-4 rounded-2xl bg-accent-primary hover:bg-[#9eff38] text-black font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Accept Friend Request</span>
                    </button>
                    <button
                      onClick={async () => {
                        if (pendingReqId) {
                          setRelationship('none');
                          triggerToast('Request declined.');
                        }
                      }}
                      className="py-3 px-4 rounded-2xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs"
                    >
                      Ignore
                    </button>
                  </div>
                ) : relationship === 'blocked' ? (
                  <div className="w-full flex items-center gap-2.5">
                    <div className="py-2.5 px-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                      <FriendRequestStatusBadge status="blocked" size="sm" />
                    </div>
                    <button
                      onClick={handleBlockUserAction}
                      className="flex-1 py-3 px-4 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 text-rose-300 text-center text-xs font-bold transition-colors cursor-pointer"
                    >
                      Unblock @{profileData.username}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleAddFriend}
                    className="w-full py-3 px-4 rounded-2xl bg-accent-primary hover:bg-[#9eff38] text-black font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-lg shadow-accent-primary/10"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Add Friend</span>
                  </button>
                )}
              </div>
            )}

            {/* 4. INLINE IDENTITY EDIT WORKFLOW */}
            {editMode && (
              <div className="p-6 bg-[#0c101c] border-b border-[#1b2233] space-y-4">
                <h3 className="text-sm font-black text-accent-primary uppercase tracking-wider">
                  Edit Profile Identity
                </h3>
                
                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Display Name</label>
                    <input
                      type="text"
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      placeholder="e.g. Vimlesh"
                      className="w-full mt-1 px-4 py-3 rounded-xl bg-black/40 border border-[#232a3d] text-white text-xs font-semibold focus:outline-none focus:border-accent-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Username Handle</label>
                    <div className="relative mt-1">
                      <span className="absolute left-4 top-3 text-cyan-400 text-xs font-mono font-bold">@</span>
                      <input
                        type="text"
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        placeholder="username"
                        className="w-full pl-8 pr-12 py-3 rounded-xl bg-black/40 border border-[#232a3d] text-cyan-400 text-xs font-mono focus:outline-none focus:border-accent-primary"
                      />
                      
                      <div className="absolute right-4 top-3 flex items-center">
                        {usernameCheck.checking ? (
                          <div className="w-4 h-4 rounded-full border-2 border-cyan-400/20 border-t-cyan-400 animate-spin" />
                        ) : usernameCheck.available === true ? (
                          <Check className="w-4 h-4 text-accent-primary" />
                        ) : usernameCheck.available === false ? (
                          <X className="w-4 h-4 text-red-400" />
                        ) : null}
                      </div>
                    </div>
                    {usernameCheck.error && (
                      <p className="text-[10px] text-red-400 mt-1 font-semibold">{usernameCheck.error}</p>
                    )}
                  </div>

                  <div>
                    <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Bio Description</label>
                    <textarea
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Write a brief bio about your goals & habits..."
                      rows={2}
                      maxLength={100}
                      className="w-full mt-1 px-4 py-3 rounded-xl bg-black/40 border border-[#232a3d] text-white text-xs font-medium focus:outline-none focus:border-accent-primary resize-none"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    onClick={handleSaveSelfProfile}
                    disabled={isEditing || usernameCheck.available === false}
                    className="flex-1 py-3 px-4 rounded-xl bg-accent-primary hover:bg-[#9eff38] text-black font-black text-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isEditing ? 'Saving...' : 'Save Profile'}
                  </button>
                  <button
                    onClick={() => setEditMode(false)}
                    className="py-3 px-5 rounded-xl bg-white/5 hover:bg-white/10 text-white font-bold text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* 5. METRICS SUB-NAVIGATOR (Overview vs Compare vs Privacy) */}
            <div className="flex px-6 pt-4 border-b border-[#121622] text-xs font-black overflow-x-auto whitespace-nowrap">
              <button
                onClick={() => setActiveTab('overview')}
                className={`pb-3 px-3 relative cursor-pointer ${
                  activeTab === 'overview' ? 'text-white' : 'text-[#8c94a8] hover:text-white'
                }`}
              >
                <span>Stats & Activity</span>
                {activeTab === 'overview' && (
                  <motion.div layoutId="profileTabLine" className="absolute bottom-0 inset-x-0 h-0.5 bg-accent-primary" />
                )}
              </button>

              {relationship === 'friend' && (
                <button
                  onClick={() => setActiveTab('comparison')}
                  className={`pb-3 px-3 relative cursor-pointer ${
                    activeTab === 'comparison' ? 'text-white' : 'text-[#8c94a8] hover:text-white'
                  }`}
                >
                  <span>Compare Progress</span>
                  {activeTab === 'comparison' && (
                    <motion.div layoutId="profileTabLine" className="absolute bottom-0 inset-x-0 h-0.5 bg-accent-primary" />
                  )}
                </button>
              )}

              {relationship === 'self' && !isGuest && (
                <button
                  onClick={() => setActiveTab('privacy')}
                  className={`pb-3 px-3 relative cursor-pointer ${
                    activeTab === 'privacy' ? 'text-white' : 'text-[#8c94a8] hover:text-white'
                  }`}
                >
                  <span>Privacy Settings</span>
                  {activeTab === 'privacy' && (
                    <motion.div layoutId="profileTabLine" className="absolute bottom-0 inset-x-0 h-0.5 bg-accent-primary" />
                  )}
                </button>
              )}
            </div>

            {/* 6. TAB CONTENTS */}
            <div className="p-6 space-y-6 flex-1">

              {activeTab === 'overview' && (
                <>
                  {/* SEPARATOR 1: STREAK & XP PROGRESS */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                      Productivity & progression
                    </h3>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-4 rounded-3xl bg-amber-500/[0.04] border border-amber-500/10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/[0.02] rounded-full blur-2xl" />
                        <div className="flex items-center gap-1.5 text-amber-500 font-black text-[11px] uppercase tracking-wider mb-2">
                          <Flame className="w-4 h-4 fill-amber-500" />
                          <span>Active Streak</span>
                        </div>
                        {canSeeStreak ? (
                          <>
                            <p className="text-2xl font-black text-white">{profileData.streak || 0} Days</p>
                            <p className="text-[10px] text-[#8c94a8] mt-1 font-semibold">
                              Best streak: {profileData.bestStreak || profileData.streak || 0}d
                            </p>
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[#8c94a8] font-bold text-xs mt-2 py-1">
                            <Lock className="w-3.5 h-3.5 text-amber-500" />
                            <span>Private Streak</span>
                          </div>
                        )}
                      </div>

                      <div className="p-4 rounded-3xl bg-cyan-500/[0.04] border border-cyan-500/10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/[0.02] rounded-full blur-2xl" />
                        <div className="flex items-center gap-1.5 text-cyan-400 font-black text-[11px] uppercase tracking-wider mb-2">
                          <Zap className="w-4 h-4" />
                          <span>Total progression</span>
                        </div>
                        {canSeeXP ? (
                          <>
                            <p className="text-2xl font-black text-white">{(profileData.lifetimeXP || 0).toLocaleString()} XP</p>
                            <p className="text-[10px] text-[#8c94a8] mt-1 font-semibold">
                              Momentum: {profileData.momentum || 0}%
                            </p>
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[#8c94a8] font-bold text-xs mt-2 py-1">
                            <Lock className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Private XP</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* SEPARATOR 2: MUTUAL ACTIVITY & SHARED METRICS */}
                  {relationship !== 'self' && relationship !== 'blocked' && (
                    <div className="space-y-3">
                      <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                        Mutual Activity
                      </h3>
                      
                      <div className="p-4 rounded-3xl bg-[#0c101c] border border-[#1b2233] space-y-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#8c94a8] font-semibold">Mutual Connections</span>
                          <span className="text-white font-black">
                            {relationship === 'friend' ? '1 Mutual Friend' : '0 Mutual Friends'}
                          </span>
                        </div>
                        
                        <div className="flex items-center justify-between text-xs border-t border-white/5 pt-3">
                          <span className="text-[#8c94a8] font-semibold">Shared Accountability Groups</span>
                          <span className="text-white font-black">1 Mutual Group</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SEPARATOR 3: SELECTED PUBLIC ACHIEVEMENTS */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                        Achievements & Badges
                      </h3>
                    </div>

                    {canSeeAchievements ? (
                      <div className="grid grid-cols-3 gap-3">
                        <div className="p-3.5 rounded-3xl bg-[#0c101c] border border-[#1b2233] text-center space-y-2 flex flex-col items-center">
                          <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center text-amber-500">
                            <Award className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-black text-white leading-tight">First Action</span>
                          <span className="text-[9px] text-[#8c94a8]">1 Habit Logged</span>
                        </div>

                        <div className="p-3.5 rounded-3xl bg-[#0c101c] border border-[#1b2233] text-center space-y-2 flex flex-col items-center">
                          <div className="w-10 h-10 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400">
                            <Sparkles className="w-5 h-5" />
                          </div>
                          <span className="text-[10px] font-black text-white leading-tight">First Friend</span>
                          <span className="text-[9px] text-[#8c94a8]">Network Active</span>
                        </div>

                        {profileData.streak >= 3 && (
                          <div className="p-3.5 rounded-3xl bg-[#0c101c] border border-[#1b2233] text-center space-y-2 flex flex-col items-center">
                            <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 animate-pulse">
                              <Flame className="w-5 h-5 fill-red-500/10" />
                            </div>
                            <span className="text-[10px] font-black text-white leading-tight">Streak Maker</span>
                            <span className="text-[9px] text-[#8c94a8]">3 Days Consistency</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-5 rounded-3xl bg-[#0c101c] border border-[#1b2233] text-center space-y-2">
                        <Lock className="w-6 h-6 text-[#8c94a8] mx-auto opacity-50" />
                        <h4 className="text-xs font-bold text-white">Badges are Private</h4>
                        <p className="text-[10px] text-[#8c94a8]">This user has set their milestones and achievements to private.</p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* PROGRESS COMPARISON TAB */}
              {activeTab === 'comparison' && profileData && (
                <div className="space-y-6 animate-in fade-in duration-150">
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                      Side-By-Side Comparison
                    </h3>
                    
                    {/* Visual bar comparisons */}
                    <div className="p-5 rounded-3xl bg-[#0c101c] border border-[#1b2233] space-y-4">
                      {/* Streak comparison */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white font-bold">Consistenty Streak</span>
                          <span className="text-cyan-400 font-black">You: {(myProfile as any).streak || 0}d vs Them: {profileData.streak || 0}d</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/5 overflow-hidden flex">
                          <div
                            style={{ width: `${Math.min(100, (((myProfile as any).streak || 0) / (((myProfile as any).streak || 0) + (profileData.streak || 1))) * 100)}%` }}
                            className="h-full bg-accent-primary"
                          />
                          <div
                            style={{ width: `${Math.min(100, ((profileData.streak || 0) / (((myProfile as any).streak || 0) + (profileData.streak || 1))) * 100)}%` }}
                            className="h-full bg-cyan-400"
                          />
                        </div>
                      </div>

                      {/* XP Comparison */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white font-bold">Lifetime Progress</span>
                          <span className="text-cyan-400 font-black">You: {((myProfile as any).lifetimeXP || 0).toLocaleString()} vs Them: {(profileData.lifetimeXP || 0).toLocaleString()}</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/5 overflow-hidden flex">
                          <div
                            style={{ width: `${Math.min(100, (((myProfile as any).lifetimeXP || 0) / (((myProfile as any).lifetimeXP || 0) + (profileData.lifetimeXP || 1))) * 100)}%` }}
                            className="h-full bg-accent-primary"
                          />
                          <div
                            style={{ width: `${Math.min(100, ((profileData.lifetimeXP || 0) / (((myProfile as any).lifetimeXP || 0) + (profileData.lifetimeXP || 1))) * 100)}%` }}
                            className="h-full bg-cyan-400"
                          />
                        </div>
                      </div>

                      {/* Momentum Comparison */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white font-bold">7-Day Momentum</span>
                          <span className="text-cyan-400 font-black">You: {(myProfile as any).momentum || 0}% vs Them: {profileData.momentum || 0}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/5 overflow-hidden flex">
                          <div
                            style={{ width: `${(myProfile as any).momentum || 0}%` }}
                            className="h-full bg-accent-primary"
                          />
                          <div
                            style={{ width: `${profileData.momentum || 0}%` }}
                            className="h-full bg-cyan-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mutually shared habits accountability updates */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                      Shared Habits Comparison
                    </h3>
                    
                    <div className="p-5 rounded-3xl bg-[#0c101c] border border-[#1b2233] text-center space-y-2">
                      <Lock className="w-8 h-8 text-[#8c94a8] mx-auto opacity-40" />
                      <h4 className="text-xs font-bold text-white">Habit Privacy is Enforced</h4>
                      <p className="text-[10px] text-[#8c94a8] max-w-xs mx-auto">
                        To maintain secure habit integrity, only habits explicitly enabled as "shared" are compared side-by-side. Private journaling names and schedules remain strictly masked.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* PRIVACY SETTINGS TAB (Self profile only) */}
              {activeTab === 'privacy' && relationship === 'self' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                      Visibility & Discovery Control
                    </h3>

                    <div className="divide-y divide-white/5 bg-[#0c101c] border border-[#1b2233] rounded-3xl overflow-hidden">
                      <div className="p-4 flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-white">Discoverable via Username</h4>
                          <p className="text-[10px] text-[#8c94a8]">Allows strangers to search for your handle.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={privacySettings.allowDiscovery === 'everyone'}
                            onChange={() => {
                              const next = privacySettings.allowDiscovery === 'everyone' ? 'nobody' : 'everyone';
                              setPrivacySettings({ ...privacySettings, allowDiscovery: next });
                              updateUserPrivacySettings(currentUser!.uid, { allowDiscovery: next });
                              triggerHaptic('selection');
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent-primary" />
                        </label>
                      </div>

                      <div className="p-4 flex items-center justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-white">Online Status Visibility</h4>
                          <p className="text-[10px] text-[#8c94a8]">Allows friends to see when you are online.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={privacySettings.showOnlineStatus}
                            onChange={() => handleTogglePrivacy('showOnlineStatus')}
                            className="sr-only peer"
                          />
                          <div className="w-9 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent-primary" />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#8c94a8] uppercase tracking-wider">
                      Granular Audience Visibility
                    </h3>

                    <div className="p-5 bg-[#0c101c] border border-[#1b2233] rounded-3xl space-y-4">
                      <div>
                        <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Who can see your Active Streak?</label>
                        <select
                          value={privacySettings.whoCanSeeStreak || 'everyone'}
                          onChange={async (e) => {
                            const next = e.target.value as 'everyone' | 'friends_only' | 'nobody';
                            const updated = { ...privacySettings, whoCanSeeStreak: next };
                            setPrivacySettings(updated);
                            await updateUserPrivacySettings(currentUser!.uid, { whoCanSeeStreak: next });
                            triggerHaptic('selection');
                            triggerToast('Streak privacy updated!');
                          }}
                          className="w-full mt-2 px-3 py-2.5 rounded-xl bg-black/40 border border-[#232a3d] text-white text-xs font-semibold focus:outline-none focus:border-accent-primary cursor-pointer"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="friends_only">Friends Only</option>
                          <option value="nobody">Nobody (Private)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Who can see your Lifetime XP & level?</label>
                        <select
                          value={privacySettings.whoCanSeeXP || 'everyone'}
                          onChange={async (e) => {
                            const next = e.target.value as 'everyone' | 'friends_only' | 'nobody';
                            const updated = { ...privacySettings, whoCanSeeXP: next };
                            setPrivacySettings(updated);
                            await updateUserPrivacySettings(currentUser!.uid, { whoCanSeeXP: next });
                            triggerHaptic('selection');
                            triggerToast('XP privacy updated!');
                          }}
                          className="w-full mt-2 px-3 py-2.5 rounded-xl bg-black/40 border border-[#232a3d] text-white text-xs font-semibold focus:outline-none focus:border-accent-primary cursor-pointer"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="friends_only">Friends Only</option>
                          <option value="nobody">Nobody (Private)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Who can see your unlocked Badges?</label>
                        <select
                          value={privacySettings.whoCanSeeAchievements || 'everyone'}
                          onChange={async (e) => {
                            const next = e.target.value as 'everyone' | 'friends_only' | 'nobody';
                            const updated = { ...privacySettings, whoCanSeeAchievements: next };
                            setPrivacySettings(updated);
                            await updateUserPrivacySettings(currentUser!.uid, { whoCanSeeAchievements: next });
                            triggerHaptic('selection');
                            triggerToast('Badges privacy updated!');
                          }}
                          className="w-full mt-2 px-3 py-2.5 rounded-xl bg-black/40 border border-[#232a3d] text-white text-xs font-semibold focus:outline-none focus:border-accent-primary cursor-pointer"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="friends_only">Friends Only</option>
                          <option value="nobody">Nobody (Private)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}
      </div>

      {/* REPORT CONFLICT DIALOG */}
      <AnimatePresence>
        {showReportDialog && profileData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
            <motion.form
              onSubmit={handleReportSubmit}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm rounded-3xl bg-[#121622] border border-[#232a3d] p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/5 pb-3">
                <h3 className="text-sm font-black text-white">Report @{profileData.username}</h3>
                <button
                  type="button"
                  onClick={() => setShowReportDialog(false)}
                  className="text-text-muted hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Reason Category</label>
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl bg-black/40 border border-[#232a3d] text-white focus:outline-none focus:border-accent-primary cursor-pointer"
                  >
                    <option value="spam">Spam / Advertising</option>
                    <option value="harassment">Harassment / Abusive messages</option>
                    <option value="hate_speech">Hate Speech</option>
                    <option value="sexual_content">Sexual Content</option>
                    <option value="scam">Scam / Fraud</option>
                    <option value="impersonation">Impersonation</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] font-black text-[#8c94a8] uppercase tracking-wider">Detailed Description</label>
                  <textarea
                    required
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    placeholder="Provide details about the behavior or message violations..."
                    rows={3}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl bg-black/40 border border-[#232a3d] text-white focus:outline-none focus:border-accent-primary resize-none"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isReporting}
                  className="flex-1 py-3 px-4 rounded-xl bg-red-500 text-white text-xs font-black hover:bg-red-600 transition-all cursor-pointer"
                >
                  {isReporting ? 'Submitting...' : 'Submit Report'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportDialog(false)}
                  className="py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
