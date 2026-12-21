'use client';

import { AccountScope } from '@/components/AccountScope';
import TrackingView from '@/features/tracking/TrackingView';

export default function TrackingPage() {
  return (
    <AccountScope>
      {(userId) => (userId ? <TrackingView userId={userId} /> : null)}
    </AccountScope>
  );
}
