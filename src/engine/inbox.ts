import type { Alert, InboxMessage, World } from './types';
import { newId } from './util';

const MAX_INBOX = 400;

export function addInbox(world: World, msg: Omit<InboxMessage, 'id' | 'day' | 'read'>) {
  world.inbox.unshift({ id: newId(world, 'm'), day: world.day, read: false, ...msg });
  if (world.inbox.length > MAX_INBOX) world.inbox.length = MAX_INBOX;
}

const MAX_ALERTS = 40;

/** Queue a pop-up notification. */
export function addAlert(world: World, a: Omit<Alert, 'id' | 'day' | 'seen'>) {
  const list = (world.alerts ??= []);
  list.push({ id: newId(world, 'a'), day: world.day, seen: false, ...a });
  if (list.length > MAX_ALERTS) list.splice(0, list.length - MAX_ALERTS);
}

export function unseenAlerts(world: World): Alert[] {
  return (world.alerts ?? []).filter((a) => !a.seen);
}

export function dismissAlert(world: World, id: string) {
  const a = world.alerts?.find((x) => x.id === id);
  if (a) a.seen = true;
}
