// The store list is shared for the whole app session, so each test starts a new one.
beforeEach(() => require('./src/hooks/useStores').resetStoreList?.());
beforeEach(() => require('./src/hooks/useNewStores').resetNewStores?.());
