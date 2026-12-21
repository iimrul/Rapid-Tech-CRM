import nodemailer from 'nodemailer';
import { env } from '@/env';
import type { MailSender } from './message';

// Email through an SMTP server, set up in the environment. Nothing else in the
// app sends email; with no server set up, nothing is sent at all.

/** Whether email is set up: a server to send through and an address to send from. */
export function mailConfigured(): boolean {
  return Boolean(env.SMTP_HOST && env.MAIL_FROM);
}

/** Sends through the SMTP server. Call only when mailConfigured(). */
export function smtpSender(): MailSender {
  const secure = env.SMTP_SECURE;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    // A password is never sent over a connection that is not encrypted.
    requireTLS: !secure && Boolean(env.SMTP_USER),
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
  });
  return async (message) => {
    await transport.sendMail({ from: env.MAIL_FROM, ...message });
  };
}
