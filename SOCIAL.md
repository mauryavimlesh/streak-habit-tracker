# STREAK Social and Focus

The Social and Focus pages use the existing Firebase client. No new server secrets or YouTube API key are needed.

## Release

1. Confirm that the project and database in firebase-applet-config.json match the intended deployment. The root firebase.json targets the named database for this app.
2. Compare the active Firestore rules with the version in this branch. Save a copy before publishing, since a rules release replaces the current ruleset. Check for other changes made through the console.
3. With an authorized Firebase CLI session, run the following from the reviewed checkout.

   ```sh
   firebase deploy --only firestore:rules --project gen-lang-client-0220339798
   ```

4. Check the Vercel preview with two test accounts. Sending a request, accepting it, joining by code, starting a round, opting into rankings and hiding scores should work before routing production traffic to this build. A Vercel build alone does not publish Firestore rules. Previews use the configured Firebase project.
5. For rollback, restore the previous Vercel build and the saved ruleset. Existing room data can remain in Firestore.

## Verification

Run the existing test suite, the TypeScript check, and the social tests.

```sh
npm test
npm run lint
node --import tsx tests/social.test.ts
```

Run tests/account-rules.mjs only against a fresh local Firestore emulator serving firestore.rules on 127.0.0.1 port 8093 with project ID demo-streak. The test uses simulated identities. It checks account ownership, protected clocks, double submissions, room access and friendship creation.

## Behaviour and limits

- Signed-in users can search for handles. Direct invites and check-ins require accepted friendships. Each friend pair has one latest message per direction. Reports are stored for manual review.
- Public rooms are discoverable. By-link rooms rely on a random code and anyone signed in with that link may enter. Joining shares the handle, room minutes, reaction and presence. Presence refreshes every 40 seconds while viewing a room. A stale participant is marked away after 95 seconds.
- The host sets the shared finish time. Each participant explicitly joins the timer. A late join counts full elapsed minutes only. Return to a running clock if the browser was closed. The client saves elapsed time on completion or early finish.
- One Focus XP equals one elapsed minute. Rules cap elapsed time and prevent concurrent timers on the same account. This measures timer duration, not attention. Habit XP is still based on client-submitted events. Scores are unsuitable for prizes.
- Public score sharing is off by default. Optional India and college tags are self-declared and visible to signed-in users. The board reads all opted-in rows on the rankings tab. Add indexed pagination or aggregates before large-scale rollout and monitor Firestore reads.
- YouTube playback is opt-in on each device. The shared video ID and timer do not force playback or seek other people's players. Streams can restrict embedding. The external link remains available.
- The garden summarizes up to 100 recent sessions. Weekly totals use Monday UTC. Personal habit sprints stay local. Remove or archive old public rooms as needed.
