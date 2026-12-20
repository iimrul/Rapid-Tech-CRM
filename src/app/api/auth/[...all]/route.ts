import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/server/auth/auth';

// Better Auth's own endpoints. Public sign-up is switched off in its
// configuration, and the app itself signs people in through server actions.
export const { GET, POST } = toNextJsHandler(auth);
