import { customAlphabet, nanoid } from 'nanoid';

// People may type the join code by hand, so 0/O, 1/I and L are left out.
const joinCode = customAlphabet('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 8);

export const newUid = () => nanoid(16);
export const newShareId = () => nanoid(16);
export const newJoinCode = () => joinCode();
