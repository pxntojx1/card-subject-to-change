import type { InboxMessage, World } from './types';
import { newId } from './util';

const MAX_INBOX = 400;

export function addInbox(world: World, msg: Omit<InboxMessage, 'id' | 'day' | 'read'>) {
  world.inbox.unshift({ id: newId(world, 'm'), day: world.day, read: false, ...msg });
  if (world.inbox.length > MAX_INBOX) world.inbox.length = MAX_INBOX;
}
