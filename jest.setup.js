// In-memory AsyncStorage, and a Supabase client that never touches the network.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('./src/lib/supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() }, from: jest.fn(), rpc: jest.fn() },
  anonymousSupabase: { rpc: jest.fn(async () => ({ error: null })) },
}));
