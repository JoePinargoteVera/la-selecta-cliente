export interface DesktopMailStatus {
  configured: boolean;
  host: string;
  port: number;
  username: string;
  fromAddress: string;
  fromName: string;
  encryption: 'tls' | 'ssl';
  frontendUrl: string;
  hasPassword: boolean;
}

export interface DesktopMailSettings {
  host: string;
  port: number;
  username: string;
  password: string;
  fromAddress: string;
  fromName: string;
  encryption: 'tls' | 'ssl';
  frontendUrl: string;
}

declare global {
  interface Window {
    desktopMail?: {
      getStatus(): Promise<DesktopMailStatus>;
      save(settings: DesktopMailSettings): Promise<{ saved: boolean; restarting: boolean }>;
    };
  }
}

export {};
