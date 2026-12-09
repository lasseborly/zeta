/**
 * What the native fingerprint (app.json → runtimeVersion "fingerprint") is
 * built from.
 *
 * targets/ is added: it is native code (the iOS Notification Service
 * Extension, OSO-951) that only a store build ships, but the fingerprint sees
 * no more of it than its expo-target.config.js.
 *
 * The react-native-screens patch (OSO-1032) is left out: it is a native fix
 * with no change JS can see. A patch that DOES change what JS can call must
 * count: don't add it here.
 *
 * @type {import('@expo/fingerprint').Config}
 */
module.exports = {
  ignorePaths: ["patches/react-native-screens@4.26.2.patch"],
  extraSources: [{ type: "dir", filePath: "targets", reasons: ["appleTargets"] }],
};
