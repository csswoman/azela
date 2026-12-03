'use client';

import React from 'react';
import PMOSMemberTools from '@/features/health/pmos/PMOSMemberTools';

/** "Kit de PMOS" page: header, tabs and their panels live in PMOSMemberTools. */
export const PMOSCare: React.FC = () => (
  <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
    <div className="flex flex-col w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 pb-32">
      <PMOSMemberTools />
    </div>
  </div>
);

export default PMOSCare;
