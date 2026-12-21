// One email, and whatever sends it: SMTP for real, a recorder in the tests.

export type MailMessage = { to: string; subject: string; text: string; html: string };

export type MailSender = (message: MailMessage) => Promise<void>;
