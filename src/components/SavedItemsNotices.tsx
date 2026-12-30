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

  return null;
}
