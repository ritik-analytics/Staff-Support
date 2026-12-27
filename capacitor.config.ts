import type { CapacitorConfig } from '@capacitor/cli';

const isSupervisor = process.env.VITE_APP_FLAVOR === 'supervisor';

const config: CapacitorConfig = {
  appId: isSupervisor ? 'com.svrengineering.supervisor' : 'com.svrengineering.labour',
  appName: isSupervisor ? 'SVR Supervisor' : 'SVR Labour',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    hostname: 'localhost',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#F6F7F9',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      style: 'LIGHT',
    },
  },
};

export default config;
