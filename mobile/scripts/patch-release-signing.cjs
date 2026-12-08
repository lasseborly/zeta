/**
 * expo prebuild regenerates android/ from its templates, dropping the
 * signing-config patch in app/build.gradle (it is not expressible through
 * app.json). This re-applies it after every prebuild — run manually after
 * `npx expo prebuild`, and from the release workflow before Gradle.
 *
 * Idempotent: skips if the patch is already in place.
 */
const fs = require("fs");
const p = "android/app/build.gradle";
let s = fs.readFileSync(p, "utf8");
if (s.includes("signingConfig signingConfigs.release")) {
  console.log("release signing patch already applied");
  process.exit(0);
}
// The template's signingConfigs holds only debug; buildTypes.release points
// at signingConfigs.debug with the "Caution!" comment. The patch moves the
// property-loading into a signingConfigs.release and repoints the buildType.
const old = `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug`;
const patch = `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            // Zeta: sign with the keystore OUTSIDE the prebuild tree
            // (mobile/keystore/, gitignored, so it survives prebuilds).
            // keystore.properties there names file, password and alias; CI
            // writes its own keystore.properties pointing at the secret-
            // decoded keystore. Without it: the debug key, so a fresh clone
            // still builds.
            def props = new Properties()
            def propsFile = file('../../keystore/keystore.properties')
            if (propsFile.exists()) {
                propsFile.withInputStream { props.load(it) }
                storeFile new File(propsFile.getParentFile(), props.storeFile)
                storePassword props.storePassword
                keyAlias props.keyAlias
                keyPassword props.keyPassword
            } else {
                storeFile file('debug.keystore')
                storePassword 'android'
                keyAlias 'androiddebugkey'
                keyPassword 'android'
            }
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.release`;
if (!s.includes(old)) {
  console.error("expected template block not found in " + p + " - prebuild output changed?");
  process.exit(1);
}
fs.writeFileSync(p, s.replace(old, patch));
console.log("release signing patch applied to", p);
