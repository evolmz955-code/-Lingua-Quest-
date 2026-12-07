import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.linguaquest.app",
  appName: "Lingua Quest",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;
