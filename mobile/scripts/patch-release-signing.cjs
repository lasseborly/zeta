/**
 * expo prebuild regenerates android/ from its templates, dropping the
 * signing-config patch in app/build.gradle and resetting gradle.properties
 * (neither is expressible through app.json). This re-applies them after
 * every prebuild — run manually after `npx expo prebuild`, and from the
 * release workflow before Gradle.
 *
 * gradle.properties gets: a 4 GB Gradle heap (Kotlin+Compose on 2 GB thrashes
 * GC on CI) and arm64-v8a-only ABIs (the sideload APK targets arm64 phones;
 * four full ABI sets quadruple the native build for nothing).
 *
 * Compression: the template ships native libs and the Hermes bundle STORED
 * (uncompressed) in the APK so Android can mmap them straight off the
 * install — that cost the sideload download ~25 MiB. This compresses both:
 * `expo.useLegacyPackaging=true` (AGP then DEFLATEs the .so files; they are
 * extracted to the app's data dir at install, first boot a little slower)
 * and `android.enableBundleCompression=true` (same for the JS bundle).
 * resources.arsc stays uncompressed either way, as targetSdk 30+ requires.
 *
 * Idempotent: skips parts already in place.
 */
const fs = require("fs");

// --- gradle.properties: heap + ABIs ---
const gp = "android/gradle.properties";
let g = fs.readFileSync(gp, "utf8");
const heapOld = "org.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m";
const heapNew = "org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m";
const abiOld = "reactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64";
const abiNew = "reactNativeArchitectures=arm64-v8a";
const legacyOld = "expo.useLegacyPackaging=false";
const legacyNew = "expo.useLegacyPackaging=true";
const bundleOld = "android.enableBundleCompression=false";
const bundleNew = "android.enableBundleCompression=true";
let gChanged = false;
if (g.includes(heapOld)) { g = g.replace(heapOld, heapNew); gChanged = true; }
if (g.includes(abiOld)) { g = g.replace(abiOld, abiNew); gChanged = true; }
if (g.includes(legacyOld)) { g = g.replace(legacyOld, legacyNew); gChanged = true; }
else if (!g.includes(legacyNew)) { console.error("gradle.properties: expected expo.useLegacyPackaging=false line not found"); process.exit(1); }
// The template does not carry the bundle line at all (build.gradle defaults
// it to false) — add it when absent.
if (!g.includes(bundleNew)) { if (!g.endsWith("\n")) g += "\n"; g += `# Compress the Hermes JS bundle in the APK.\n${bundleNew}\n`; gChanged = true; }
if (gChanged) {
  fs.writeFileSync(gp, g);
  console.log("gradle.properties patched: 4 GB heap, arm64-v8a only, compressed libs+bundle");
} else if (!g.includes("-Xmx4096m") || !g.includes("reactNativeArchitectures=arm64-v8a")) {
  console.error("gradle.properties: expected template lines not found - prebuild output changed?");
  process.exit(1);
}

// --- app/build.gradle: release signing ---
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
