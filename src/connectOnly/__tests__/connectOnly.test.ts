import React from 'react';
import { register } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { extractYouTubeFromText, parseYouTubeUrl } from '../youtubeParser';
import {
  canAddMemberToGroup,
  MAX_PRIVATE_GROUP_MEMBERS,
  redactProfileByPrivacy,
  ConnectUserProfile,
} from '../types';
import { RemoteParticipantTile } from '../RemoteParticipantTile';

// Stub .css ESM imports when running unit tests directly in Node/tsx
register(
  `data:text/javascript,${encodeURIComponent(
    'export async function load(url, ctx, next) { if (url.endsWith(".css")) return { format: "module", source: "export default {};", shortCircuit: true }; return next(url, ctx); }'
  )}`
);

const { ConnectRoomView } = await import('../ConnectRoomView');
const { ConnectHubView } = await import('../ConnectHubView');

let passed = 0;
let failed = 0;

function assert(condition: boolean, name: string, detail?: unknown) {
  if (condition) {
    passed++;
    console.log(`PASS: ${name}`);
  } else {
    failed++;
    console.error(`FAIL: ${name}`, detail ?? '');
  }
}

// 1. Safe YouTube Link Parser Tests
{
  const watch = parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s');
  assert(
    watch.valid &&
      watch.videoId === 'dQw4w9WgXcQ' &&
      watch.startSeconds === 90 &&
      watch.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?'),
    'Parses standard watch URL with minute-second timestamp into nocookie embed'
  );

  const shortLink = parseYouTubeUrl('https://youtu.be/M7lc1UVf-VE?t=45');
  assert(
    shortLink.valid && shortLink.videoId === 'M7lc1UVf-VE' && shortLink.startSeconds === 45,
    'Parses youtu.be short URL with integer timestamp'
  );

  const shorts = parseYouTubeUrl('https://youtube.com/shorts/abcDEF_1234');
  assert(shorts.valid && shorts.videoId === 'abcDEF_1234', 'Parses YouTube Shorts URL');

  const live = parseYouTubeUrl('https://m.youtube.com/live/5qap5aO4i9A');
  assert(live.valid && live.videoId === '5qap5aO4i9A', 'Parses mobile live URL');

  const xss = parseYouTubeUrl('javascript:alert(1)');
  assert(!xss.valid, 'Rejects javascript: URI');

  const dataUri = parseYouTubeUrl('data:text/html,<script>alert(1)</script>');
  assert(!dataUri.valid, 'Rejects data: URI');

  const spoofHost = parseYouTubeUrl('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ');
  assert(!spoofHost.valid, 'Rejects spoofed domain suffix');

  const creds = parseYouTubeUrl('https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ');
  assert(!creds.valid, 'Rejects URLs containing embedded credentials');

  const badId = parseYouTubeUrl('https://youtube.com/watch?v=bad<script>');
  assert(!badId.valid, 'Rejects non-11-char or unsafe video ID');

  const chatExtract = extractYouTubeFromText('Join lo-fi stream: https://youtu.be/5qap5aO4i9A?t=120! Let us focus');
  assert(
    chatExtract !== null && chatExtract.videoId === '5qap5aO4i9A' && chatExtract.startSeconds === 120,
    'Extracts valid YouTube link embedded inside chat message text'
  );

  const chatRejectSpoof = extractYouTubeFromText('Click https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ');
  assert(chatRejectSpoof === null, 'Rejects spoofed YouTube URL inside chat message text');
}

// 2. Private Group 12-Friend Cap Invariant
{
  const eleven = Array.from({ length: 11 }, (_, i) => `u${i}`);
  const addTwelfth = canAddMemberToGroup(eleven, 'u11');
  assert(addTwelfth.allowed, 'Allows adding 12th unique friend to private group');

  const twelve = [...eleven, 'u11'];
  const addThirteenth = canAddMemberToGroup(twelve, 'u12');
  assert(!addThirteenth.allowed && MAX_PRIVATE_GROUP_MEMBERS === 12, 'Blocks adding 13th friend beyond 12-member cap');

  const dup = canAddMemberToGroup(eleven, 'u3');
  assert(!dup.allowed, 'Blocks duplicate group member');
}

// 3. Privacy Redaction Tests
{
  const privateProfile: ConnectUserProfile = {
    id: 'u2',
    name: 'Diya',
    isOnline: true,
    isFocusing: true,
    currentSubject: 'Organic Chemistry',
    studyMinutesToday: 95,
    studyMinutesWeek: 420,
    streakDays: 14,
    consistencyPercent: 86,
    recentDaysCompleted: [true, true, false],
    privacy: {
      showStudyDuration: false,
      showConsistency: false,
      showCurrentSubject: false,
    },
  };

  const viewerRedacted = redactProfileByPrivacy(privateProfile, false);
  assert(
    viewerRedacted.subjectLabel === null &&
      viewerRedacted.studyMinutesToday === null &&
      viewerRedacted.consistencyPercent === null &&
      viewerRedacted.recentDaysCompleted === null,
    'Redacts subject, duration, and consistency when privacy flags are false'
  );

  const selfView = redactProfileByPrivacy(privateProfile, true);
  assert(
    selfView.subjectLabel === 'Organic Chemistry' &&
      selfView.studyMinutesToday === 95 &&
      selfView.consistencyPercent === 86,
    'Reveals own metrics when viewing self profile'
  );
}

