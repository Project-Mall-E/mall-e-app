// How much of a long product list stays drawn. The React Native default is 21 screens of photos,
// which uses so much memory that Android closes the app first when it is in the background.
export const LIST_WINDOW = {
  /** Screens kept drawn: the one in view, two above and two below. */
  windowSize: 5,
  /** Rows added in one pass while the list fills in. */
  maxToRenderPerBatch: 4,
} as const;
