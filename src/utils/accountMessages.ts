import type { AccountAction } from '../context/AccountRequestContext';
import { formatStoreName } from './storeName';

/** Why the app asks for an account: the benefit of what the user tapped. */
export function accountReason(action: AccountAction): string {
  switch (action.kind) {
    case 'favorite':
      return 'Create a free account to save this and see it on any phone.';
    case 'follow':
      return `Create a free account to follow ${formatStoreName(action.store)} and make your feed yours.`;
    case 'lists':
      return action.product
        ? 'Create a free account to add this to a list and find it on any phone.'
        : 'Create a free account to make lists and find them on any phone.';
    case 'shoppingProfile':
      return 'Create a free account to save your sizes and see what fits.';
    case 'join':
      return 'Create a free account to save products and follow your favorite stores.';
  }
}
