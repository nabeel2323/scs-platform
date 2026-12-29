'use client';

import { ReactNode, useEffect, useId, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { DEFAULT_LOCALE, getAdminManagementMessage, normalizeLocale } from '@scs/i18n';
import styles from './management.module.css';

export default function DetailDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const pathname = usePathname();
  const locale = normalizeLocale(pathname.split('/')[1]) ?? DEFAULT_LOCALE;
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!element.open) element.showModal();
    closeButton.current?.focus();
    return () => { element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  return <dialog ref={dialog} className={styles['dialog']} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className={styles['dialogHeader']}>
      <h2 id={titleId}>{title}</h2>
      <button ref={closeButton} type="button" onClick={onClose} aria-label={getAdminManagementMessage(locale, 'closeDetails')}>{getAdminManagementMessage(locale, 'closeDetails')} ×</button>
    </div>
    {children}
  </dialog>;
}
