// Run against a local Firestore emulator with firestore.rules loaded on port 8093.
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, doc, setDoc, deleteDoc, getDoc, writeBatch, terminate } from 'firebase/firestore';
const apps = [];
function client(uid, provider = 'password') {
  const app = initializeApp({projectId:'demo-streak'}, uid);
  const db = getFirestore(app);
  apps.push([app,db]);
  connectFirestoreEmulator(db,'127.0.0.1',8093,{mockUserToken:{sub:uid, firebase:{sign_in_provider:provider,identities:{}}}});
  return db;
}
const a = client('alice'), b = client('bob'), g = client('guest','anonymous');
function claim(db, uid, id, previous) {
  const batch = writeBatch(db);
  if (previous) batch.delete(doc(db,'usernames',previous));
  batch.set(doc(db,'usernames',id), {uid,username:id,normalized:id});
  batch.set(doc(db,'users',uid), {name:'Test',userName:id,userNameNormalized:id},{merge:true});
  return batch.commit();
}
const denied = promise => assert.rejects(promise, {code:'permission-denied'});
try {
  await claim(a,'alice','first_one');
  await denied(claim(b,'bob','first_one'));
  await denied(claim(g,'guest','anon_user'));
  await denied(claim(b,'bob','admin'));
  await denied(claim(a,'alice','second_one'));
  await denied(deleteDoc(doc(a,'usernames','first_one')));
  await denied(setDoc(doc(b,'users','bob'),{name:'B',userName:'first_one',userNameNormalized:'first_one'}));
  await denied(getDoc(doc(b,'users','alice')));
  await claim(a,'alice','second_one','first_one');
  await claim(b,'bob','first_one');
  assert.equal((await getDoc(doc(a,'usernames','first_one'))).data().uid,'bob');
  console.log('Account ownership, privacy, guest denial and rename tests passed.');
} finally {
  await Promise.all(apps.map(async ([app,db]) => {await terminate(db); await deleteApp(app);}));
}
