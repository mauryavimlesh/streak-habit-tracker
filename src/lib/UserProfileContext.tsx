import React, { createContext, useContext, useState, useCallback } from 'react';

export interface UserProfileContextType {
  isOpen: boolean;
  profileUid: string | null;
  profileUsername: string | null;
  openProfile: (uidOrUsername: string, isUsername?: boolean) => void;
  closeProfile: () => void;
}

const UserProfileContext = createContext<UserProfileContextType>({
  isOpen: false,
  profileUid: null,
  profileUsername: null,
  openProfile: () => {},
  closeProfile: () => {},
});

export const UserProfileProvider = ({ children }: { children: React.ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [profileUid, setProfileUid] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string | null>(null);

  const openProfile = useCallback((uidOrUsername: string, isUsername = false) => {
    if (!uidOrUsername) return;
    if (isUsername) {
      setProfileUsername(uidOrUsername.replace(/^@/, ''));
      setProfileUid(null);
    } else {
      setProfileUid(uidOrUsername);
      setProfileUsername(null);
    }
    setIsOpen(true);
  }, []);

  const closeProfile = useCallback(() => {
    setIsOpen(false);
    setProfileUid(null);
    setProfileUsername(null);
  }, []);

  return (
    <UserProfileContext.Provider
      value={{
        isOpen,
        profileUid,
        profileUsername,
        openProfile,
        closeProfile,
      }}
    >
      {children}
    </UserProfileContext.Provider>
  );
};

export const useUserProfileModal = () => useContext(UserProfileContext);
