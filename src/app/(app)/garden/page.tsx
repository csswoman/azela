'use client';

import { AccountScope } from '@/components/AccountScope';
import GardenView from '@/features/garden/GardenView';

export default function GardenPage() {
  return <AccountScope>{(user) => (user ? <GardenView user={user} /> : null)}</AccountScope>;
}
