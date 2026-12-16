// Run against a local Firestore emulator with firestore.rules loaded on port 8093.
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  serverTimestamp,
  updateDoc,
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  deleteDoc,
  getDoc,
  writeBatch,
  terminate,
} from 'firebase/firestore';
const apps = [];
function client(uid, provider = 'password') {
  const app = initializeApp({ projectId: 'demo-streak' }, uid);
  const db = getFirestore(app);
  apps.push([app, db]);
  connectFirestoreEmulator(db, '127.0.0.1', 8093, {
    mockUserToken: { sub: uid, firebase: { sign_in_provider: provider, identities: {} } },
  });
  return db;
}
const a = client('alice'),
  b = client('bob'),
  g = client('guest', 'anonymous');
function claim(db, uid, id, previous) {
  const batch = writeBatch(db);
  if (previous) batch.delete(doc(db, 'usernames', previous));
  batch.set(doc(db, 'usernames', id), { uid, username: id, normalized: id });
  batch.set(
    doc(db, 'users', uid),
    { name: 'Test', userName: id, userNameNormalized: id },
    { merge: true },
  );
  return batch.commit();
}
const denied = (promise) => assert.rejects(promise, { code: 'permission-denied' });
try {
  await claim(a, 'alice', 'first_one');
  await denied(claim(b, 'bob', 'first_one'));
  await denied(claim(g, 'guest', 'anon_user'));
  await denied(claim(b, 'bob', 'admin'));
  await denied(claim(a, 'alice', 'second_one'));
  await denied(deleteDoc(doc(a, 'usernames', 'first_one')));
  await denied(
    setDoc(doc(b, 'users', 'bob'), {
      name: 'B',
      userName: 'first_one',
      userNameNormalized: 'first_one',
    }),
  );
  await denied(getDoc(doc(b, 'users', 'alice')));
  await claim(a, 'alice', 'second_one', 'first_one');
  await claim(b, 'bob', 'first_one');
  assert.equal((await getDoc(doc(a, 'usernames', 'first_one'))).data().uid, 'bob');
  console.log('Account ownership, privacy, guest denial and rename tests passed.');
  const clock = doc(a, 'focusClocks', 'alice');
  const score = doc(a, 'focusScores', 'alice');
  const empty = { total: 0, daily: 0, weekly: 0, monthly: 0, ended: null };
  await setDoc(clock, { ...empty, room: '', subject: 'Study', minutes: 25, started: serverTimestamp() });
  await denied(updateDoc(clock, { started: serverTimestamp() }));
  await denied(getDoc(doc(b, 'focusClocks', 'alice')));
  await denied(setDoc(score, { ...empty, handle: 'second_one', xp: 0, total: 500 }));
  await denied(setDoc(score, { ...empty, handle: 'first_one', xp: 0 }));
  await setDoc(score, { ...empty, handle: 'second_one', xp: 0 });
  await denied(
    updateDoc(clock, {
      total: 25,
      daily: 25,
      weekly: 25,
      monthly: 25,
      started: null,
      ended: serverTimestamp(),
    }),
  );
  await updateDoc(clock, { started: null, ended: serverTimestamp() });
  await denied(updateDoc(clock, { started: null, ended: serverTimestamp() }));
  await deleteDoc(score);
  const room = 'abcdefghijklmnopqrst';
  const roomRef = doc(a, 'studyRooms', room);
  const config = {
    host: 'alice',
    handle: 'second_one',
    title: 'Morning revision',
    minutes: 25,
    goal: 100,
    video: '',
    open: false,
    closed: false,
    started: null,
    created: serverTimestamp(),
  };
  await setDoc(roomRef, config);
  await denied(updateDoc(doc(b, 'studyRooms', room), { started: serverTimestamp() }));
  const person = doc(a, 'studyRooms', room, 'people', 'alice');
  await setDoc(person, {
    status: 'Ready',
    minutes: 0,
    handle: 'second_one',
    seen: serverTimestamp(),
    reaction: '',
  });
  await denied(updateDoc(person, { minutes: 100, seen: serverTimestamp() }));
  await denied(getDoc(doc(b, 'studyRooms', room, 'people', 'alice')));
  await updateDoc(roomRef, { started: serverTimestamp() });
  await denied(updateDoc(roomRef, { started: serverTimestamp() }));
  await denied(
    setDoc(doc(b, 'friends', 'fr_bob_alice'), {
      userId: 'bob',
      friendUid: 'alice',
      friendUsername: 'second_one',
      status: 'accepted',
    }),
  );
  console.log('Score, timer, membership and host controls passed.');
} finally {
  await Promise.all(
    apps.map(async ([app, db]) => {
      await terminate(db);
      await deleteApp(app);
    }),
  );
}
