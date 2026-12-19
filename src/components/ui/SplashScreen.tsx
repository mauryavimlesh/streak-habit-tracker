import React, { useState, useEffect } from 'react';

interface SplashScreenProps {
  onComplete?: () => void;
}

// Keep the static HTML splash and React handoff aligned.
export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [loaded, setLoaded] = useState(false);
  const [isRendered, setIsRendered] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    // Hold splash screen briefly before initiating smooth fade-out
    const fadeTimer = setTimeout(() => {
      setIsFadingOut(true);
    }, 400);

    // Unmount and notify completion after fade-out transition concludes
    const removeTimer = setTimeout(() => {
      setIsRendered(false);
      if (onComplete) onComplete();
    }, 650);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, [onComplete]);

  if (!isRendered) return null;

  return (
    <div
      id="streak-app-splash"
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#000000] select-none ${
        isFadingOut ? 'streak-splash-fadeout pointer-events-none' : 'touch-none'
      }`}
      aria-hidden="true"
    >
      <div className="flex flex-col items-center justify-center gap-4">
        <div className="penguin-intro">
          <img
            src="/logo.png?v=penguin1"
            alt=""
            width={104}
            height={104}
            decoding="sync"
            fetchPriority="high"
            onLoad={() => setLoaded(true)}
            ref={image => { if (image?.complete && image.naturalWidth) setLoaded(true); }}
          />
          {loaded && <svg className="penguin-eyes" viewBox="0 0 500 500" aria-hidden="true">
            <defs>
              <clipPath id="penguin-lenses">
                <circle cx="150.5" cy="236.5" r="70.5" />
                <circle cx="350.5" cy="236.5" r="69.5" />
              </clipPath>
            </defs>
            <g clipPath="url(#penguin-lenses)">
              <g className="penguin-lids" fill="#1e274a">
                <path d="M68 75H238V260Q161 230 68 203Z" />
                <path d="M266 75H435V218Q339 239 266 256Z" />
              </g>
            </g>
          </svg>}
        </div>
        <span className="penguin-wordmark">STREAKLOOP</span>
      </div>
    </div>
  );
};

export default SplashScreen;