// 4. RemoteParticipantTile Render & Control Tests
{
  const baseHtml = renderToStaticMarkup(
    React.createElement(RemoteParticipantTile, {
      participant: {
        id: 'p1',
        name: 'Aarav',
        isOnline: true,
        isFocusing: true,
        subjectLabel: 'Physics',
        studyMinutesToday: 42,
        audioOptedIn: false,
        videoOptedIn: false,
        stream: null,
      },
      viewerIsHost: true,
      localMuted: false,
      localVolume: 0.75,
      localVideoHidden: false,
      onToggleLocalMute: () => {},
      onChangeLocalVolume: () => {},
      onToggleLocalHideVideo: () => {},
      onBlockParticipant: () => {},
      onReportParticipant: () => {},
      onHostRemoveParticipant: () => {},
    })
  );

  assert(
    baseHtml.includes('Aarav') &&
      baseHtml.includes('Physics') &&
      baseHtml.includes('42m') &&
      baseHtml.includes('Mute Aarav locally') &&
      baseHtml.includes('Hide Aarav video') &&
      baseHtml.includes('Remove Aarav from room'),
    'Renders participant metadata, local audio/video controls, and host remove button'
  );

  const mutedHiddenHtml = renderToStaticMarkup(
    React.createElement(RemoteParticipantTile, {
      participant: {
        id: 'p2',
        name: 'Kabir',
        isOnline: true,
        isFocusing: true,
        audioOptedIn: true,
        videoOptedIn: true,
        stream: null,
      },
      localMuted: true,
      localVolume: 0.8,
      localVideoHidden: true,
      onToggleLocalMute: () => {},
      onChangeLocalVolume: () => {},
      onToggleLocalHideVideo: () => {},
    })
  );

  assert(
    mutedHiddenHtml.includes('Unmute Kabir locally') &&
      mutedHiddenHtml.includes('Show Kabir video') &&
      mutedHiddenHtml.includes('Video hidden locally') &&
      mutedHiddenHtml.includes('value="0"'),
    'Reflects local mute (volume slider 0) and local hide-video status on participant tile'
  );

  const blockedHtml = renderToStaticMarkup(
    React.createElement(RemoteParticipantTile, {
      participant: {
        id: 'p1',
        name: 'Aarav',
        isOnline: true,
        isFocusing: true,
        audioOptedIn: true,
        videoOptedIn: true,
        stream: null,
      },
      localMuted: false,
      localVolume: 1,
      localVideoHidden: false,
      isBlocked: true,
      onToggleLocalMute: () => {},
      onChangeLocalVolume: () => {},
      onToggleLocalHideVideo: () => {},
      onBlockParticipant: () => {},
    })
  );

  assert(
    blockedHtml.includes('Participant blocked') && !blockedHtml.includes('<video'),
    'Hides media stage and renders unblock tile when participant is blocked'
  );
}

// 5. ConnectRoomView & ConnectHubView SSR Verification
{
  const roomHtml = renderToStaticMarkup(
    React.createElement(ConnectRoomView, {
      room: {
        roomId: 'r1',
        groupId: 'g1',
        groupName: 'Organic Chem Circle',
        mode: 'silent',
        isLocked: true,
        hostId: 'u1',
        participants: [
          {
            id: 'u1',
            name: 'Vimlesh',
            isOnline: true,
            isFocusing: true,
            isHost: true,
            audioOptedIn: false,
            videoOptedIn: false,
            stream: null,
          },
        ],
      },
      currentUserId: 'u1',
      messages: [],
      videoComments: [],
      memberProfiles: {},
      blockedUserIds: [],
      onLeaveRoom: () => {},
      onUpdateLocalMedia: () => {},
      onSendMessage: () => {},
      onSetWatchVideo: () => {},
      onAddVideoComment: () => {},
      onToggleBlockUser: () => {},
      onSubmitReport: () => {},
    })
  );

  assert(
    roomHtml.includes('Organic Chem Circle') &&
      roomHtml.includes('Silent mode (audio locked)') &&
      roomHtml.includes('Host controls'),
    'Renders silent room lock state, host controls trigger, and media off by default'
  );

  const hubHtml = renderToStaticMarkup(
    React.createElement(ConnectHubView, {
      currentUserId: 'u1',
      groups: [
        {
          id: 'g1',
          name: 'Night Owls',
          memberIds: ['u1', 'u2'],
          membersPreview: [],
          activeStudyingCount: 2,
          activeRoomMode: 'pomodoro',
          hostId: 'u1',
        },
      ],
      friends: [
        {
          id: 'u2',
          name: 'Diya',
          isOnline: true,
          isFocusing: true,
          currentSubject: 'Calculus',
          studyMinutesToday: 60,
          privacy: {
            showCurrentSubject: false,
            showStudyDuration: false,
            showConsistency: false,
          },
        },
      ],
      rejoinTarget: {
        roomId: 'r1',
        groupId: 'g1',
        groupName: 'Night Owls',
        mode: 'pomodoro',
        activeCount: 2,
      },
      blockedUserIds: [],
      onOneTapRejoin: () => {},
      onEnterGroupRoom: () => {},
      onCreateGroup: () => {},
      onToggleBlockUser: () => {},
      onSubmitReport: () => {},
    })
  );

  assert(
    hubHtml.includes('Resume session') &&
      hubHtml.includes('Night Owls') &&
      hubHtml.includes('Max 12 friends') &&
      !hubHtml.includes('Calculus') &&
      hubHtml.includes('Private'),
    'Renders one-tap rejoin, 12-member cap label, and enforces privacy redaction on friend list'
  );
}

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
