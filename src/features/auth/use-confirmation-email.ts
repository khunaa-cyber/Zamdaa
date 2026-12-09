import { useEffect, useRef, useState } from 'react';

import { resendConfirmationEmail } from './service';

const RESEND_COOLDOWN_SECONDS = 60;

export function useConfirmationEmail(email: string) {
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const inFlight = useRef(false);
  const nextSendAt = useRef(0);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setRemaining(Math.max(0, Math.ceil((nextSendAt.current - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [remaining]);

  async function resend() {
    if (inFlight.current || Date.now() < nextSendAt.current) return;
    inFlight.current = true;
    setSending(true);
    setMessage(null);
    try {
      const result = await resendConfirmationEmail(email);
      // Avoid repeated delivery requests, including when the provider rate-limits them.
      nextSendAt.current = Date.now() + RESEND_COOLDOWN_SECONDS * 1000;
      setRemaining(RESEND_COOLDOWN_SECONDS);
      setMessage(result.ok
        ? { tone: 'info', text: 'Хүсэлтийг хүлээн авлаа. Баталгаажаагүй бүртгэл байвал захидал очно. Ирсэн захидал болон спам хавтсаа шалгана уу.' }
        : { tone: 'error', text: result.message });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return { sending, remaining, message, resend };
}
