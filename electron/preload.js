import { contextBridge } from "electron";

contextBridge.exposeInMainWorld("desktop", {
  isDev: process.env.NODE_ENV === "development" || Boolean(process.env.VITE_DEV_SERVER_URL),
  platform: process.platform,
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
    node: process.versions.node,
  },
});
