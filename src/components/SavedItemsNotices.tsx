import { useEffect } from 'react';
import Toast from 'react-native-toast-message';
import { useUserSelector } from '../context/UserContext';

/**
 * Tells the user about trouble with the saved items. It must be drawn after the toast host: a load
 * can end before the host exists, and a message shown then is lost.
 */
export function SavedItemsNotices() {
  const unreadable = useUserSelector((values) => values.savedItemsDamaged);
  const failedSaves = useUserSelector((values) => values.failedSaves);
  const unsent = useUserSelector((values) => values.unsentChanges);
  const refused = useUserSelector((values) => values.refusedChanges);

  useEffect(() => {
    if (!unreadable) return;
    Toast.show({
      type: 'error',
      text1: 'Some saved items could not be read',
      text2: 'A copy of the old data is still on this phone. Tap to close.',
      autoHide: false,
      onPress: () => Toast.hide(),
    });
    return () => Toast.hide();
  }, [unreadable]);

  useEffect(() => {
    if (failedSaves === 0) return;
    Toast.show({
      type: 'error',
      text1: 'Could not save your items',
      text2: 'The app will try again with your next change.',
      visibilityTime: 6000,
    });
  }, [failedSaves]);

  useEffect(() => {
    if (unsent === 0) return;
    Toast.show({
      type: 'error',
      text1: 'Not saved to your account yet',
      text2: 'Your changes are on this phone. The app will send them later.',
      visibilityTime: 6000,
    });
  }, [unsent]);

  useEffect(() => {
    if (refused === 0) return;
    Toast.show({
      type: 'error',
      text1: 'Some items are not in your account',
      text2: 'The account did not accept them. They are still on this phone.',
      visibilityTime: 8000,
    });
  }, [refused]);

  return null;
}
