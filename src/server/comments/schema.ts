import { z } from 'zod';

// What may be typed into a comment.

export const MAX_COMMENT_LENGTH = 5000;

const WRITE_ONE = 'Write a comment.';

export const commentSchema = z.object({
  body: z
    .string({ error: WRITE_ONE })
    .trim()
    .min(1, WRITE_ONE)
    .max(MAX_COMMENT_LENGTH, 'A comment can be at most 5,000 characters.'),
});

export type CommentInput = z.input<typeof commentSchema>;
