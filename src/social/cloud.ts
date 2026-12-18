import {
  collection,
  doc,
  deleteDoc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { changePause, pauseTime, type Pause } from './pause';
import { MIN, tally } from './core';
export const ref = (path: string) => doc(db, path);
export const stamp = serverTimestamp;
export const roomRef = (id: string) => ref('studyRooms/' + id);
export const person = (id: string, uid: string) => ref('studyRooms/' + id + '/people/' + uid);
export type Identity = { uid: string; handle: string };
export const clockRef = (uid: string) => ref('focusClocks/' + uid);
export const scoreRef = (uid: string) => ref('focusScores/' + uid);
export async function requestFriend(me: Identity, other: Identity) {
  const id = 'freq_' + me.uid + '_' + other.uid;
  const target = ref('friend_requests/' + id);
  const batch = writeBatch(db);
  const old = await getDoc(target);
  if (old.exists()) {
    if (old.data().status === 'pending') throw Error('Invite already sent.');
    await deleteDoc(target);
  }
  batch.set(target, {
    id,
    senderUid: me.uid,
    senderUsername: me.handle,
    receiverUid: other.uid,
    receiverUsername: other.handle,
    status: 'pending',
    createdAt: stamp(),
  });
  await batch.commit();
}
export async function accept(req: any, me: Identity) {
  const batch = writeBatch(db);
  batch.update(ref('friend_requests/' + req.id), { status: 'accepted', updatedAt: stamp() });
  for (const [userId, friendUid, friendUsername] of [
    [me.uid, req.senderUid, req.senderUsername],
    [req.senderUid, me.uid, me.handle],
  ]) {
    batch.set(ref('friends/fr_' + userId + '_' + friendUid), {
      userId,
      friendUid,
      friendUsername,
      status: 'accepted',
      requestId: req.id,
      createdAt: stamp(),
    });
  }
  await batch.commit();
}
export async function disconnect(uid: string, other: string) {
  const batch = writeBatch(db);
  for (const id of ['fr_' + uid + '_' + other, 'fr_' + other + '_' + uid]) {
    const d = ref('friends/' + id);
    if ((await getDoc(d)).exists()) batch.delete(d);
  }
  await batch.commit();
}
export async function createRoom(
  me: Identity,
  title: string,
  minutes: number,
  video: string,
  open: boolean,
  goal: number,
) {
  const r = doc(collection(db, 'studyRooms'));
  const batch = writeBatch(db);
  batch.set(r, {
    host: me.uid,
    handle: me.handle,
    title,
    minutes,
    video,
    open,
    goal,
    created: stamp(),
    started: null,
    closed: false,
  });
  batch.set(person(r.id, me.uid), {
    handle: me.handle,
    seen: stamp(),
    reaction: '',
    status: 'Ready',
    minutes: 0,
  });
  await batch.commit();
  return r.id;
}
export async function join(id: string, me: Identity) {
  const r = await getDoc(roomRef(id));
  if (!r.exists() || r.data().closed) throw Error('This room is closed or the code is incorrect.');
  const p = person(id, me.uid);
  const prev = await getDoc(p);
  await setDoc(p, {
    handle: me.handle,
    seen: stamp(),
    reaction: '',
    status: 'Ready',
    minutes: prev.data()?.minutes || 0,
  });
}
export async function start(me: Identity, id: string, minutes: number, subject: string, host = false, libraryHandle?:string) {
  const batch = writeBatch(db);
  if(libraryHandle!==undefined)batch.set(ref('librarySeats/'+me.uid),{
    handle:libraryHandle,started:stamp(),minutes,at:stamp(),paused:false,extra:0
  });
  if (host) batch.update(roomRef(id), { started: stamp() });
  if (id) batch.update(person(id, me.uid), { status: 'Focusing', seen: stamp(), reaction: '' });
  const clock = clockRef(me.uid);
  const old = await getDoc(clock);
  if (old.data()?.started) throw Error('Finish your running session first.');
  batch.set(
    clock,
    {
      started: stamp(),
      room: id,
      subject,
      minutes,
      ...(!old.exists() ? { total: 0, daily: 0, weekly: 0, monthly: 0, ended: null } : {}),
    },
    { merge: true },
  );
  await batch.commit();
}
// Keep pause state private and shared across the owner's devices. A stale
// pause from a previous clock cannot affect the next session.
export const pausePath = (uid:string) => 'users/' + uid + '/focusState/pause';
export async function togglePause(uid:string, expected:number) {
  return runTransaction(db, async tx => {
    const clock = (await tx.get(clockRef(uid))).data();
    if (!clock?.started || clock.room || clock.started.toMillis() !== expected)
      throw Error('This timer has changed.');
    const target = ref(pausePath(uid));
    const prior = (await tx.get(target)).data() as Pause | undefined;
    const next=changePause(prior,expected,Date.now());
    if(clock.subject==='Live Library'){
      const seat=ref('librarySeats/'+uid);
      if((await tx.get(seat)).exists()){
        if(next.elapsed>86400000)tx.delete(seat);
        else tx.update(seat,{paused:!!next.since,extra:Math.floor(next.elapsed),at:stamp()});
      }
    }
    tx.set(target,next);
  });
}
export async function finish(me: Identity, expected: number, stopAt: number) {
  return runTransaction(db, async (tx) => {
    const clock = clockRef(me.uid);
    const c = (await tx.get(clock)).data();
    if (!c?.started || c.started.toMillis() !== expected) throw Error('This timer has already changed.');
    const paused = c.room ? undefined : (await tx.get(ref(pausePath(me.uid)))).data() as Pause | undefined;
    const now = Date.now();
    const minutes = Math.min(
      c.minutes,
      Math.max(0, Math.floor((Math.min(c.room ? stopAt : now, now) - expected - pauseTime(paused,expected,now)) / MIN)),
    );
    const p = c.room ? person(c.room, me.uid) : null;
    const room = c.room ? (await tx.get(roomRef(c.room))).data() : null;
    const member = p && !room?.closed ? (await tx.get(p)).data() : null;
    const stats = tally(c, minutes, now);
    if(!c.room && c.subject==='Live Library')tx.delete(ref('librarySeats/'+me.uid));
    tx.update(clock, { ...stats, ended: stamp(), started: null });
    if (p && member) tx.update(p, { minutes: member.minutes + minutes, seen: stamp(), status: 'Break' });
    if (minutes)
      tx.set(doc(collection(db, 'users', me.uid, 'focusLog')), {
        minutes,
        subject: c.subject,
        ended: stamp(),
      });
    return minutes;
  });
}
export async function publish(me: Identity, refresh = false) {
  const [clock, user] = await Promise.all([getDoc(clockRef(me.uid)), getDoc(ref('users/' + me.uid))]);
  const c = clock.data();
  const values = {
    handle: me.handle,
    xp: user.data()?.lifetimeXP || 0,
    total: c?.total || 0,
    daily: c?.daily || 0,
    weekly: c?.weekly || 0,
    monthly: c?.monthly || 0,
    ended: c?.ended || null,
  };
  if (refresh) await updateDoc(scoreRef(me.uid), values);
  else await setDoc(scoreRef(me.uid), values);
}
