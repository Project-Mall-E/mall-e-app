// Gives each bundle an ID that links its stack traces to the uploaded source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
