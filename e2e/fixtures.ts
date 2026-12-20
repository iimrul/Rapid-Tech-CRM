// The people who exist in the throwaway crm_e2e database during browser
// tests. These sign-ins work nowhere else.
export const PEOPLE = {
  admin: {
    name: 'Ada Admin',
    email: 'admin@rapidtech.test',
    password: 'e2e-admin-pass-1',
  },
  member: {
    name: 'Mo Member',
    email: 'member@rapidtech.test',
    password: 'e2e-member-pass-1',
  },
  newcomer: {
    name: 'Nia Newcomer',
    email: 'new@rapidtech.test',
    password: 'e2e-newcomer-pass-1',
  },
} as const;

export type PersonKey = keyof typeof PEOPLE;
