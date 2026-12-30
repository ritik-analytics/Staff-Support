import type { CapacitorConfig } from '@capacitor/cli';

const flavor = process.env.VITE_APP_FLAVOR;
const isSupervisor = flavor === 'supervisor';
const isAdmin = flavor === 'admin';

const config: CapacitorConfig = {
  appId: isAdmin
    ? 'com.svrengineering.admin'
    : isSupervisor
      ? 'com.svrengineering.supervisor'
      : 'com.svrengineering.labour',
  appName: isAdmin ? 'SVR Admin' : isSupervisor ? 'SVR Supervisor' : 'SVR Labour',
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
