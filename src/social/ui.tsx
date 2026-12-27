import {observeBatch,isQuotaPaused,tripQuotaBreaker} from '../lib/readBudget';
import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { collection, query, onSnapshot, QueryConstraint } from 'firebase/firestore';
import { X, Copy, Share2 } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { ref } from './cloud';
export type Run = (job: () => Promise<unknown>, success?: string) => Promise<void>;
export type Row = Record<string, any> & { id: string };
const EMPTY: Row[]=[];
export function useRows(path: string, fail: (error: any) => void, ...filters: QueryConstraint[]) {
  const [result, set] = useState<{path:string;rows:Row[]}>();
  useEffect(() => {
    set(undefined);
    if (!path || isQuotaPaused()) return;
    const measure=observeBatch(auth.currentUser?.uid,path.startsWith('connectGroups/')?'Groups':'Connect');
    return onSnapshot(
      query(collection(db, path), ...filters),
      {includeMetadataChanges:true},
      (snap) => {
        if (!snap.metadata.fromCache) measure(snap);
        if (snap.metadata.fromCache && snap.empty) return;
        set({path,rows:snap.docs.map((d) => ({ ...d.data(), id: d.id }))});
      },
      error=>{
        if(String(error?.code||'').includes('resource-exhausted'))tripQuotaBreaker();
        set(undefined);fail(error);
      },
    );
  }, [path]);
  return result?.path===path ? result.rows : EMPTY;
}
export function useRecord(path: string, fail: (error: any) => void) {
  const [result, set] = useState<{path:string;data:Row|null}>();
  useEffect(() => {
    set(undefined);
    if (!path || isQuotaPaused()) return;
    return onSnapshot(
      ref(path),
      { includeMetadataChanges: true },
      (d) => {
        if (!d.metadata.fromCache && !d.metadata.hasPendingWrites) set({path,data:d.exists() ? { ...d.data(), id: d.id } : null});
      },
      error=>{
        if(String(error?.code||'').includes('resource-exhausted'))tripQuotaBreaker();
        set(undefined);fail(error);
      },
    );
  }, [path]);
  return result?.path===path ? result.data : undefined;
}
export function useTime() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export function Drawer({
  name,
  close,
  children,
}: {
  name: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector('input')?.focus();
    return () => el.close();
  }, []);
  return createPortal(
    <dialog className="study drawer" ref={dialog} aria-label={name} onCancel={close}>
      <header>
        <h2>{name}</h2>
        <button className="orb" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}
export function Share({ url, run }: { url: string; run: Run }) {
  const [qr, set] = useState('');
  useEffect(() => {
    import('qrcode')
      .then((lib) => lib.toDataURL(url, { margin: 2, width: 260 }))
      .then(set)
      .catch(() => set(''));
  }, [url]);
  return (
    <section className="panel">
      {qr && <img className="qr" src={qr} alt="Scan to open invite" />}
      <input aria-label="Share link" readOnly value={url} onFocus={(e) => e.target.select()} />
      <div className="line">
        <button onClick={() => run(() => navigator.clipboard.writeText(url), 'Link copied')}>
          <Copy />
          Copy
        </button>
        <button
          className="primary"
          onClick={() =>
            run(
              () =>
                navigator.share
                  ? navigator.share({ title: 'STREAK', url })
                  : navigator.clipboard.writeText(url),
              navigator.share ? '' : 'Link copied',
            )
          }
        >
          <Share2 />
          Share
        </button>
      </div>
    </section>
  );
}
export function Avatar({ name }: { name: string; key?: string }) {
  return (
    <span
      className="identity"
      style={{ '--hue': (name.charCodeAt(0) * 19 + name.length * 29) % 360 } as React.CSSProperties}
    >
      {name[0]?.toUpperCase()}
    </span>
  );
}
