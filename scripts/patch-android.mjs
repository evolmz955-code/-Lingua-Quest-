import fs from "node:fs";
import path from "node:path";

const root = path.resolve("android");
const source = path.resolve("android-native/PocketTtsPlugin.java");
if (!fs.existsSync(source)) throw new Error("Missing android-native/PocketTtsPlugin.java");
if (!fs.existsSync(root)) throw new Error("Capacitor Android project was not generated.");

const pluginTarget = path.join(root, "app/src/main/java/com/linguaquest/app/plugins/PocketTtsPlugin.java");
fs.mkdirSync(path.dirname(pluginTarget), { recursive: true });
fs.copyFileSync(source, pluginTarget);

const gradleFile = path.join(root, "app/build.gradle");
if (!fs.existsSync(gradleFile)) throw new Error("Expected generated app/build.gradle was not found.");
let gradle = fs.readFileSync(gradleFile, "utf8");
if (!gradle.includes("com.google.mediapipe:tasks-audio")) {
  if (!/dependencies\s*\{/.test(gradle)) throw new Error("Could not locate dependencies block in app/build.gradle.");
  gradle = gradle.replace(/dependencies\s*\{/, match => match + "\n    implementation 'com.google.mediapipe:tasks-audio:1.3.0'");
}
gradle = gradle.replace(/minSdkVersion\s+\d+/, "minSdkVersion 28");
gradle = gradle.replace(/minSdk\s*=\s*\d+/, "minSdk = 28");
fs.writeFileSync(gradleFile, gradle);

const variablesGradle = path.join(root, "variables.gradle");
if (fs.existsSync(variablesGradle)) {
  let variables = fs.readFileSync(variablesGradle, "utf8");
  variables = variables.replace(/minSdkVersion\s*=\s*\d+/, "minSdkVersion = 28");
  fs.writeFileSync(variablesGradle, variables);
}

const javaMain = path.join(root, "app/src/main/java/com/linguaquest/app/MainActivity.java");
const kotlinMain = path.join(root, "app/src/main/java/com/linguaquest/app/MainActivity.kt");
if (fs.existsSync(javaMain)) {
  let main = fs.readFileSync(javaMain, "utf8");
  if (!main.includes("PocketTtsPlugin.class")) {
    main = main.replace(
      /import com\.getcapacitor\.BridgeActivity;/,
      "import com.getcapacitor.BridgeActivity;\nimport com.linguaquest.app.plugins.PocketTtsPlugin;"
    );
    main = main.replace(
      /public class MainActivity extends BridgeActivity\s*\{/,
      "public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(PocketTtsPlugin.class);\n        super.onCreate(savedInstanceState);\n        if (getBridge() != null && getBridge().getWebView() != null) {\n            android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(getBridge().getWebView(), true);\n        }\n    }"
    );
  }
  fs.writeFileSync(javaMain, main);
} else if (fs.existsSync(kotlinMain)) {
  let main = fs.readFileSync(kotlinMain, "utf8");
  if (!main.includes("PocketTtsPlugin::class.java")) {
    main = main.replace(
      /import com\.getcapacitor\.BridgeActivity/,
      "import com.getcapacitor.BridgeActivity\nimport com.linguaquest.app.plugins.PocketTtsPlugin"
    );
    main = main.replace(
      /class MainActivity\s*:\s*BridgeActivity\(\)\s*\{/,
      "class MainActivity : BridgeActivity() {\n    override fun onCreate(savedInstanceState: android.os.Bundle?) {\n        registerPlugin(PocketTtsPlugin::class.java)\n        super.onCreate(savedInstanceState)\n        getBridge()?.webView?.let { android.webkit.CookieManager.getInstance().setAcceptThirdPartyCookies(it, true) }\n    }"
    );
  }
  fs.writeFileSync(kotlinMain, main);
} else {
  throw new Error("Could not find generated MainActivity.java or MainActivity.kt.");
}

// A successful Gradle build alone does not prove that Capacitor can call the
// native bridge. Fail the build if the generated activity did not register it.
const patchedMain = fs.existsSync(javaMain)
  ? fs.readFileSync(javaMain, "utf8")
  : fs.readFileSync(kotlinMain, "utf8");
const registrationPresent = fs.existsSync(javaMain)
  ? patchedMain.includes("PocketTtsPlugin.class")
  : patchedMain.includes("PocketTtsPlugin::class.java");
if (!registrationPresent) {
  throw new Error("PocketTTS plugin registration failed: generated MainActivity was not patched.");
}

const manifest = path.join(root, "app/src/main/AndroidManifest.xml");
let xml = fs.readFileSync(manifest, "utf8");
if (!xml.includes('android.permission.INTERNET')) {
  xml = xml.replace("<manifest", '<manifest');
  xml = xml.replace(/<application/, '<uses-permission android:name="android.permission.INTERNET" />\n    <application');
  fs.writeFileSync(manifest, xml);
}
console.log("Patched Android project with the native PocketTTS plugin.");
