import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Invitation from './Invitation';
import { AccountRequestProvider, useAccountRequest } from '../context/AccountRequestContext';
import { ThemeProvider } from '../context/ThemeContext';
import { Text } from './AppText';

function Asked() {
  const { asked } = useAccountRequest();
  return <Text>{asked ? `asked: ${asked.kind}` : 'nothing asked'}</Text>;
}

const Page = ({ shown }: { shown: boolean }) => (
  <ThemeProvider>
    <AccountRequestProvider>
      {shown ? <Invitation place="home" text="Join us" action={{ kind: 'join' }} /> : null}
      <Invitation place="sizes" text="Save sizes" action={{ kind: 'shoppingProfile' }} />
      <Asked />
    </AccountRequestProvider>
  </ThemeProvider>
);

describe('Invitation', () => {
  it('stays closed when its page shows again, and leaves the others open', async () => {
    const view = await render(<Page shown />);
    await fireEvent.press(screen.getAllByLabelText('Close invitation')[0]);
    expect(screen.queryByText('Join us')).toBeNull();
    await view.rerender(<Page shown={false} />);
    await view.rerender(<Page shown />);
    expect(screen.queryByText('Join us')).toBeNull();
    expect(screen.getByText('Save sizes')).toBeTruthy();
    expect(screen.getByText('nothing asked')).toBeTruthy();
  });

  it('asks for an account when tapped', async () => {
    await render(<Page shown />);
    await fireEvent.press(screen.getByLabelText('Save sizes'));
    expect(screen.getByText('asked: shoppingProfile')).toBeTruthy();
  });
});
