import React, { memo } from 'react';
import UnderlineTabs from './UnderlineTabs';
import { HOME_TABS, HomeTab } from '../utils/homeTabs';

type Props = {
  selected: HomeTab;
  onSelect: (tab: HomeTab) => void;
};

const HomeTabs = memo(function HomeTabs({ selected, onSelect }: Props) {
  return <UnderlineTabs tabs={HOME_TABS} selected={selected} onSelect={onSelect} testIDPrefix="home-tab" />;
});

export default HomeTabs;
