// How much of the Home feed stays drawn. The React Native default is 21 screens of photos, which
// uses so much memory that Android closes the app first when it is in the background.
export const HOME_LIST_WINDOW = {
  /**
   * Screens kept drawn: the one in view, three above and three below. With five, a fast scroll
   * often reached tiles before their photos arrived.
   */
  windowSize: 7,
} as const;
